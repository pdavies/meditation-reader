export function createUtterance(text: string, voices: SpeechSynthesisVoice[]) {
    const utterance = new SpeechSynthesisUtterance(text.trim())
      
    // Find preferred voice
    const preferredVoice =
      voices.find((voice) => voice.lang.startsWith("en") && voice.name.includes("Nicky")) ||
      voices.find((voice) => voice.lang.startsWith("en")) ||
      voices[0]
  
    if (preferredVoice) utterance.voice = preferredVoice
  
    utterance.rate = 0.8
    utterance.pitch = 1
    utterance.volume = 1
  
    return utterance
  }
  