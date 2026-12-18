import type { Flags } from './index.ts'

// Each seed has a complete, replay-verified Standard solution in all four
// rule combinations. Lead with a wide shadow covering three positions.
export const boards: number[] = Array.from({ length: 48 }, (_, i) => 1 + ((i + 5) % 48))

// Lesson, Standard, Distinction. Run npm run balance for rates.
export const targets: number[] = [24, 33, 38]
export const shortTargets: number[] = [13, 18, 23]
export const wakeTargets: number[] = [30, 36, 42]
export const shortWakeTargets: number[] = [17, 22, 25]

export function targetsFor(flags: Partial<Flags>): number[] {
  if (flags.WAKE_UP) return flags.SHORT_GAME ? shortWakeTargets : wakeTargets
  return flags.SHORT_GAME ? shortTargets : targets
}
