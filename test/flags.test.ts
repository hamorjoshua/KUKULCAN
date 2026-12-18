import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  C,
  initial,
  isTerminal,
  legalActions,
  preview,
  simulateAction,
  turns,
} from '../src/engine/index.ts'

test('short mode draws four cloud turns within two laps and ends on turn 24', () => {
  for (let i = 0; i < 32; i++) {
    let s = initial(i, { SHORT_GAME: true })
    assert.equal(turns(s), 24)
    assert.equal(new Set(s.clouds).size, 4)
    assert.ok(s.clouds.every((t) => 3 <= t && t <= 24))
    for (let turn = 1; turn <= 24; turn++) {
      assert.ok(!isTerminal(s))
      s = simulateAction(s, { type: 'wait' }).state
    }
    assert.ok(isTerminal(s))
    assert.equal(s.sun, 0)
  }
})

test('wake-up entry is clockwise, remembered through riding and cleared on step-off', () => {
  const early = { type: 'board', rider: 0, offset: 1 } as const
  const late = { type: 'board', rider: 0, offset: 3 } as const
  assert.throws(() => simulateAction(initial(0), early), RangeError)
  const s = initial(0, { WAKE_UP: true })
  assert.equal(legalActions(s).length, 1 + C.RIDERS * 4)
  assert.throws(() => simulateAction(s, { ...early, offset: 4 }), RangeError)
  const harvest = { type: 'step', rider: 0, effect: { type: 'harvest' } } as const
  const first = simulateAction(s, early).state
  assert.equal(first.riders[0], 2)
  assert.throws(() => simulateAction(first, harvest), RangeError)
  let last = simulateAction(s, late).state
  assert.equal(last.riders[0], 4)
  last = simulateAction(last, { type: 'wait' }).state
  last = simulateAction(last, { type: 'wait' }).state
  assert.equal(last.riders[0], 6)
  assert.equal(last.offsets[0], 3)
  const taken = simulateAction(last, harvest)
  assert.equal(taken.events[1]?.type, 'harvest')
  assert.equal(taken.state.offsets[0], 0)
  s.sun = 11
  assert.equal(simulateAction(s, late).state.riders[0], 3)
})

test('off, partial and full previews follow the same deterministic pipeline', () => {
  assert.equal(preview(initial(11)), null)
  const s = initial(11, { PREVIEW: 'partial' })
  const copy = structuredClone(s)
  const partial = preview(s)!
  assert.equal(partial.sun, 11)
  assert.deepEqual(partial.stock, s.stock)
  assert.deepEqual(s, copy)
  const full = initial(11, { PREVIEW: 'full' })
  assert.deepEqual(preview(full), simulateAction(full, { type: 'wait' }).state)
})
