import type { MeditationBlock } from "@/app/player/page"

export function visibleBlocks(blocks: MeditationBlock[]): MeditationBlock[] {
  return blocks.filter((b) => !b.hidden)
}

export function calculateSpeakingTime(blocks: MeditationBlock[]): number {
  return blocks.reduce((sum, b) => sum + b.content.length, 0) / 10
}

export function calculatePauseTime(blocks: MeditationBlock[]): number {
  return blocks.reduce((sum, b) => sum + b.pauseAfter, 0)
}

export function calculateTotalDuration(blocks: MeditationBlock[]): number {
  return calculateSpeakingTime(blocks) + calculatePauseTime(blocks)
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${secs.toString().padStart(2, "0")}`
}

// For estimates, where showing seconds would suggest false precision
export function formatApproxMinutes(seconds: number): string {
  return `~${Math.max(1, Math.round(seconds / 60))} min`
}
