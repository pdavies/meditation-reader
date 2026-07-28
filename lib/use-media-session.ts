import { useEffect, useRef } from "react"

export type MediaPlaybackState = "playing" | "paused" | "none"

export interface MediaSessionOptions {
  /**
   * Whether the media session should hold focus. True while a meditation is
   * playing or paused so headphone/media-key events keep routing to the page.
   */
  active: boolean
  /** Maps to navigator.mediaSession.playbackState. */
  playbackState: MediaPlaybackState
  title: string
  artist?: string
  onPlay: () => void
  onPause: () => void
  onStop: () => void
  onNext: () => void
  onPrevious: () => void
  /**
   * Progress within a segment of known duration, shown as the scrubber/elapsed
   * time in the OS media controls. Pass this only when the duration is actually
   * known (e.g. a pause block); pass null during speech, whose length we can't
   * predict, and the scrubber is cleared.
   */
  position?: { duration: number; position: number } | null
}

/**
 * Builds a truly-silent WAV as a data URI. We loop this through a real
 * <audio> element to keep the OS media session alive: the browser only routes
 * hardware media keys (headphone play/pause/skip) to a page that "owns" an
 * active media element. Speech synthesis is not a media element and never
 * qualifies on its own, so this stand-in covers the default backend and the
 * silent pause gaps of the OpenAI backend.
 *
 * Duration matters: Chromium ignores media shorter than ~5s (it treats them as
 * UI sound effects and never creates a media session), so this must be well
 * over that threshold.
 */
function createSilentWavDataUri(durationSec = 10): string {
  const sampleRate = 8000
  const numChannels = 1
  const bytesPerSample = 2
  const numSamples = Math.floor(sampleRate * durationSec)
  const blockAlign = numChannels * bytesPerSample
  const byteRate = sampleRate * blockAlign
  const dataSize = numSamples * blockAlign

  const buffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(buffer)

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i))
  }

  writeStr(0, "RIFF")
  view.setUint32(4, 36 + dataSize, true)
  writeStr(8, "WAVE")
  writeStr(12, "fmt ")
  view.setUint32(16, 16, true) // PCM chunk size
  view.setUint16(20, 1, true) // format = PCM
  view.setUint16(22, numChannels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, byteRate, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, bytesPerSample * 8, true)
  writeStr(36, "data")
  view.setUint32(40, dataSize, true)
  // Sample data is left as zeros (silence).

  let binary = ""
  const bytes = new Uint8Array(buffer)
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  return `data:audio/wav;base64,${btoa(binary)}`
}

/**
 * Wires the page into the browser Media Session API so hardware media controls
 * (headphone buttons, lock screen, notification) drive playback. Handlers are
 * read through a ref so the latest closures run without re-registering.
 */
export function useMediaSession(options: MediaSessionOptions) {
  const optionsRef = useRef(options)
  optionsRef.current = options

  const silentAudioRef = useRef<HTMLAudioElement | null>(null)

  const { active, playbackState, title, artist, position } = options

  // Register action handlers once. They dispatch through the ref so they always
  // call the current callbacks.
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return

    const ms = navigator.mediaSession
    const set = (
      action: MediaSessionAction,
      handler: (() => void) | null
    ) => {
      try {
        ms.setActionHandler(action, handler)
      } catch {
        // Some browsers don't support every action; ignore the unsupported ones.
      }
    }

    set("play", () => optionsRef.current.onPlay())
    set("pause", () => optionsRef.current.onPause())
    set("stop", () => optionsRef.current.onStop())
    set("nexttrack", () => optionsRef.current.onNext())
    set("previoustrack", () => optionsRef.current.onPrevious())

    return () => {
      set("play", null)
      set("pause", null)
      set("stop", null)
      set("nexttrack", null)
      set("previoustrack", null)
    }
  }, [])

  // Drive a silent audio element so the OS keeps routing media keys to us. Its
  // play/pause state must MIRROR the real playback state, not merely "session
  // active": Chrome makes the `play` action available only when no media element
  // on the page is playing. If we left this element playing while the meditation
  // is paused, Chrome would consider media to be playing, the media button would
  // only ever offer `pause`, and the `play`/resume key would never reach us.
  // Pausing (not destroying) the element keeps the session alive so `play` still
  // routes here.
  useEffect(() => {
    if (typeof window === "undefined") return

    const shouldPlay = active && playbackState === "playing"

    if (shouldPlay && !silentAudioRef.current) {
      const el = new Audio(createSilentWavDataUri())
      el.loop = true
      // A hint to the OS that this is speech-like content, not music.
      el.setAttribute("aria-hidden", "true")
      silentAudioRef.current = el
    }

    const el = silentAudioRef.current
    if (!el) return

    if (shouldPlay) {
      // play() may reject if there's no user activation yet; that's fine, the
      // next user gesture (e.g. the Play button) will succeed.
      el.play().catch(() => {})
    } else {
      el.pause()
    }
  }, [active, playbackState])

  // Release the silent audio on unmount.
  useEffect(
    () => () => {
      silentAudioRef.current?.pause()
      silentAudioRef.current = null
    },
    []
  )

  // Reflect the current playback state.
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return
    navigator.mediaSession.playbackState = playbackState
  }, [playbackState])

  // Update metadata (shown on lock screen / notification).
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return
    if (typeof MediaMetadata === "undefined") return

    if (active) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: title || "Meditation",
        artist: artist || "Meditation Reader",
      })
    } else {
      navigator.mediaSession.metadata = null
    }
  }, [active, title, artist])

  // Reflect progress through a known-duration segment (the pause block) on the
  // OS scrubber. Depend on the primitive fields, not the object identity, so a
  // fresh { duration, position } each render doesn't re-run this needlessly.
  const duration = position?.duration
  const positionSecs = position?.position
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return
    if (typeof navigator.mediaSession.setPositionState !== "function") return

    try {
      if (active && duration != null && positionSecs != null && duration > 0) {
        navigator.mediaSession.setPositionState({
          duration,
          position: Math.min(Math.max(positionSecs, 0), duration),
          // Position freezes when playbackState is "paused"; keeping the rate at
          // 1 while playing lets the OS interpolate smoothly between our updates.
          playbackRate: playbackState === "playing" ? 1 : 0,
        })
      } else {
        // Unknown duration (speech) or inactive: clear the scrubber.
        navigator.mediaSession.setPositionState()
      }
    } catch {
      // setPositionState throws on invalid values; ignore rather than break.
    }
  }, [active, playbackState, duration, positionSecs])
}
