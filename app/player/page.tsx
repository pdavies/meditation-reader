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

type TextBlock = {
  id: string
  type: "text"
  content: string
}

type PauseBlock = {
  id: string
  type: "pause"
  duration: number
}

export type MeditationBlock = TextBlock | PauseBlock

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

  const processBlock = useCallback(async (block: MeditationBlock) => {
    if (block.type === "text" && block.content.trim()) {
      // Vibrate if enabled and supported
      const settings = SettingsManager.getSettings()
      if (settings.vibrateOnTextBlock && 'vibrate' in navigator) {
        try {
          if (!navigator.vibrate(100)) {
            console.debug('Vibration not available')
          }
        } catch (error) {
          // Silently fail if vibration is not supported or fails
          console.debug('Vibration not available:', error)
        }
      }
      
      cleanupAudio()
      setAudioError(null)
      // Start per-second tracking for speech
      setSpeechElapsed(0)
      if (speechTimerRef.current) {
        clearInterval(speechTimerRef.current)
        speechTimerRef.current = null
      }
      speechTimerRef.current = setInterval(() => {
        if (isPlayingRef.current) setSpeechElapsed((prev) => prev + 1)
      }, 1000)
      
      const result = await audioService.speak(block.content)
      
      if (result.success) {
        console.log(`Audio finished for block ${currentBlockIndex}`)
        if (speechTimerRef.current) {
          clearInterval(speechTimerRef.current)
          speechTimerRef.current = null
        }
        // Speech progress is clamped to its allotted region via getProgress
        if (isPlayingRef.current) {
          setTimeout(() => advanceToNextBlock(), 100)
        }
      } else {
        console.error("Audio playback failed:", result.error)
        setAudioError(result.error || "Audio playback failed")
        // Failure still advances to next block; progress is derived
        if (speechTimerRef.current) {
          clearInterval(speechTimerRef.current)
          speechTimerRef.current = null
        }
        if (isPlayingRef.current) {
          setTimeout(() => advanceToNextBlock(), 1000)
        }
      }
    } else if (block.type === "pause") {
      setPauseTimeRemaining(block.duration)
      // Stop speech timer when entering a pause
      if (speechTimerRef.current) {
        clearInterval(speechTimerRef.current)
        speechTimerRef.current = null
        setSpeechElapsed(0)
      }
      
      // Start countdown directly here instead of in useEffect
      const runCountdown = (timeLeft: number) => {
        if (timeLeft <= 0) {
          setPauseTimeRemaining(0)
          setTimeout(() => advanceToNextBlock(), 100)
          return
        }
        
        pauseTimerRef.current = setTimeout(() => {
          if (isPlayingRef.current) {
            setPauseTimeRemaining(timeLeft - 1)
            // Pause progress is reflected via pauseTimeRemaining in getProgress
            runCountdown(timeLeft - 1)
          }
        }, 1000)
      }
      
      runCountdown(block.duration)
    } else {
      // Empty text block, skip it
      if (isPlayingRef.current) {
        setTimeout(advanceToNextBlock, 100)
      }
    }
  }, [audioService, cleanupAudio, advanceToNextBlock, currentBlockIndex])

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
      if (currentBlock.type === "pause" && pauseTimeRemaining > 0) {
        // Resume pause countdown from remaining time
        const runCountdown = (timeLeft: number) => {
          if (timeLeft <= 0) {
            setPauseTimeRemaining(0)
            setTimeout(() => {
              isResumingRef.current = false // Clear flag before advancing
              advanceToNextBlock()
            }, 100)
            return
          }
          
          pauseTimerRef.current = setTimeout(() => {
            if (isPlayingRef.current) {
              setPauseTimeRemaining(timeLeft - 1)
              // Progress derived; ticking handled by pauseTimeRemaining
              runCountdown(timeLeft - 1)
            }
          }, 1000)
        }
        
        runCountdown(pauseTimeRemaining)
      } else {
        // For text blocks or fresh start, process normally
        setSpeechElapsed(0)
        processBlock(currentBlock)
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


  const getProgress = () => {
    if (!meditation || meditation.blocks.length === 0 || totalEstimatedDuration === 0) return 0
    const idx = currentBlockIndex
    const completedBefore = blockDurations.slice(0, Math.min(idx, blockDurations.length)).reduce((a, b) => a + b, 0)
    let inProgress = 0
    if (idx < meditation.blocks.length) {
      const current = meditation.blocks[idx]
      const allotted = blockDurations[idx] || 0
      if (current?.type === "pause") {
        const elapsedPause = Math.max(0, Math.min(allotted, allotted - pauseTimeRemaining))
        inProgress = elapsedPause
      } else {
        // For speech blocks, show per-second movement (clamped to allotted)
        inProgress = Math.min(speechElapsed, allotted)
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
                    currentBlock.type === "text" && (
                      <span className="italic">{currentBlock.content}</span>
                    )
                  ) : (
                    <span>Press play to begin</span>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-sm text-gray-600">
                  <span>Progress</span>
                  <span>
                    {Math.min(currentBlockIndex + 1, meditation.blocks.length)} / {meditation.blocks.length}
                  </span>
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
                      index === currentBlockIndex ? "bg-blue-50 border-blue-200" : "bg-gray-50"
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm font-medium text-gray-500">{index + 1}.</span>
                      {block.type === "text" ? (
                        <span className="text-sm text-gray-700 italic">{block.content}</span>
                      ) : (
                        <span className="text-sm text-gray-400">({formatDuration(block.duration)} pause)</span>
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
