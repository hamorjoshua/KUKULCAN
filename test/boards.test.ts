import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boards, targetsFor } from '../src/engine/boards.ts'
import { calibrate, findWin } from '../scripts/solver.ts'

for (const WAKE_UP of [false, true]) {
  for (const SHORT_GAME of [false, true]) {
    const flags = { SHORT_GAME, WAKE_UP }
    test(`all offered boards have verified wins with ${JSON.stringify(flags)}`, () => {
      const target = targetsFor(flags)[1]!
      const wins = boards.filter((seed) => calibrate(seed, flags).score >= target).length
      assert.ok(wins >= boards.length * 0.3 && wins <= boards.length * 0.5)
      for (const seed of boards) {
        assert.ok(findWin(seed, flags, target), `Missing proof for seed ${seed}`)
      }
    })
  }
}
