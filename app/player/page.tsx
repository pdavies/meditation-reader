"use client"

import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Pause, Play, SkipForward, Square, AlertCircle, Settings, Edit } from "lucide-react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState, useRef, useCallback } from "react"
import { AudioService } from "@/lib/audio-service"
import { formatDuration, calculateTotalDuration } from "@/lib/meditation-utils"
import { useMediaSession } from "@/lib/use-media-session"


export type MeditationBlock = {
  id: string
  content: string
  pauseAfter: number
}

export interface Meditation {
  id: string
  title: string
  description: string
  blocks: MeditationBlock[]
  createdAt: string
}

type PlayState = "idle" | "playing" | "paused" | "finished"

// Rough speech-duration estimate (~10 characters/second) used for progress
// display. Speech synthesis has no known duration, so this is a best guess.
const estimateSpeechSeconds = (content: string) => content.length / 10

export default function PlayerPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const scriptId = searchParams.get("id")

  const [meditation, setMeditation] = useState<Meditation | null>(null)
  const [currentBlockIndex, setCurrentBlockIndex] = useState(0)
  const [playState, setPlayState] = useState<PlayState>("idle")
  const [pauseTimeRemaining, setPauseTimeRemaining] = useState(0)
  const [audioError, setAudioError] = useState<string | null>(null)
  const [audioService] = useState(() => new AudioService())
  // Per-second speech tracking to show progress within speech segments
  const [speechElapsed, setSpeechElapsed] = useState(0)
  const [blockPhase, setBlockPhase] = useState<"speaking" | "paused">("speaking")
  // Bumped when the user explicitly (re)starts a block, so the speaking effect
  // re-runs even if the index and phase happen to be unchanged.
  const [restartCount, setRestartCount] = useState(0)

  const blockRefs = useRef<(HTMLDivElement | null)[]>([])
  const overviewScrollRef = useRef<HTMLDivElement | null>(null)
  const wakeLockRef = useRef<WakeLockSentinel | null>(null)

  // Keep the screen awake while a meditation is active so speech/audio isn't
  // interrupted by the device sleeping. The OS releases the lock automatically
  // when the tab is backgrounded, so we re-acquire it on visibilitychange.
  useEffect(() => {
    if (!("wakeLock" in navigator)) return

    const isActive = playState === "playing" // || playState === "paused"

    const acquire = async () => {
      if (!isActive || wakeLockRef.current || document.visibilityState !== "visible") return
      try {
        wakeLockRef.current = await navigator.wakeLock.request("screen")
        wakeLockRef.current.addEventListener("release", () => {
          wakeLockRef.current = null
        })
      } catch {
        // Wake lock can be rejected (e.g. low battery); playback still continues.
      }
    }

    const release = () => {
      wakeLockRef.current?.release().catch(() => {})
      wakeLockRef.current = null
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") acquire()
    }

    if (isActive) {
      acquire()
      document.addEventListener("visibilitychange", handleVisibilityChange)
    } else {
      release()
    }

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange)
      if (!isActive) release()
    }
  }, [playState])

  // Release the wake lock on unmount
  useEffect(() => () => {
    wakeLockRef.current?.release().catch(() => {})
    wakeLockRef.current = null
  }, [])

  // Auto-scroll to current block within the overview container (not the page)
  useEffect(() => {
    const el = blockRefs.current[currentBlockIndex]
    const container = overviewScrollRef.current
    if (!el || !container) return

    const elTop = el.offsetTop - container.offsetTop
    container.scrollTo({ top: elTop, behavior: 'smooth' })
  }, [currentBlockIndex])

  const blockDurations = meditation?.blocks.map((b) => calculateTotalDuration([b])) || []
  const totalEstimatedDuration = meditation ? calculateTotalDuration(meditation.blocks) : 0

  useEffect(() => {
    // Load meditation data
    const stored = localStorage.getItem("meditations")
    if (stored) {
      setMeditation(JSON.parse(stored).find((m: Meditation) => m.id === scriptId))
    } else {
      router.push("/")
    }

    // Check if audio service is available
    if (!audioService.isAvailable()) {
      setAudioError("No audio backends are available")
    }
  }, [router, audioService, scriptId])

  // The only forward move through the script. Always resets the phase, so the
  // speaking effect owns the new block from its start.
  const goToNextBlock = useCallback(() => {
    if (!meditation) return

    const nextIndex = currentBlockIndex + 1
    if (nextIndex >= meditation.blocks.length) {
      setCurrentBlockIndex(meditation.blocks.length)
      setPlayState("finished")
    } else {
      setCurrentBlockIndex(nextIndex)
      setBlockPhase("speaking")
    }
  }, [meditation, currentBlockIndex])

  // Speaking phase. This effect owns the utterance for exactly one block, and
  // React runs its cleanup before any re-run — so speech that has been
  // superseded (skip, jump, pause, stop) resolves into a cancelled closure and
  // can no longer start a pause for a block we have already left.
  useEffect(() => {
    const block = meditation?.blocks[currentBlockIndex]
    if (playState !== "playing" || blockPhase !== "speaking" || !block) return

    let cancelled = false
    setPauseTimeRemaining(0)
    setSpeechElapsed(0)
    const ticker = setInterval(() => setSpeechElapsed((elapsed) => elapsed + 1), 1000)

    const speakBlock = async () => {
      if (block.content.trim()) {
        const result = await audioService.speak(block.content)
        if (cancelled) return
        if (!result.success) {
          console.error("Audio playback failed:", result.error)
          setAudioError(result.error || "Audio playback failed")
        }
      }
      setBlockPhase("paused")
      setPauseTimeRemaining(block.pauseAfter)
    }
    speakBlock()

    return () => {
      cancelled = true
      clearInterval(ticker)
      audioService.stop()
    }
  }, [playState, blockPhase, currentBlockIndex, restartCount, meditation, audioService])

  // Pause phase. The remaining time *is* the state, so each render arms a single
  // one-second timeout — there is no self-rescheduling chain that could double up
  // or outlive a skip. Pausing stops arming it; resuming picks up what is left.
  useEffect(() => {
    if (playState !== "playing" || blockPhase !== "paused") return

    if (pauseTimeRemaining <= 0) {
      goToNextBlock()
      return
    }

    const tick = setTimeout(() => setPauseTimeRemaining((remaining) => remaining - 1), 1000)
    return () => clearTimeout(tick)
  }, [playState, blockPhase, pauseTimeRemaining, goToNextBlock])

  // Controls only move state — the effects above react to it.
  const playFromBlock = (index: number) => {
    setAudioError(null)
    setCurrentBlockIndex(index)
    setBlockPhase("speaking")
    setPlayState("playing")
    setRestartCount((count) => count + 1)
  }

  const startMeditation = () => {
    if (!meditation || meditation.blocks.length === 0) return
    playFromBlock(0)
  }

  const jumpToBlock = (index: number) => {
    if (!meditation || index < 0 || index >= meditation.blocks.length) return
    playFromBlock(index)
  }

  const pauseMeditation = () => setPlayState("paused")

  const resumeMeditation = () => {
    setAudioError(null)
    setPlayState("playing")
  }

  const skipToNext = () => {
    setAudioError(null)
    goToNextBlock()
  }

  const stopMeditation = () => {
    setPlayState("idle")
    setCurrentBlockIndex(0)
    setBlockPhase("speaking")
    setPauseTimeRemaining(0)
    setSpeechElapsed(0)
    setAudioError(null)
  }

  // Combined play/resume entry point for hardware media controls: resume if
  // paused, otherwise (re)start from the beginning — mirrors the on-screen
  // Play / Resume buttons.
  const handleMediaPlay = () => {
    if (playState === "playing") return
    if (playState === "paused") {
      resumeMeditation()
    } else {
      startMeditation()
    }
  }

  // "Previous track": restart the current block, or step back one if we're
  // already near its start. playFromBlock bumps restartCount, so replaying the
  // current block re-runs the speaking effect even though the index is unchanged.
  const skipToPrevious = () => {
    if (blockPhase === "speaking" && speechElapsed < 3 && currentBlockIndex > 0) {
      jumpToBlock(currentBlockIndex - 1)
    } else {
      jumpToBlock(currentBlockIndex)
    }
  }

  // "Chapter" progress for the OS scrubber
  // A pause has an exact known length; speech is estimated by
  // character count (matching the progress bar) and capped, so the position
  // holds at the end of the estimate if the actual speech overruns it.
  const chapterBlock = meditation?.blocks[currentBlockIndex]
  const speechEstimate = chapterBlock ? estimateSpeechSeconds(chapterBlock.content) : 0
  const chapterPosition = chapterBlock
    ? blockPhase === "speaking"
      ? {
          duration: speechEstimate,
          position: Math.min(speechElapsed, speechEstimate),
        }
      : {
          duration: chapterBlock.pauseAfter,
          position: chapterBlock.pauseAfter - pauseTimeRemaining,
        }
    : null

  // Route headphone / lock-screen / notification media controls to playback.
  // Handlers are plain closures recreated each render; the hook reads them
  // through a ref, so they always see current state.
  useMediaSession({
    active: playState === "playing" || playState === "paused",
    playbackState:
      playState === "playing" ? "playing" : playState === "paused" ? "paused" : "none",
    title: meditation?.title ?? "",
    onPlay: handleMediaPlay,
    onPause: pauseMeditation,
    onStop: stopMeditation,
    onNext: skipToNext,
    onPrevious: skipToPrevious,
    position: chapterPosition,
  })

  const getProgress = () => {
    if (!meditation || meditation.blocks.length === 0 || totalEstimatedDuration === 0) return 0
    const idx = currentBlockIndex
    const completedBefore = blockDurations.slice(0, Math.min(idx, blockDurations.length)).reduce((a, b) => a + b, 0)
    let inProgress = 0
    if (idx < meditation.blocks.length) {
      const current = meditation.blocks[idx]
      const speakingEstimate = estimateSpeechSeconds(current.content)
      if (blockPhase === "speaking") {
        inProgress = Math.min(speechElapsed, speakingEstimate)
      } else {
        const pauseElapsed = current.pauseAfter - pauseTimeRemaining
        inProgress = speakingEstimate + Math.max(0, pauseElapsed)
      }
    }
    const elapsed = Math.min(completedBefore + inProgress, totalEstimatedDuration)
    return (elapsed / totalEstimatedDuration) * 100
  }

  if (!meditation) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading script...</p>
        </div>
      </div>
    )
  }

  const currentBlock = meditation.blocks[currentBlockIndex]

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="container mx-auto px-4 py-8">
        <PageHeader
          title={meditation.title}
          backHref="/"
          backLabel="Back"
          actions={[
            {
              type: "link",
              href: `/editor?id=${meditation.id}`,
              label: "Edit",
              icon: <Edit className="w-4 h-4 sm:mr-2" />,
              variant: "outline"
            },
            {
            type: "link",
            href: "/settings",
            label: "Settings",
            icon: <Settings className="w-4 h-4 sm:mr-2" />,
            variant: "outline"
          }]}
        />

        <div className="max-w-2xl mx-auto">
          {/* Audio Error Alert */}
          {audioError && (
            <Card className="mb-6 border-orange-200 bg-orange-50">
              <CardContent className="pt-6">
                <div className="flex items-center gap-2 text-orange-800">
                  <AlertCircle className="w-5 h-5" />
                  <span className="font-medium">Audio Issue:</span>
                  <span>{audioError}</span>
                </div>
                <p className="text-sm text-orange-700 mt-2">
                  Playback will continue, but audio may not be available.
                  Try <Link href="/settings" className="underline">adjusting settings</Link>.
                </p>
              </CardContent>
            </Card>
          )}

          <Card className="mb-8">
            <CardHeader>
              <CardTitle className="text-center">
                {playState === "finished"
                  ? "Meditation Complete"
                  : playState === "playing"
                    ? "Now Playing"
                    : playState === "paused"
                      ? "Paused"
                      : "Ready to Begin"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="text-center">
                <div className="text-6xl font-light text-gray-600 mb-2">
                  {pauseTimeRemaining > 0 ? formatDuration(pauseTimeRemaining) : ""}
                </div>
                <div className="text-lg text-gray-700 min-h-[2rem]">
                  {playState === "finished" ? (
                    <span className="text-green-600 font-medium">Complete 🧘‍♀️</span>
                  ) : currentBlock ? (
                    <span className="italic">{currentBlock.content}</span>
                  ) : (
                    <span>Press play to begin</span>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-sm text-gray-600">
                  <span>Progress</span>
                </div>
                <Progress value={getProgress()} className="h-2" />
              </div>

              <div className="flex justify-center gap-4">
                {playState !== "playing" && playState !== "paused" && (
                  <Button onClick={startMeditation} size="lg" className="px-8">
                    <Play className="w-5 h-5 mr-2" />
                    Play{playState === "finished" && " Again"}
                  </Button>
                )}

                {playState === "playing" && (
                  <>
                    <Button onClick={pauseMeditation} variant="outline" size="lg">
                      <Pause className="w-5 h-5 mr-2" />
                      Pause
                    </Button>
                    <Button onClick={skipToNext} variant="outline" size="lg">
                      <SkipForward className="w-5 h-5 mr-2" />
                      Skip
                    </Button>
                  </>
                )}

                {playState === "paused" && (
                  <Button onClick={resumeMeditation} size="lg" className="px-8">
                    <Play className="w-5 h-5 mr-2" />
                    Resume
                  </Button>
                )}

                {(playState === "playing" || playState === "paused") && (
                  <Button onClick={stopMeditation} variant="destructive" size="lg">
                    <Square className="w-5 h-5 mr-2" />
                    Stop
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="h-96 flex flex-col">
            <CardHeader className="pb-4 flex-shrink-0">
              <CardTitle>Overview</CardTitle>
            </CardHeader>
            <CardContent className="flex-1 overflow-hidden pb-6">
              <div
                ref={overviewScrollRef}
                className="h-full overflow-y-auto space-y-3 pr-2 pb-4"
              >
                {meditation.blocks.map((block, index) => (
                  <div
                    key={block.id}
                    ref={(el) => { blockRefs.current[index] = el }}
                    className={`p-3 rounded-lg border ${
                      index === currentBlockIndex && playState !== "idle" && playState !== "finished"
                        ? "bg-blue-50 border-blue-200"
                        : "bg-gray-50"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => jumpToBlock(index)}
                        className="flex-shrink-0 w-5 h-5 rounded-full bg-indigo-100 hover:bg-indigo-200 text-indigo-600 flex items-center justify-center transition-colors"
                        title={`Play from block ${index + 1}`}
                      >
                        <Play className="w-3 h-3 ml-0.5" />
                      </button>
                      <span className="text-sm font-medium text-gray-500">{index + 1}.</span>
                      <span className="text-sm text-gray-700 italic">{block.content}</span>
                      {block.pauseAfter > 0 && (
                        <span className="text-sm text-gray-400 ml-auto">{formatDuration(block.pauseAfter)}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
