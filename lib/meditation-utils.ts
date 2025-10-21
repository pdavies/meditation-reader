import type { MeditationBlock } from "@/app/player/page"

export function calculateSpeakingTime(blocks: MeditationBlock[]): number {
  return blocks
    .filter((b) => b.type === "text")
    // 10 characters per second as a rough estimate of speaking speed
    .reduce((sum, b) => sum + b.content.length, 0) / 10
}

export function calculatePauseTime(blocks: MeditationBlock[]): number {
  return blocks
    .filter((b) => b.type === "pause")
    .reduce((sum, b) => sum + (b.duration || 0), 0)
}

export function calculateTotalDuration(blocks: MeditationBlock[]): number {
  return calculateSpeakingTime(blocks) + calculatePauseTime(blocks)
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${secs.toString().padStart(2, "0")}`
}
