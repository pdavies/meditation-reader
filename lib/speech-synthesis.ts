import { SettingsManager } from "./settings"

export function createUtterance(text: string, voices: SpeechSynthesisVoice[]) {
  const utterance = new SpeechSynthesisUtterance(text.trim())
  const voiceSettings = SettingsManager.getSettings().voice.speechSynthesis

  // Find preferred voice
  const preferredVoice = voices.find(voice => 
    voice.name === voiceSettings.preferredVoiceName
  ) || voices.find(voice => 
    voice.lang.startsWith('en') && voice.name.includes('Nicky')
  ) || voices.find(voice => 
    voice.lang.startsWith('en')
  ) || voices[0]

  if (preferredVoice) utterance.voice = preferredVoice

  utterance.rate = voiceSettings.rate
  utterance.pitch = voiceSettings.pitch
  utterance.volume = 1

  return utterance
}
