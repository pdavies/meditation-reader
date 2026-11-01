"use client"

import { Button } from "@/components/ui/button"
import { PageHeader, headerActionClass } from "@/components/ui/page-header"
import { Progress } from "@/components/ui/progress"
import { Pause, Play, SkipForward, Square, AlertCircle, SquarePen } from "lucide-react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState, useRef, useCallback } from "react"
import { AudioService } from "@/lib/audio-service"
import { formatDuration, formatApproxMinutes, calculateTotalDuration, visibleBlocks } from "@/lib/meditation-utils"


export type MeditationBlock = {
  id: string
  content: string
  pauseAfter: number
  // Hidden blocks stay in the script but are skipped entirely during playback
  hidden?: boolean
}

export interface Meditation {
  id: string
  title: string
  description: string
  blocks: MeditationBlock[]
  createdAt: string
}

type PlayState = "idle" | "playing" | "paused" | "finished"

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

  const blockRefs = useRef<(HTMLButtonElement | null)[]>([])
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

    // The container is the offsetParent, so offsetTop is relative to it
    container.scrollTo({ top: el.offsetTop - 8, behavior: 'smooth' })
  }, [currentBlockIndex])

  const blockDurations = meditation?.blocks.map((b) => calculateTotalDuration([b])) || []
  const totalEstimatedDuration = meditation ? calculateTotalDuration(meditation.blocks) : 0

  useEffect(() => {
    // Load meditation data
    const stored = localStorage.getItem("meditations")
    if (stored) {
      // Hidden blocks are dropped up front, so the rest of the player only ever
      // sees (and indexes into) the blocks that will actually play.
      const found: Meditation | undefined = JSON.parse(stored).find((m: Meditation) => m.id === scriptId)
      setMeditation(found ? { ...found, blocks: visibleBlocks(found.blocks) } : null)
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

  const getProgress = () => {
    if (!meditation || meditation.blocks.length === 0 || totalEstimatedDuration === 0) return 0
    const idx = currentBlockIndex
    const completedBefore = blockDurations.slice(0, Math.min(idx, blockDurations.length)).reduce((a, b) => a + b, 0)
    let inProgress = 0
    if (idx < meditation.blocks.length) {
      const current = meditation.blocks[idx]
      const speakingEstimate = current.content.length / 10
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
      <div className="flex min-h-dvh items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading script...</p>
        </div>
      </div>
    )
  }

  const currentBlock = meditation.blocks[currentBlockIndex]
  const isActive = playState === "playing" || playState === "paused"
  const stepCount = meditation.blocks.length

  const mainControl =
    playState === "playing"
      ? { label: "Pause", icon: <Pause className="size-7 fill-current" />, onClick: pauseMeditation }
      : playState === "paused"
        ? { label: "Resume", icon: <Play className="size-7 translate-x-0.5 fill-current" />, onClick: resumeMeditation }
        : { label: playState === "finished" ? "Play again" : "Play", icon: <Play className="size-7 translate-x-0.5 fill-current" />, onClick: startMeditation }

  return (
    <div className="flex h-dvh flex-col">
      <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col px-4 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <PageHeader
          title={meditation.title}
          subtitle={
            isActive
              ? `Step ${currentBlockIndex + 1} of ${stepCount}`
              : `${playState === "finished" ? "Finished · " : ""}${formatApproxMinutes(totalEstimatedDuration)} · ${stepCount} ${stepCount === 1 ? "step" : "steps"}`
          }
          back={{ href: "/", label: "Scripts" }}
          actions={
            <Button asChild variant="ghost" className={headerActionClass}>
              <Link href={`/editor?id=${meditation.id}`}>
                <SquarePen />
                Edit
              </Link>
            </Button>
          }
        />

        {audioError && (
          <div className="mb-3 rounded-xl border border-orange-300/60 bg-orange-50 p-3 text-sm text-orange-900 dark:border-orange-400/30 dark:bg-orange-950/40 dark:text-orange-200">
            <div className="flex items-center gap-2 font-medium">
              <AlertCircle className="size-4 shrink-0" />
              <span>Audio issue: {audioError}</span>
            </div>
            <p className="mt-1">
              Playback will continue, but audio may not be available.
              Try <Link href="/settings" className="underline">adjusting settings</Link>.
            </p>
          </div>
        )}

        {/* The current block, with the time that goes with it: its pause counting
            down, or (faded) the pause still to come while it is being spoken.
            It grows to fit long text, shrinking only as far as the step list's
            minimum height allows; past that the text scrolls. */}
        {isActive && currentBlock && (
          <div className="mb-3 flex gap-4 rounded-2xl border bg-card px-4 py-3">
            <p className="scroll-fade min-w-0 flex-1 overflow-y-auto text-lg leading-relaxed" aria-live="polite">
              {currentBlock.content}
            </p>
            {(blockPhase === "paused" || currentBlock.pauseAfter > 0) && (
              <span className="flex shrink-0 flex-col items-end self-start">
                <span
                  className={`text-4xl font-light tabular-nums ${blockPhase === "paused" && playState === "playing" ? "text-foreground" : "text-muted-foreground/60"}`}
                  aria-label={blockPhase === "paused" ? `${pauseTimeRemaining} seconds of pause left` : `${currentBlock.pauseAfter} second pause to follow`}
                >
                  {formatDuration(blockPhase === "paused" ? pauseTimeRemaining : currentBlock.pauseAfter)}
                </span>
                {playState === "paused" && <span className="text-sm text-muted-foreground">Paused</span>}
              </span>
            )}
          </div>
        )}

        {/* Free-scrolling script. Tap any step to play from there. */}
        <div ref={overviewScrollRef} className="relative -mx-1 min-h-28 flex-1 overflow-y-auto px-1 pb-4">
          <ol className="flex flex-col gap-2">
            {meditation.blocks.map((block, index) => {
              const isCurrent = index === currentBlockIndex && isActive
              return (
                <li key={block.id}>
                  <button
                    ref={(el) => { blockRefs.current[index] = el }}
                    onClick={() => jumpToBlock(index)}
                    aria-current={isCurrent ? "step" : undefined}
                    className={`grid w-full grid-cols-[1.5rem_1fr_auto] items-baseline gap-2 rounded-xl border px-4 py-3 text-left outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 ${
                      isCurrent
                        ? "border-primary/40 bg-accent text-accent-foreground"
                        : "border-transparent bg-card/60 hover:bg-card"
                    }`}
                  >
                    <span className={`text-sm tabular-nums ${isCurrent ? "font-semibold" : "text-muted-foreground"}`}>{index + 1}</span>
                    <span className={`text-base leading-relaxed ${isCurrent ? "font-medium" : ""}`}>{block.content}</span>
                    <span className="text-sm tabular-nums text-muted-foreground">
                      {block.pauseAfter > 0 ? formatDuration(block.pauseAfter) : ""}
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </div>
      </div>

      <div className="border-t bg-card pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-2xl flex-col gap-3 px-4 pt-3">
          {/* Durations are estimates, so the bar shows proportion only, no times */}
          <Progress value={getProgress()} className="h-1.5" aria-label="Overall progress (estimated)" />
          <div className="grid grid-cols-3 items-center">
            <Button
              variant="ghost"
              onClick={stopMeditation}
              disabled={!isActive}
              className="h-auto flex-col gap-1 justify-self-start px-3 py-1.5 text-xs text-muted-foreground"
            >
              <Square className="size-5" />
              Stop
            </Button>
            <Button
              onClick={mainControl.onClick}
              className="size-16 justify-self-center rounded-full [&_svg:not([class*='size-'])]:size-7"
              aria-label={mainControl.label}
            >
              {mainControl.icon}
            </Button>
            <Button
              variant="ghost"
              onClick={skipToNext}
              disabled={!isActive}
              className="h-auto flex-col gap-1 justify-self-end px-3 py-1.5 text-xs text-muted-foreground"
            >
              <SkipForward className="size-5" />
              Skip
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
