import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  C,
  initial,
  isTerminal,
  legalActions,
  score,
  shadeCounts,
  simulateAction,
  turns,
  growthAhead,
  actionWorks,
} from '../src/engine/index.ts'
import type { Action, Effect, State } from '../src/engine/index.ts'

const wait = { type: 'wait' } as const
const board = (rider: number): Action => ({ type: 'board', rider })
const step = (effect: Effect, rider = 0): Action => ({ type: 'step', rider, effect })
const decline = step({ type: 'decline' })

function fixture(p: number): State {
  const s = initial(0)
  s.riders[0] = p
  s.sites.fill(null)
  s.sites[6] = 'wall'
  s.stock[p] = { light: 1, shade: 2 }
  return s
}

test('setup uses a 32-bit Mulberry32 draw for one wall followed by four distinct cloud turns', () => {
  const s = initial(0)
  assert.equal(s.sites.indexOf('wall'), 3)
  assert.deepEqual(s.clouds, [3, 7, 10, 18])
  assert.equal(s.rng, (5 * 0x6d2b79f5) >>> 0)
  assert.deepEqual(s, initial(2 ** 32))
  assert.deepEqual(s.inventory, { post: 4, wall: 2 })
  assert.deepEqual(legalActions(s), [wait, board(0), board(1), board(2)])
  assert.deepEqual(s.riders, [null, null, null])
  assert.ok(s.stock.every((g) => g.light === 0 && g.shade === 0))
  assert.equal(score(s), 0)
})

test('board, ride, sun, growth, Noon are distinct snapshots. Newly boarded rider moves too', () => {
  const input = initial(104)
  const copy = structuredClone(input)
  const result = simulateAction(input, board(2))
  assert.deepEqual(input, copy)
  assert.deepEqual(result, simulateAction(JSON.parse(JSON.stringify(copy)), board(2)))
  const { state, events } = result
  assert.deepEqual(
    events.map((e) => e.type),
    ['board', 'ride', 'sun', 'growth', 'noon'],
  )
  assert.equal(events[0]!.state.riders[2], 0)
  assert.equal(events[1]!.state.riders[2], 1)
  assert.equal(events[1]!.state.sun, 0)
  assert.equal(events[2]!.state.sun, 11)
  assert.equal(events[2]!.state.stock[11]!.light, 0)
  assert.equal(events[3]!.state.stock[11]!.light, 1)
  assert.equal(events[4]!.state.stock[11]!.light, 0)
  assert.equal(state.turn, 2)
  assert.throws(() => simulateAction(state, board(2)), RangeError)
  assert.throws(() => simulateAction(input, decline), RangeError)
})

test('riders may share a position, one can step off while another keeps riding', () => {
  let s = simulateAction(initial(0), board(1)).state
  for (let i = 0; i < 5; i++) s = simulateAction(s, wait).state
  assert.equal(s.riders[1], s.sun)
  s = simulateAction(s, board(0)).state
  assert.deepEqual(s.riders, [7, 7, null])
  s = simulateAction(s, decline).state
  assert.deepEqual(s.riders, [null, 8, null])
})

test('lit build inserts either piece on empty sites, paid from inventory before the sun moves', () => {
  const s = fixture(4)
  const builds = legalActions(s).filter((a) => a.type === 'step' && a.effect.type === 'build')
  assert.equal(builds.length, 22)
  assert.throws(
    () => simulateAction(s, step({ type: 'build', site: 6, piece: 'wall' })),
    RangeError,
  )
  for (const piece of ['post', 'wall'] as const) {
    const { state, events } = simulateAction(s, step({ type: 'build', site: 7, piece }))
    assert.equal(events[1]!.state.sites[7], piece)
    assert.equal(events[1]!.state.sun, 0)
    assert.equal(state.inventory[piece], s.inventory[piece] - 1)
    assert.equal(state.sites[7], piece)
    assert.deepEqual(state.store, { light: 1, shade: 2 })
    assert.equal(s.sites[7], null)
  }
  s.inventory.wall = 0
  assert.throws(
    () => simulateAction(s, step({ type: 'build', site: 7, piece: 'wall' })),
    RangeError,
  )
})

test('shaded Clear may move or return an object, and decline still collects', () => {
  const s = fixture(5)
  assert.equal(legalActions(s).filter((a) => a.type === 'step').length, 13)
  const moved = simulateAction(s, step({ type: 'clear', site: 6, to: 9 })).state
  assert.deepEqual(moved.inventory, s.inventory)
  assert.equal(moved.sites[6], null)
  assert.equal(moved.sites[9], 'wall')
  const cleared = simulateAction(s, step({ type: 'clear', site: 6, to: null })).state
  assert.equal(cleared.inventory.wall, C.WALLS)
  assert.ok(cleared.sites.every((x) => x === null))
  const skipped = simulateAction(s, decline).state
  assert.deepEqual(skipped.store, { light: 1, shade: 2 })
  assert.deepEqual(skipped.sites, s.sites)
  assert.throws(() => simulateAction(s, step({ type: 'clear', site: 6, to: 6 })), RangeError)
})

test('lit Clear and shaded Build collect but cannot change objects', () => {
  const clear = fixture(1),
    build = fixture(4)
  build.sun = 10
  build.sites[6] = null
  build.sites[11] = 'wall'
  assert.equal(shadeCounts(build)[4], 1)
  for (const s of [clear, build]) {
    assert.deepEqual(
      legalActions(s).filter((a) => a.type === 'step'),
      [decline],
    )
    assert.deepEqual(simulateAction(s, decline).state.store, { light: 1, shade: 2 })
  }
})

test('Harvest doubles only the just-collected kind in the pre-move light', () => {
  const light = fixture(2),
    dark = fixture(6)
  for (const s of [light, dark]) s.store = { light: 4, shade: 3 }
  const harvest = step({ type: 'harvest' })
  assert.deepEqual(simulateAction(light, harvest).state.store, { light: 6, shade: 5 })
  assert.deepEqual(simulateAction(dark, harvest).state.store, { light: 5, shade: 7 })
})

test('Deliver includes fresh stock, scores every pair and only doubles points in shade', () => {
  const deliver = step({ type: 'deliver' })
  for (const p of [3, 7]) {
    const s = fixture(p)
    s.store = { light: 3, shade: 1 }
    s.score = 10
    const { events, state } = simulateAction(s, deliver)
    assert.deepEqual(events[0]!.state.store, { light: 4, shade: 3 })
    assert.deepEqual(state.store, { light: 1, shade: 0 })
    assert.equal(score(state), p === 7 ? 16 : 13)
    assert.equal(score(simulateAction(s, decline).state), 10)
  }
})

test('growth follows recast shadows, overlap adds two, mixed cap applies and Noon burns last', () => {
  const s = fixture(7)
  s.sun = 1
  s.sites[9] = 'post'
  s.stock[5] = { light: 1, shade: 0 }
  const grown = simulateAction(s, wait).state
  assert.deepEqual(grown.stock[6], { light: 0, shade: 2 })
  assert.deepEqual(grown.stock[5], { light: 1, shade: 1 })
  assert.deepEqual(grown.stock[7], { light: 1, shade: 2 })
  assert.deepEqual(grown.stock[8], { light: 1, shade: 0 })
  s.stock[6] = { light: 2, shade: 0 }
  assert.deepEqual(simulateAction(s, wait).state.stock[6], { light: 2, shade: 1 })
})

test('a cloud turn still rides, moves the sun and burns previous stock', () => {
  const s = fixture(11)
  s.turn = s.clouds[0]!
  const { events, state } = simulateAction(s, wait)
  assert.deepEqual(
    events.map((e) => e.type),
    ['wait', 'ride', 'sun', 'cloud', 'noon'],
  )
  assert.equal(state.riders[0], 0)
  assert.equal(state.sun, 11)
  assert.ok(state.stock.every((g) => g.shade + g.light === 0))
})

test('seeded playthroughs conserve objects and finish exactly after the third lap', () => {
  for (let seed = 0; seed < 32; seed++) {
    let s = initial(seed)
    assert.equal(turns(s), 36)
    assert.equal(new Set(s.clouds).size, 4)
    assert.ok(s.clouds.every((t) => 3 <= t && t <= turns(s)))
    for (let t = 1; t <= 36; t++) {
      const moves = legalActions(s)
      const { state, events } = simulateAction(s, moves[(seed + 5 * t) % moves.length]!)
      assert.ok(state.stock.every((g) => g.light + g.shade <= C.STOCK_CAP))
      assert.deepEqual(state.stock[state.sun], { light: 0, shade: 0 })
      assert.equal(state.sites.filter((o) => o === 'wall').length + state.inventory.wall, C.WALLS)
      assert.equal(state.sites.filter((o) => o === 'post').length + state.inventory.post, C.POSTS)
      assert.equal(isTerminal(state), t === 36)
      assert.equal(events.at(-1)?.type, t === 36 ? 'end' : 'noon')
      s = state
    }
    assert.equal(s.sun, 0)
    assert.deepEqual(legalActions(s), [])
    assert.throws(() => simulateAction(s, wait), RangeError)
  }
})

test('growthAhead matches the growth a waiting turn actually produces', () => {
  for (const seed of [1, 7, 99]) {
    let s = initial(seed)
    for (let t = 0; t < 12; t++) {
      const shown = growthAhead(s)
      const { state, events } = simulateAction(s, { type: 'wait' })
      const grown = events.find((e) => e.type === 'growth')?.state.stock ?? s.stock
      shown.forEach((g, i) => {
        const real =
          i === state.sun
            ? { light: 0, shade: 0 }
            : { light: grown[i]!.light - s.stock[i]!.light, shade: grown[i]!.shade - s.stock[i]!.shade }
        assert.deepEqual(g, real, `seed ${seed} turn ${s.turn} position ${i}`)
      })
      s = state
    }
  }
})

test('Build needs light and Clear needs shade', () => {
  const s = initial(1)
  const shade = shadeCounts(s)
  for (let p = 0; p < 12; p++) {
    const works = actionWorks(s, p)
    if (p % 4 === 0) assert.equal(works, shade[p] === 0)
    else if (p % 4 === 1) assert.equal(works, shade[p]! > 0)
    else assert.equal(works, true)
  }
})
