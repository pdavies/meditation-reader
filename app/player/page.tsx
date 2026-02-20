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
import { SettingsManager } from "@/lib/settings"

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
  const [speechDone, setSpeechDone] = useState(false)
  
  const pauseTimerRef = useRef<NodeJS.Timeout | null>(null)
  const speechTimerRef = useRef<NodeJS.Timeout | null>(null)
  const isPlayingRef = useRef(false)
  const isResumingRef = useRef(false)
  const blockRefs = useRef<(HTMLDivElement | null)[]>([])
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)

  // Keep refs in sync
  useEffect(() => { isPlayingRef.current = playState === "playing" }, [playState])

  // Auto-scroll to current block when index changes
  useEffect(() => {
    if (currentBlockIndex >= 0 && blockRefs.current[currentBlockIndex] && scrollContainerRef.current) {
      const currentBlockElement = blockRefs.current[currentBlockIndex]
      if (currentBlockElement) {
        currentBlockElement.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
          inline: 'nearest'
        })
      }
    }
  }, [currentBlockIndex])

  // Helper functions
  const cleanupTimers = useCallback(() => {
    if (pauseTimerRef.current) {
      clearTimeout(pauseTimerRef.current)
      pauseTimerRef.current = null
    }
    if (speechTimerRef.current) {
      clearInterval(speechTimerRef.current)
      speechTimerRef.current = null
    }
  }, [])

  const cleanupAudio = useCallback(() => audioService.stop(), [audioService])

  const resetMeditationState = useCallback(() => {
    setPlayState("idle")
    setCurrentBlockIndex(0)
    setPauseTimeRemaining(0)
    setSpeechElapsed(0)
    setBlockPhase("speaking")
    setSpeechDone(false)
    setAudioError(null)
    cleanupTimers()
    cleanupAudio()
  }, [cleanupTimers, cleanupAudio])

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

  const advanceToNextBlock = useCallback(() => {
    if (!meditation) return

    setCurrentBlockIndex((prevIndex) => {
      const nextIndex = prevIndex + 1
  
      if (nextIndex >= meditation.blocks.length) {
        // Meditation finished
        setPlayState("finished")
        setPauseTimeRemaining(0)
        setAudioError(null)
        cleanupAudio()
        return meditation.blocks.length
      }

      return nextIndex
    })
  }, [meditation, cleanupAudio])

  const startPausePhase = useCallback((duration: number) => {
    setBlockPhase("paused")
    setPauseTimeRemaining(duration)

    const runCountdown = (timeLeft: number) => {
      if (timeLeft <= 0) {
        setPauseTimeRemaining(0)
        setTimeout(() => advanceToNextBlock(), 100)
        return
      }

      pauseTimerRef.current = setTimeout(() => {
        if (isPlayingRef.current) {
          setPauseTimeRemaining(timeLeft - 1)
          runCountdown(timeLeft - 1)
        }
      }, 1000)
    }

    runCountdown(duration)
  }, [advanceToNextBlock])

  const processBlock = useCallback(async (block: MeditationBlock) => {
    setBlockPhase("speaking")
    setSpeechDone(false)
    setSpeechElapsed(0)

    if (block.content.trim()) {
      // Vibrate if enabled and supported
      const settings = SettingsManager.getSettings()
      if (settings.vibrateOnTextBlock && 'vibrate' in navigator) {
        try {
          if (!navigator.vibrate(100)) {
            console.debug('Vibration not available')
          }
        } catch (error) {
          console.debug('Vibration not available:', error)
        }
      }

      cleanupAudio()
      setAudioError(null)
      // Start per-second tracking for speech
      if (speechTimerRef.current) {
        clearInterval(speechTimerRef.current)
        speechTimerRef.current = null
      }
      speechTimerRef.current = setInterval(() => {
        if (isPlayingRef.current) setSpeechElapsed((prev) => prev + 1)
      }, 1000)

      const result = await audioService.speak(block.content)

      if (speechTimerRef.current) {
        clearInterval(speechTimerRef.current)
        speechTimerRef.current = null
      }
      setSpeechDone(true)

      if (!result.success) {
        console.error("Audio playback failed:", result.error)
        setAudioError(result.error || "Audio playback failed")
      }

      if (isPlayingRef.current) {
        if (block.pauseAfter > 0) {
          startPausePhase(block.pauseAfter)
        } else {
          setTimeout(() => advanceToNextBlock(), 100)
        }
      }
    } else {
      // Empty content — skip straight to pause or advance
      setSpeechDone(true)
      if (block.pauseAfter > 0) {
        startPausePhase(block.pauseAfter)
      } else if (isPlayingRef.current) {
        setTimeout(advanceToNextBlock, 100)
      }
    }
  }, [audioService, cleanupAudio, advanceToNextBlock, startPausePhase])

  // Process blocks when index changes
  useEffect(() => {
    if (!meditation || !isPlayingRef.current || currentBlockIndex >= meditation.blocks.length) return
    if (isResumingRef.current) return // Skip processing when resuming - let resumeMeditation handle it
    
    const currentBlock = meditation.blocks[currentBlockIndex]
    if (currentBlock && currentBlockIndex > 0) { // Skip first block as it's handled in startMeditation
      processBlock(currentBlock)
    }
  }, [currentBlockIndex, meditation, isPlayingRef, processBlock])

  // Cleanup timers when component unmounts or meditation stops
  useEffect(() => {
    if (!isPlayingRef.current) cleanupTimers()
  }, [isPlayingRef, cleanupTimers])

  const startMeditation = () => {
    if (!meditation || meditation.blocks.length === 0) return

    setPlayState("playing")
    setAudioError(null)
    setPauseTimeRemaining(0)
    setCurrentBlockIndex(0)
    setSpeechElapsed(0)
    setBlockPhase("speaking")
    setSpeechDone(false)

    processBlock(meditation.blocks[0])
  }

  const pauseMeditation = () => {
    setPlayState("paused")
    cleanupAudio()
    cleanupTimers()
  }

  const resumeMeditation = () => {
    isResumingRef.current = true
    setPlayState("playing")
    setAudioError(null)

    const currentBlock = meditation?.blocks[currentBlockIndex]
    if (currentBlock) {
      if (blockPhase === "paused" && pauseTimeRemaining > 0) {
        // Resume pause countdown from remaining time
        const runCountdown = (timeLeft: number) => {
          if (timeLeft <= 0) {
            setPauseTimeRemaining(0)
            setTimeout(() => {
              isResumingRef.current = false
              advanceToNextBlock()
            }, 100)
            return
          }

          pauseTimerRef.current = setTimeout(() => {
            if (isPlayingRef.current) {
              setPauseTimeRemaining(timeLeft - 1)
              runCountdown(timeLeft - 1)
            }
          }, 1000)
        }

        runCountdown(pauseTimeRemaining)
      } else {
        // Re-speak the block from scratch
        setSpeechElapsed(0)
        setSpeechDone(false)
        processBlock(currentBlock)
        isResumingRef.current = false
      }
    }
  }

  const skipToNext = () => {
    cleanupAudio()
    cleanupTimers()
    setPauseTimeRemaining(0)
    setAudioError(null)
    advanceToNextBlock()
  }

  const jumpToBlock = useCallback((index: number) => {
    if (!meditation || index < 0 || index >= meditation.blocks.length) return

    cleanupTimers()
    cleanupAudio()
    setPauseTimeRemaining(0)
    setSpeechElapsed(0)
    setSpeechDone(false)
    setBlockPhase("speaking")
    setAudioError(null)

    // Prevent the block-processing effect from double-firing on index change
    isResumingRef.current = true
    isPlayingRef.current = true
    setPlayState("playing")
    setCurrentBlockIndex(index)

    processBlock(meditation.blocks[index])
    // Reset after the effect has had a chance to run
    setTimeout(() => { isResumingRef.current = false }, 0)
  }, [meditation, cleanupTimers, cleanupAudio, processBlock])

  const getProgress = () => {
    if (!meditation || meditation.blocks.length === 0 || totalEstimatedDuration === 0) return 0
    const idx = currentBlockIndex
    const completedBefore = blockDurations.slice(0, Math.min(idx, blockDurations.length)).reduce((a, b) => a + b, 0)
    let inProgress = 0
    if (idx < meditation.blocks.length) {
      const current = meditation.blocks[idx]
      const speakingEstimate = current.content.length / 10
      if (blockPhase === "speaking" && !speechDone) {
        inProgress = Math.min(speechElapsed, speakingEstimate)
      } else {
        // Speech done — count full speaking estimate + pause progress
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
                  {blockPhase === "paused" && pauseTimeRemaining > 0 ? formatDuration(pauseTimeRemaining) : ""}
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
                  <Button onClick={resetMeditationState} variant="destructive" size="lg">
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
                ref={scrollContainerRef}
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
