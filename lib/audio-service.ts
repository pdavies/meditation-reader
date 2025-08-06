import { AppSettings, SettingsManager } from './settings'
import { AudioCache } from './audio-cache'

export interface AudioPlaybackResult {
  success: boolean
  error?: string
}

export abstract class AudioBackend {
  abstract speak(text: string): Promise<AudioPlaybackResult>
  abstract stop(): void
  abstract isAvailable(): boolean
}

export class SpeechSynthesisBackend extends AudioBackend {
  private utterance: SpeechSynthesisUtterance | null = null
  private voices: SpeechSynthesisVoice[] = []

  constructor() {
    super()
    this.loadVoices()
  }

  private loadVoices() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const synth = window.speechSynthesis
      
      const updateVoices = () => {
        this.voices = synth.getVoices()
      }

      if (synth.getVoices().length > 0) {
        updateVoices()
      } else {
        synth.addEventListener('voiceschanged', updateVoices)
      }
    }
  }

  private createUtterance(text: string, settings: AppSettings): SpeechSynthesisUtterance {
    const utterance = new SpeechSynthesisUtterance(text.trim())
    const voiceSettings = settings.voice?.speechSynthesis

    // Find preferred voice
    const preferredVoice = this.voices.find(voice => 
      voice.name === voiceSettings?.preferredVoiceName
    ) || this.voices.find(voice => 
      voice.lang.startsWith('en') && voice.name.includes('Nicky')
    ) || this.voices.find(voice => 
      voice.lang.startsWith('en')
    ) || this.voices[0]

    if (preferredVoice) utterance.voice = preferredVoice

    utterance.rate = voiceSettings?.rate ?? 0.8
    utterance.pitch = voiceSettings?.pitch ?? 1
    utterance.volume = voiceSettings?.volume ?? 1

    return utterance
  }

  async speak(text: string): Promise<AudioPlaybackResult> {
    return new Promise((resolve) => {
      if (!this.isAvailable()) {
        resolve({ success: false, error: 'Speech synthesis not available' })
        return
      }

      const settings = SettingsManager.getSettings()
      this.utterance = this.createUtterance(text, settings)

      this.utterance.onend = () => {
        resolve({ success: true })
      }

      this.utterance.onerror = (event) => {
        if (event.error !== 'interrupted') {
          resolve({ success: false, error: `Speech error: ${event.error}` })
        } else {
          resolve({ success: true })
        }
      }

      window.speechSynthesis.speak(this.utterance)
    })
  }

  stop(): void {
    if (this.isAvailable()) {
      window.speechSynthesis.cancel()
    }
    this.utterance = null
  }

  isAvailable(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window
  }
}

export class OpenAITTSBackend extends AudioBackend {
  private audioElement: HTMLAudioElement | null = null

  async speak(text: string): Promise<AudioPlaybackResult> {
    const settings = SettingsManager.getSettings()
    
    if (!settings.openaiApiKey?.trim()) {
      return { success: false, error: 'OpenAI API key not configured' }
    }

    try {
      const voiceSettings = settings.voice.openai
      const config = {
        model: voiceSettings.model,
        voice: voiceSettings.voice,
        speed: voiceSettings.speed,
        // TODO can only do this for the 4o-mini model
        instructions: 'Speak in a calm, natural tone appropriate for a guided meditation'
      }

      // Try to get from cache first
      let audioBlob = await AudioCache.get(text.trim(), config)
      
      if (!audioBlob) {
        // Cache miss - make API call
        console.log(`🌐 Making OpenAI TTS API call for: ${text.substring(0, 50)}...`)
        
        const response = await fetch('https://api.openai.com/v1/audio/speech', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${settings.openaiApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: config.model,
            input: text.trim(),
            voice: config.voice,
            speed: config.speed,
            response_format: 'mp3',
            instructions: config.instructions,
          }),
        })

        if (!response.ok) {
          const errorText = await response.text()
          return { success: false, error: `OpenAI API error: ${response.status} ${errorText}` }
        }

        audioBlob = await response.blob()
        
        // Cache the result for future use
        await AudioCache.set(text.trim(), config, audioBlob)
      }

      const audioUrl = URL.createObjectURL(audioBlob)

      return new Promise((resolve) => {
        this.audioElement = new Audio(audioUrl)
        
        this.audioElement.onended = () => {
          URL.revokeObjectURL(audioUrl)
          resolve({ success: true })
        }

        this.audioElement.onerror = () => {
          URL.revokeObjectURL(audioUrl)
          resolve({ success: false, error: 'Audio playback failed' })
        }

        this.audioElement.play().catch((error) => {
          URL.revokeObjectURL(audioUrl)
          resolve({ success: false, error: `Audio play failed: ${error.message}` })
        })
      })
    } catch (error) {
      return { 
        success: false, 
        error: `OpenAI TTS failed: ${error instanceof Error ? error.message : 'Unknown error'}` 
      }
    }
  }

  stop(): void {
    if (this.audioElement) {
      this.audioElement.pause()
      this.audioElement.currentTime = 0
      this.audioElement = null
    }
  }

  isAvailable(): boolean {
    const settings = SettingsManager.getSettings()
    return Boolean(settings.openaiApiKey?.trim())
  }
}

export class AudioService {
  private speechSynthesisBackend: SpeechSynthesisBackend
  private openaiBackend: OpenAITTSBackend
  private currentBackend: AudioBackend | null = null

  constructor() {
    this.speechSynthesisBackend = new SpeechSynthesisBackend()
    this.openaiBackend = new OpenAITTSBackend()
  }

  private getPreferredBackend(): AudioBackend {
    const preferredType = SettingsManager.getPreferredAudioBackend()
    
    if (preferredType === 'openai' && this.openaiBackend.isAvailable()) {
      return this.openaiBackend
    }
    
    return this.speechSynthesisBackend
  }

  async speak(text: string): Promise<AudioPlaybackResult> {
    this.stop() // Stop any ongoing playback
    
    this.currentBackend = this.getPreferredBackend()
    return await this.currentBackend.speak(text)
  }

  stop(): void {
    if (this.currentBackend) {
      this.currentBackend.stop()
      this.currentBackend = null
    }
  }

  getCurrentBackendType(): 'speechSynthesis' | 'openai' | null {
    if (!this.currentBackend) return null
    
    if (this.currentBackend === this.openaiBackend) return 'openai'
    return 'speechSynthesis'
  }

  isAvailable(): boolean {
    return this.speechSynthesisBackend.isAvailable() || this.openaiBackend.isAvailable()
  }
}
