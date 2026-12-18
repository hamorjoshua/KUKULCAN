import { boards, targetsFor } from '../src/engine/boards.ts'
import { findWin } from './solver.ts'

const args = process.argv.slice(2)
const seed = Number(args.find((a) => !a.startsWith('--')) ?? boards[0])
if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
  throw new RangeError('Expected a 32-bit seed')
const flags = { SHORT_GAME: args.includes('--short'), WAKE_UP: args.includes('--wake') }
const level = args.includes('--distinction') ? 'Distinction' : 'Standard'
const target = targetsFor(flags)[level === 'Distinction' ? 2 : 1]!
const proof = findWin(seed, flags, target)
if (proof) {
  console.log(JSON.stringify({ seed, flags, target, ...proof }, null, 2))
} else {
  console.error(`Search found no ${level} line for seed ${seed} within its width limit.`)
  process.exitCode = 1
}
