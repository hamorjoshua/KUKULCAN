import assert from 'node:assert/strict'
import { test } from 'node:test'
import { C, cone, intersectsDisc, radius, rim, shadeCounts, site } from '../src/engine/index.ts'
import type { Piece } from '../src/engine/index.ts'

function near(value: number, expected: number) {
  assert.ok(Math.abs(value - expected) <= C.DISTANCE_EPS, `${value} ≠ ${expected}`)
}

test('clock positions and staggered sites use x right, y up', () => {
  assert.deepEqual(rim(0), { x: 0, y: 1 })
  near(rim(3).x, 1)
  near(rim(6).y, -1)
  near(rim(9).x, -1)
  near(site(0).x, 0.15)
  near(site(0).y, 0.15 * Math.sqrt(3))
  near(site(1).x, 0.3)
  near(site(4).x, -0.3)
  near(site(6).y, 0.65)
  near(site(9).y, -0.65)
})

test('segment, not infinite line, touches tangent, endpoints and degenerate segments', () => {
  const a = { x: 1, y: -2 }
  const b = { x: 4, y: 2 }
  // The line has unit normal (4/5, -3/5), midpoint (2.5, 0).
  const tangentCenter = { x: 3.3, y: -0.6 }
  assert.ok(intersectsDisc(a, b, tangentCenter, 1))
  assert.ok(!intersectsDisc(a, b, tangentCenter, 1 - 2 * C.DISTANCE_EPS))
  assert.ok(!intersectsDisc(a, b, { x: 7, y: 6 }, 4))
  assert.ok(!intersectsDisc(a, b, { x: -2, y: -6 }, 4))
  assert.ok(intersectsDisc(a, b, { x: -2, y: -6 }, 5))
  assert.ok(intersectsDisc(a, a, b, 5))
  assert.ok(!intersectsDisc(a, a, b, 4))
})

test('sun at p0, collinear discs, near and far shadow widths and overlap', () => {
  const sites: (Piece | null)[] = Array(12).fill(null)
  const counts = () => shadeCounts({ sun: 0, sites })
  // Distances from s6 to chords p0-p(6±k) are 0.35 sin(15°k).
  // At k=1 the distance lies between 0.06 and 0.14. At k=2 it is 0.175.
  sites[6] = 'post'
  assert.deepEqual(counts(), [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0])
  sites[6] = 'wall'
  assert.deepEqual(counts(), [0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0])
  // The farther wall lies on the same diameter, at 1.65 from the sun.
  sites[9] = 'wall'
  assert.deepEqual(counts(), [0, 0, 0, 0, 0, 1, 2, 1, 0, 0, 0, 0])
  sites[6] = null
  assert.deepEqual(counts(), [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0])
})

test('every drawn cone has clockwise tangent edges ending on the unit rim', () => {
  for (let sun = 0; sun < C.POSITIONS; sun++) {
    for (let i = 0; i < C.SITES; i++) {
      for (const piece of ['wall', 'post'] as const) {
        const p = rim(sun),
          q = site(i)
        const [a, b] = cone(sun, i, piece)
        const cross = (x: number, y: number) => (x - p.x) * (q.y - p.y) - (y - p.y) * (q.x - p.x)
        for (const end of [a, b]) {
          near(Math.hypot(end.x, end.y), 1)
          const signed = cross(end.x, end.y) / Math.hypot(end.x - p.x, end.y - p.y)
          near(signed, (end === a ? -1 : 1) * radius(piece))
        }
      }
    }
  }
})
