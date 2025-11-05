export interface AppSettings {
  openaiApiKey?: string
  audioBackend: 'speechSynthesis' | 'openai'
  vibrateOnTextBlock?: boolean
  voice: {
    speechSynthesis: {
      rate: number
      pitch: number
      preferredVoiceName?: string
    }
    openai: {
      model: 'tts-1' | 'gpt-4o-mini-tts'
      voice: 'alloy' | 'echo' | 'fable' | 'onyx' | 'nova' | 'shimmer'
      speed: number
    }
  }
}

const DEFAULT_SETTINGS: AppSettings = {
  audioBackend: 'speechSynthesis',
  vibrateOnTextBlock: false,
  voice: {
    speechSynthesis: {
      rate: 0.8,
      pitch: 1
    },
    openai: {
      model: 'gpt-4o-mini-tts',
      voice: 'fable',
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
      
      const parsed = JSON.parse(stored) as Partial<AppSettings>
      return this.deepMerge<AppSettings>(DEFAULT_SETTINGS, parsed)
    } catch (error) {
      console.error('Failed to load settings:', error)
      return DEFAULT_SETTINGS
    }
  }

  private static deepMerge<T extends object>(target: T, source: Partial<T>): T {
    const result = { ...target } as Record<string, unknown>
    const targetRecord = target as Record<string, unknown>
    
    for (const key in source) {
      const sourceValue = source[key]
      if (sourceValue !== null && typeof sourceValue === 'object' && !Array.isArray(sourceValue)) {
        const targetValue = targetRecord[key]
        result[key] = this.deepMerge(
          (targetValue && typeof targetValue === 'object' ? targetValue : {}) as Record<string, unknown>,
          sourceValue as Record<string, unknown>
        )
      } else if (sourceValue !== undefined) {
        result[key] = sourceValue
      }
    }
    
    return result as T
  }

  static updateSettings(updates: Partial<AppSettings>): AppSettings {
    // Get current stored settings (only user changes, not defaults)
    const storedSettings = this.getStoredSettings()
    
    // Deep merge the updates with stored settings
    const updatedStored = this.deepMerge<Partial<AppSettings>>(storedSettings, updates)
    
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(updatedStored))
    } catch (error) {
      console.error('Failed to save settings:', error)
    }
    
    // Return the full settings (merged with defaults)
    return this.deepMerge<AppSettings>(DEFAULT_SETTINGS, updatedStored)
  }

  private static getStoredSettings(): Partial<AppSettings> {
    if (typeof window === 'undefined') return {}
    
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY)
      return stored ? JSON.parse(stored) : {}
    } catch (error) {
      console.error('Failed to load stored settings:', error)
      return {}
    }
  }

  static hasOpenAIKey(): boolean {
    const settings = this.getSettings()
    return Boolean(settings.openaiApiKey?.trim())
  }

  static getPreferredAudioBackend(): 'speechSynthesis' | 'openai' {
    // If OpenAI key is available, prefer OpenAI, otherwise use speech synthesis
    return this.hasOpenAIKey() ? 'openai' : 'speechSynthesis'
  }
}
