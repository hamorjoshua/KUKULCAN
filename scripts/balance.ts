import { boards, targetsFor } from '../src/engine/boards.ts'
import { calibrate, findWin } from './solver.ts'
import type { Flags } from '../src/engine/index.ts'

const args = process.argv.slice(2)
const sampleSize = Number(args.find((a) => !a.startsWith('--')) ?? 512)
const level = args.includes('--distinction') ? 'Distinction' : 'Standard'
if (!Number.isSafeInteger(sampleSize) || sampleSize < 1) {
  throw new RangeError('Expected a positive integer seed count')
}

function rates(scores: number[], targets: number[]): string {
  return targets
    .map((t) => {
      const wins = scores.filter((s) => s >= t).length
      return ((100 * wins) / scores.length).toFixed(1) + '%'
    })
    .join(' / ')
}

function report(flags: Partial<Flags>) {
  const name = [flags.SHORT_GAME ? '24 turns' : '36 turns', flags.WAKE_UP ? 'Wake-up' : 'Base']
  const targets = targetsFor(flags)
  const scores = Array.from({ length: sampleSize }, (_, i) => calibrate(i + 1, flags).score)
  const offered = boards.map((seed) => scores[seed - 1] ?? calibrate(seed, flags).score)
  const target = targets[level === 'Distinction' ? 2 : 1]!
  const failed = boards.filter((seed) => !findWin(seed, flags, target))
  console.log(name.join(' · '))
  console.log('Lesson / Standard / Distinction', targets.join(' / '))
  console.log(`Calibration seeds 1–${sampleSize}`, rates(scores, targets))
  console.log(`Offered seeds (${boards.length})`, rates(offered, targets))
  console.log(`Verified ${level} wins ${boards.length - failed.length} of ${boards.length}\n`)
  if (failed.length) {
    console.error(`No ${level} proof found for seeds`, failed)
    process.exitCode = 1
  }
}

for (const WAKE_UP of [false, true]) {
  for (const SHORT_GAME of [false, true]) report({ SHORT_GAME, WAKE_UP })
}
