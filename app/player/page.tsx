"use client"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { ArrowLeft, Pause, Play, SkipForward, Square, AlertCircle } from "lucide-react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState, useRef, useCallback } from "react"
import { createUtterance } from "@/lib/speech-synthesis"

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
  const isPreview = searchParams.get("preview") === "true"

  const [meditation, setMeditation] = useState<Meditation | null>(null)
  const [currentBlockIndex, setCurrentBlockIndex] = useState(0)
  const [playState, setPlayState] = useState<PlayState>("idle")
  const [pauseTimeRemaining, setPauseTimeRemaining] = useState(0)
  const [speechSynthesis, setSpeechSynthesis] = useState<SpeechSynthesis | null>(null)
  const [speechError, setSpeechError] = useState<string | null>(null)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])

  const pauseTimerRef = useRef<NodeJS.Timeout | null>(null)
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
  }, [])

  const cleanupSpeech = useCallback(() => {
    if (speechSynthesis) speechSynthesis.cancel()
  }, [speechSynthesis])

  const resetMeditationState = useCallback(() => {
    setPlayState("idle")
    setCurrentBlockIndex(0)
    setPauseTimeRemaining(0)
    // setSpeechError(null)
    cleanupTimers()
    cleanupSpeech()
    // isResumingRef.current = false // Clear resume flag
  }, [cleanupTimers, cleanupSpeech])

  const createSpeechUtterance = useCallback((text: string, onUtteranceEnd: () => void) => {
    if (!speechSynthesis) return null

    const utterance = createUtterance(text, voices)

    // utterance.onstart = () => setSpeechError(null)
    utterance.onend = onUtteranceEnd
    utterance.onerror = (event) => {
      // Ignore interrupted error
      if (event.error !== "interrupted") {
        console.error("Speech synthesis error:", event.error)
        setSpeechError(`Speech error: ${event.error}`)
        if (isPlayingRef.current) {
          setTimeout(onUtteranceEnd, 1000)
        }
      }
    }

    return utterance
  }, [speechSynthesis, voices])

  useEffect(() => {
    // Load meditation data
    const storageKey = isPreview ? "previewMeditation" : "currentMeditation"
    const stored = sessionStorage.getItem(storageKey)
    if (stored) {
      setMeditation(JSON.parse(stored))
    } else {
      router.push("/library")
    }

    // Initialize speech synthesis
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      const synth = window.speechSynthesis
      setSpeechSynthesis(synth)

      const loadVoices = () => setVoices(synth.getVoices())

      // This is not LLM verbosity, the Speech Synthesis API takes time to warm up and return voices
      if (synth.getVoices().length > 0) {
        loadVoices()
      } else {
        synth.addEventListener("voiceschanged", loadVoices)
      }

      return () => synth.removeEventListener("voiceschanged", loadVoices)
    } else {
      setSpeechError("Speech synthesis is not supported in this browser")
    }
  }, [isPreview, router])

  const advanceToNextBlock = useCallback(() => {
    if (!meditation) return

    setCurrentBlockIndex((prevIndex) => {
      const nextIndex = prevIndex + 1
  
      if (nextIndex >= meditation.blocks.length) {
        // Meditation finished
        setPlayState("finished")
        setPauseTimeRemaining(0)
        // setSpeechError(null)
        cleanupSpeech()
        return meditation.blocks.length
      }

      return nextIndex
    })
  }, [meditation, cleanupSpeech])

  const processBlock = useCallback((block: MeditationBlock) => {
    if (block.type === "text" && block.content.trim()) {
      const utterance = createSpeechUtterance(block.content, () => {
        console.log(`Speech finished for block ${currentBlockIndex}`)
        if (isPlayingRef.current) {
          setTimeout(() => advanceToNextBlock(), 100)
        }
      })

      if (utterance) {
        cleanupSpeech()
        // Give speech synthesis more time to settle, especially after pause/resume
        setTimeout(() => {
          if (speechSynthesis && isPlayingRef.current) {
            // Ensure speech synthesis is ready
            if (speechSynthesis.paused) {
              speechSynthesis.resume()
            }
            speechSynthesis.speak(utterance)
          }
        }, 150)
      } else {
        setSpeechError("Speech synthesis not available")
        if (isPlayingRef.current) {
          setTimeout(() => advanceToNextBlock(), 100)
        }
      }
    } else if (block.type === "pause") {
      setPauseTimeRemaining(block.duration)
      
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
  }, [createSpeechUtterance, cleanupSpeech, speechSynthesis, advanceToNextBlock, currentBlockIndex])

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
    // setSpeechError(null)
    setPauseTimeRemaining(0)
    setCurrentBlockIndex(0)
    // isResumingRef.current = false // Clear resume flag when starting fresh
    
    processBlock(meditation.blocks[0])
  }

  const pauseMeditation = () => {
    setPlayState("paused")
    cleanupSpeech()
    cleanupTimers()
    // isResumingRef.current = false // Clear resume flag when pausing
  }

  const resumeMeditation = () => {
    isResumingRef.current = true
    setPlayState("playing")
    // setSpeechError(null)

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
              runCountdown(timeLeft - 1)
            }
          }, 1000)
        }
        
        runCountdown(pauseTimeRemaining)
      } else {
        // For text blocks or fresh start, process normally
        processBlock(currentBlock)
        // isResumingRef.current = false // Clear flag after processing
      }
    } else {
      // isResumingRef.current = false // Clear flag if no block
    }
  }

  const skipToNext = () => {
    cleanupSpeech()
    cleanupTimers()
    setPauseTimeRemaining(0)
    // setSpeechError(null)
    advanceToNextBlock()
  }

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, "0")}`
  }

  const getProgress = () => {
    if (!meditation || meditation.blocks.length === 0) return 0
    return (Math.min(currentBlockIndex, meditation.blocks.length) / meditation.blocks.length) * 100
  }

  if (!meditation) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading meditation...</p>
        </div>
      </div>
    )
  }

  const currentBlock = meditation.blocks[currentBlockIndex]

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center gap-4 mb-8">
          <Link href={isPreview ? "/editor" : "/library"}>
            <Button variant="ghost" size="sm">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back
            </Button>
          </Link>
          <h1 className="text-3xl font-bold text-gray-900">
            {isPreview ? "Preview: " : ""}
            {meditation.title}
          </h1>
        </div>

        <div className="max-w-2xl mx-auto">
          {/* Speech Error Alert */}
          {speechError && (
            <Card className="mb-6 border-orange-200 bg-orange-50">
              <CardContent className="pt-6">
                <div className="flex items-center gap-2 text-orange-800">
                  <AlertCircle className="w-5 h-5" />
                  <span className="font-medium">Audio Issue:</span>
                  <span>{speechError}</span>
                </div>
                <p className="text-sm text-orange-700 mt-2">
                  Playback will continue, but audio may not be available.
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
                  {pauseTimeRemaining > 0 ? formatTime(pauseTimeRemaining) : ""}
                </div>
                <div className="text-lg text-gray-700 min-h-[2rem]">
                  {playState === "finished" ? (
                    <span className="text-green-600 font-medium">Complete 🧘‍♀️</span>
                  ) : currentBlock ? (
                    currentBlock.type === "text" && (
                      <span className="italic">{currentBlock.content}</span>
                    )
                  ) : (
                    <span>Press play to begin your meditation</span>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-sm text-gray-600">
                  <span>Progress</span>
                  <span>
                    {Math.min(currentBlockIndex, meditation.blocks.length)} / {meditation.blocks.length} blocks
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
                      <span className="text-sm font-medium capitalize">{block.type}</span>
                      {block.type === "pause" && (
                        <span className="text-sm text-gray-600">({formatTime(block.duration || 0)})</span>
                      )}
                    </div>
                    {block.type === "text" && (
                      <p className="text-sm text-gray-700 italic">&quot;{block.content || "Empty text block"}&quot;</p>
                    )}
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
