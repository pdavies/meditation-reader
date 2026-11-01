let audioContext: AudioContext | null = null

export function prepareCompletionBell() {
  if (typeof window === "undefined" || !window.AudioContext) return

  try {
    audioContext ??= new window.AudioContext()
    if (audioContext.state === "suspended") {
      void audioContext.resume().catch(() => {})
    }
  } catch {
    // Audio is optional; unsupported browsers can finish silently.
  }
}

export async function playCompletionBell() {
  prepareCompletionBell()
  if (!audioContext) return

  try {
    if (audioContext.state !== "running") await audioContext.resume()
  } catch {
    return
  }
  if (audioContext.state !== "running") return

  const now = audioContext.currentTime
  const partials = [
    { frequency: 880, volume: 0.07 },
    { frequency: 1320, volume: 0.035 },
    { frequency: 1760, volume: 0.018 },
  ]

  for (const partial of partials) {
    const oscillator = audioContext.createOscillator()
    const envelope = audioContext.createGain()
    oscillator.type = "sine"
    oscillator.frequency.value = partial.frequency
    envelope.gain.setValueAtTime(0.0001, now)
    envelope.gain.exponentialRampToValueAtTime(partial.volume, now + 0.02)
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + 1.8)
    oscillator.connect(envelope)
    envelope.connect(audioContext.destination)
    oscillator.start(now)
    oscillator.stop(now + 1.8)
  }
}