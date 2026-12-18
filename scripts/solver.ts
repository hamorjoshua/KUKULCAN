import {
  initial,
  legalActions,
  score,
  simulateAction,
  isTerminal,
  shadeCounts,
  turns,
  positionAction,
  nextNoon,
} from '../src/engine/index.ts'
import type { Action, State, Flags, Event } from '../src/engine/index.ts'

export type Solution = { score: number; actions: Action[] }
type Path = { state: State; actions: Action[]; priority: number }

// Rate children *after* a complete turn, including the stock burnt at Noon.
// The only final utility is delivered points. Before then, estimate the
// value of banked pairs, scarcer shade, built objects and reachable goods.
function evaluate(s: State, events: Event[]): number {
  if (isTerminal(s)) return score(s)
  const remaining = turns(s) - s.turn + 1
  if (remaining === 1) {
    let best = score(s)
    for (const action of legalActions(s)) {
      if (action.type === 'step' && action.effect.type === 'deliver') {
        best = Math.max(best, score(simulateAction(s, action).state))
      }
    }
    return best
  }
  const { light, shade } = s.store
  const pairs = Math.min(light, shade)
  const horizon = Math.min(1, remaining / 6)
  let value = score(s) + (0.9 + 0.4 * horizon) * pairs
  value += horizon * (0.78 * (shade - pairs) + 0.11 * Math.min(5, light - pairs))
  const act = events[0]!
  if (act.type === 'wait') value -= 0.5
  const noon = events.find((e) => e.type === 'noon')!
  value -= 0.28 * noon.lost.shade + 0.05 * noon.lost.light
  // In base play, riders are always an even number of positions from
  // the sun. Two turns before Noon is their last chance to take a stock.
  if (act.type === 'step' && nextNoon(s) === act.position) {
    value += 0.28 * act.collected.shade + 0.05 * act.collected.light
  }
  const coverage = shadeCounts(s)
  for (const piece of s.sites) {
    if (piece) value += horizon * (piece === 'wall' ? 1.35 : 0.4)
  }
  for (const g of s.stock) value += horizon * 0.115 * g.shade
  for (const p of new Set(s.riders)) {
    if (p === null) continue
    const kind = positionAction(p)
    const g = s.stock[p]!
    const shaded = coverage[p]! > 0
    value += 0.16 + 0.34 * g.shade + 0.055 * g.light
    if (kind === 'harvest' && shaded) value += 0.3 * g.shade
    if (kind === 'build' && !shaded && s.inventory.wall > 0) value += 0.36 * horizon
    if (kind === 'deliver') {
      if (shaded) value += 0.45 * pairs
    }
  }
  return value
}

// Rider identities are interchangeable up to their wake-up offsets. At a
// fixed depth all paths share the same sun, cloud turns, flags and seed.
function key(s: State): string {
  const riders = s.riders.map((p, i) => (p === null ? -1 : p * 4 + s.offsets[i]!)).sort()
  return [
    s.score,
    s.store.light,
    s.store.shade,
    riders.join(),
    s.sites.join(),
    s.stock.map((g) => (4 * g.light + g.shade).toString(16)).join(''),
  ].join('|')
}

export function solve(seed: number, flags: Partial<Flags> = {}, width = 12): Solution {
  if (!Number.isInteger(width) || width < 1) throw new RangeError('Beam width must be positive')
  let beam: Path[] = [{ state: initial(seed, flags), actions: [], priority: 0 }]
  while (!isTerminal(beam[0]!.state)) {
    const next: Path[] = []
    for (const path of beam) {
      for (const action of legalActions(path.state)) {
        if (action.type === 'board' && action.rider !== path.state.riders.indexOf(null)) continue
        const { state, events } = simulateAction(path.state, action)
        const priority = evaluate(state, events)
        next.push({ state, actions: [...path.actions, action], priority })
      }
    }
    next.sort((a, b) => b.priority - a.priority)
    beam = []
    const seen = new Set<string>()
    for (const path of next) {
      const id = key(path.state)
      if (seen.has(id)) continue
      seen.add(id)
      beam.push(path)
      if (beam.length === width) break
    }
  }
  const best = beam[0]!
  return { score: score(best.state), actions: best.actions }
}

export function calibrate(seed: number, flags: Partial<Flags> = {}): Solution {
  return solve(seed, flags, 1)
}

export function verify(seed: number, flags: Partial<Flags>, proof: Solution): boolean {
  let s = initial(seed, flags)
  for (const action of proof.actions) {
    if (isTerminal(s)) return false
    s = simulateAction(s, action).state
  }
  return isTerminal(s) && score(s) === proof.score
}

// A width increase can change earlier choices, so retain the first working
// line. Failure is inconclusive. Search is constructive, not exhaustive.
export function findWin(seed: number, flags: Partial<Flags>, target: number): Solution | null {
  for (const width of [1, 3, 6, 12, 24, 48, 64, 96]) {
    const proof = solve(seed, flags, width)
    if (proof.score >= target && verify(seed, flags, proof)) return proof
  }
  return null
}
