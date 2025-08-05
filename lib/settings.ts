export interface AppSettings {
  openaiApiKey?: string
  audioBackend: 'speechSynthesis' | 'openai'
  voice?: {
    speechSynthesis?: {
      rate: number
      pitch: number
      volume: number
      preferredVoiceName?: string
    }
    openai?: {
      model: 'tts-1' | 'tts-1-hd'
      voice: 'alloy' | 'echo' | 'fable' | 'onyx' | 'nova' | 'shimmer'
      speed: number
    }
  }
}

const DEFAULT_SETTINGS: AppSettings = {
  audioBackend: 'speechSynthesis',
  voice: {
    speechSynthesis: {
      rate: 0.8,
      pitch: 1,
      volume: 1
    },
    openai: {
      model: 'tts-1',
      voice: 'nova',
      speed: 1.0
    }
  }
}

export class SettingsManager {
  private static readonly STORAGE_KEY = 'meditationReaderSettings'

  static getSettings(): AppSettings {
    if (typeof window === 'undefined') return DEFAULT_SETTINGS
    
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY)
      if (!stored) return DEFAULT_SETTINGS
      
      const parsed = JSON.parse(stored) as AppSettings
      return { ...DEFAULT_SETTINGS, ...parsed }
    } catch (error) {
      console.error('Failed to load settings:', error)
      return DEFAULT_SETTINGS
    }
  }

  static updateSettings(updates: Partial<AppSettings>): AppSettings {
    const current = this.getSettings()
    const updated = { ...current, ...updates }
    
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(updated))
    } catch (error) {
      console.error('Failed to save settings:', error)
    }
    
    return updated
  }

  static hasOpenAIKey(): boolean {
    const settings = this.getSettings()
    return Boolean(settings.openaiApiKey?.trim())
  }

  static getPreferredAudioBackend(): 'speechSynthesis' | 'openai' {
    const settings = this.getSettings()
    
    // If OpenAI key is available, prefer OpenAI, otherwise use speech synthesis
    if (settings.openaiApiKey?.trim()) {
      return 'openai'
    }
    
    return 'speechSynthesis'
  }
}
