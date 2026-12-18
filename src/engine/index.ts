import { random } from './random.ts'

export const C = {
  POSITIONS: 12,
  RIDERS: 3,
  SITES: 12,
  R_IN: 0.3,
  R_OUT: 0.65,
  POST_R: 0.06,
  WALL_R: 0.14,
  POSTS: 4,
  WALLS: 3,
  START_WALLS: 1,
  STOCK_CAP: 3,
  CLOUDS: 4,
  FIRST_CLOUD: 3,
  TURNS: 36,
  SHORT_TURNS: 24,
  LATEST_ENTRY: 3,
  SET_VALUE: 1,
  SHADE_BONUS: 1,
  DISTANCE_EPS: 1e-12,
  FLAGS: {
    ACCRUAL: false,
    WAKE_UP: false,
    REAL_TIME: false,
    SHORT_GAME: false,
    PREVIEW: 'off',
  },
} as const

export type Flags = {
  ACCRUAL: false
  WAKE_UP: boolean
  REAL_TIME: false
  SHORT_GAME: boolean
  PREVIEW: 'off' | 'partial' | 'full'
}
export type Point = { x: number; y: number }
export type Piece = 'post' | 'wall'
export type Goods = { light: number; shade: number }

export type State = {
  seed: number
  rng: number
  flags: Flags
  turn: number
  sun: number
  riders: (number | null)[]
  offsets: number[]
  sites: (Piece | null)[]
  inventory: Record<Piece, number>
  stock: Goods[]
  store: Goods
  score: number
  clouds: number[]
}

export type Effect =
  | { type: 'decline' }
  | { type: 'harvest' }
  | { type: 'deliver' }
  | { type: 'build'; piece: Piece; site: number }
  | { type: 'clear'; site: number; to: number | null }

export type Action =
  | { type: 'wait' }
  | { type: 'board'; rider: number; offset?: number }
  | { type: 'step'; rider: number; effect: Effect }

// All event states represent the board *after* that phase. No event is
// rewritten by subsequent phases, even when a stepped-off site regrows.
export type Event = { state: State } & (
  | { type: 'wait' }
  | { type: 'board'; rider: number; position: number }
  | { type: 'step'; rider: number; position: number; collected: Goods }
  | { type: 'build'; site: number; piece: Piece }
  | { type: 'clear'; site: number; to: number | null }
  | { type: 'harvest'; bonus: Goods }
  | { type: 'deliver'; pairs: number; points: number }
  | { type: 'decline' }
  | { type: 'ride' }
  | { type: 'sun' }
  | { type: 'growth' }
  | { type: 'cloud' }
  | { type: 'noon'; lost: Goods }
  | { type: 'end' }
)

// Coordinates are mathematical (positive y up), measured clockwise from top.
function polar(r: number, theta: number): Point {
  return { x: r * Math.sin(theta), y: r * Math.cos(theta) }
}

export function rim(p: number): Point {
  return polar(1, (2 * Math.PI * p) / C.POSITIONS)
}

export function site(i: number): Point {
  const inner = i < C.SITES / 2
  const index = inner ? 2 * i + 1 : 2 * i - C.SITES
  return polar(inner ? C.R_IN : C.R_OUT, (2 * Math.PI * index) / C.SITES)
}

export function radius(piece: Piece): number {
  return piece === 'post' ? C.POST_R : C.WALL_R
}

export function intersectsDisc(a: Point, b: Point, center: Point, r: number): boolean {
  const dx = b.x - a.x,
    dy = b.y - a.y
  const length2 = dx * dx + dy * dy
  const dot = (center.x - a.x) * dx + (center.y - a.y) * dy
  const t = length2 === 0 ? 0 : Math.min(1, Math.max(0, dot / length2))
  return Math.hypot(a.x + t * dx - center.x, a.y + t * dy - center.y) <= r + C.DISTANCE_EPS
}

// Intersect each tangent ray S + tU with the unit rim. The first root is
// zero (S is on the rim), so the far end of the cone is at t = -2 S·U.
export function cone(sun: number, i: number, piece: Piece): [Point, Point] {
  const s = rim(sun),
    c = site(i)
  const dx = c.x - s.x,
    dy = c.y - s.y
  const heading = Math.atan2(dx, dy)
  const alpha = Math.asin(radius(piece) / Math.hypot(dx, dy))
  function far(theta: number): Point {
    const u = polar(1, theta)
    const t = -2 * (s.x * u.x + s.y * u.y)
    return { x: s.x + t * u.x, y: s.y + t * u.y }
  }
  return [far(heading - alpha), far(heading + alpha)]
}

// The sun visits only twelve fixed points. Compute their exact disc tests
// once so search can reuse the same geometry as the game.
function shadowMap(piece: Piece) {
  const positions = Array.from({ length: C.POSITIONS }, (_, p) => p)
  return positions.map((sun) =>
    Array.from({ length: C.SITES }, (_, i) =>
      positions.filter(
        (p) => p !== sun && intersectsDisc(rim(sun), rim(p), site(i), radius(piece)),
      ),
    ),
  )
}
const shadows = { post: shadowMap('post'), wall: shadowMap('wall') }

export function shadeCounts(s: Pick<State, 'sun' | 'sites'>): number[] {
  const counts = new Array<number>(C.POSITIONS).fill(0)
  s.sites.forEach((piece, i) => {
    if (piece) for (const p of shadows[piece][s.sun]![i]!) counts[p]!++
  })
  return counts
}

export function positionAction(p: number) {
  return (['build', 'clear', 'harvest', 'deliver'] as const)[p % 4]!
}

// Build works only in light and Clear only in shade. Harvest and Deliver
// always act, with a lit and a shaded form.
export function actionWorks(s: Pick<State, 'sun' | 'sites'>, p: number): boolean {
  const shaded = shadeCounts(s)[p]! > 0
  const action = positionAction(p)
  return action === 'build' ? !shaded : action === 'clear' ? shaded : true
}

export function turns(s: Pick<State, 'flags'>): number {
  return s.flags.SHORT_GAME ? C.SHORT_TURNS : C.TURNS
}

export function nextNoon(s: Pick<State, 'sun'>): number {
  return (s.sun + C.POSITIONS - 1) % C.POSITIONS
}

function empty(): Goods {
  return { light: 0, shade: 0 }
}

export function initial(seed: number, flags: Partial<Flags> = {}): State {
  const s: State = {
    seed: seed >>> 0,
    rng: seed >>> 0,
    flags: { ...C.FLAGS, ...flags },
    turn: 1,
    sun: 0,
    score: 0,
    store: empty(),
    clouds: [],
    riders: Array(C.RIDERS).fill(null),
    offsets: Array(C.RIDERS).fill(0),
    sites: Array(C.SITES).fill(null),
    inventory: { post: C.POSTS, wall: C.WALLS - C.START_WALLS },
    stock: Array.from({ length: C.POSITIONS }, empty),
  }
  for (let placed = 0; placed < C.START_WALLS;) {
    const i = Math.floor(random(s) * C.SITES)
    if (!s.sites[i]) {
      s.sites[i] = 'wall'
      placed++
    }
  }
  while (s.clouds.length < C.CLOUDS) {
    const t = C.FIRST_CLOUD + Math.floor(random(s) * (turns(s) - C.FIRST_CLOUD + 1))
    if (!s.clouds.includes(t)) s.clouds.push(t)
  }
  s.clouds.sort((a, b) => a - b)
  return s
}

export function isTerminal(s: State): boolean {
  return s.turn > turns(s)
}

export function score(s: State): number {
  return s.score
}

function effects(s: State, p: number, rider: number): Effect[] {
  const result: Effect[] = [{ type: 'decline' }]
  const shaded = shadeCounts(s)[p]! > 0
  switch (positionAction(p)) {
    case 'build':
      if (!shaded)
        s.sites.forEach((at, site) => {
          if (at !== null) return
          for (const piece of ['post', 'wall'] as const) {
            if (s.inventory[piece] > 0) result.push({ type: 'build', site, piece })
          }
        })
      break
    case 'clear':
      if (shaded)
        s.sites.forEach((at, site) => {
          if (at === null) return
          result.push({ type: 'clear', site, to: null })
          s.sites.forEach((piece, to) => {
            if (piece === null) result.push({ type: 'clear', site, to })
          })
        })
      break
    case 'harvest':
      if (!s.flags.WAKE_UP || s.offsets[rider] === C.LATEST_ENTRY) result.push({ type: 'harvest' })
      break
    case 'deliver':
      result.push({ type: 'deliver' })
      break
  }
  return result
}

export function legalActions(s: State): Action[] {
  if (isTerminal(s)) return []
  const result: Action[] = [{ type: 'wait' }]
  s.riders.forEach((p, rider) => {
    if (p === null) {
      result.push({ type: 'board', rider })
      if (s.flags.WAKE_UP) {
        for (let offset = 1; offset <= C.LATEST_ENTRY; offset++) {
          result.push({ type: 'board', rider, offset })
        }
      }
    } else for (const effect of effects(s, p, rider)) result.push({ type: 'step', rider, effect })
  })
  return result
}

function sameEffect(a: Effect, b: Effect): boolean {
  if (a.type === 'build') return b.type === 'build' && a.site === b.site && a.piece === b.piece
  if (a.type === 'clear') return b.type === 'clear' && a.site === b.site && a.to === b.to
  return a.type === b.type
}

function withItem<T>(items: T[], index: number, value: T): T[] {
  const updated = items.slice()
  updated[index] = value
  return updated
}

function add(a: Goods, b: Goods): Goods {
  return { light: a.light + b.light, shade: a.shade + b.shade }
}

function step(s: State, rider: number, effect: Effect, events: Event[]): State {
  const p = s.riders[rider]
  if (p == null || !effects(s, p, rider).some((e) => sameEffect(e, effect))) {
    throw new RangeError('Illegal step off')
  }
  const shaded = shadeCounts(s)[p]! > 0
  const collected = s.stock[p]!
  const after: State = {
    ...s,
    store: add(s.store, collected),
    riders: withItem(s.riders, rider, null),
    offsets: withItem(s.offsets, rider, 0),
    stock: withItem(s.stock, p, empty()),
  }
  events.push({ type: 'step', rider, position: p, collected, state: after })
  switch (effect.type) {
    case 'decline':
      events.push({ type: 'decline', state: after })
      return after
    case 'build': {
      const { piece, site } = effect
      const inventory = { ...s.inventory }
      inventory[piece]--
      const state = { ...after, sites: withItem(s.sites, site, piece), inventory }
      events.push({ type: 'build', site, piece, state })
      return state
    }
    case 'clear': {
      const { site, to } = effect
      const piece = s.sites[site]!
      const sites = withItem(s.sites, site, null)
      const inventory = { ...s.inventory }
      if (to === null) inventory[piece]++
      else sites[to] = piece
      const state = { ...after, sites, inventory }
      events.push({ type: 'clear', site, to, state })
      return state
    }
    case 'harvest': {
      const bonus = shaded
        ? { light: 0, shade: collected.shade }
        : { light: collected.light, shade: 0 }
      const state = { ...after, store: add(after.store, bonus) }
      events.push({ type: 'harvest', bonus, state })
      return state
    }
    case 'deliver': {
      const pairs = Math.min(after.store.light, after.store.shade)
      const points = pairs * (C.SET_VALUE + (shaded ? C.SHADE_BONUS : 0))
      const store = { light: after.store.light - pairs, shade: after.store.shade - pairs }
      const state = { ...after, score: s.score + points, store }
      events.push({ type: 'deliver', points, pairs, state })
      return state
    }
  }
}

function act(s: State, action: Action, events: Event[]): State {
  switch (action.type) {
    case 'wait':
      events.push({ type: 'wait', state: s })
      return s
    case 'board': {
      const { rider, offset = 0 } = action
      const limit = s.flags.WAKE_UP ? C.LATEST_ENTRY : 0
      if (s.riders[rider] !== null || !Number.isInteger(offset) || offset < 0 || offset > limit) {
        throw new RangeError('Illegal boarding')
      }
      const position = (s.sun + offset) % C.POSITIONS
      const state = {
        ...s,
        riders: withItem(s.riders, rider, position),
        offsets: withItem(s.offsets, rider, offset),
      }
      events.push({ type: 'board', rider, position, state })
      return state
    }
    case 'step':
      return step(s, action.rider, action.effect, events)
  }
}

function grow(s: State): Goods[] {
  const shade = shadeCounts(s)
  return s.stock.map((g, i) => {
    const count = shade[i]!
    const space = C.STOCK_CAP - g.light - g.shade
    if (!space) return g
    if (count === 0) return { light: g.light + 1, shade: g.shade }
    return { light: g.light, shade: g.shade + Math.min(count, space, 2) }
  })
}

// The goods each position will gain this turn if no object is built or
// cleared: growth uses the shadows after the sun has moved, the position the
// sun moves onto loses everything at Noon, and a cloud turn grows nothing.
export function growthAhead(s: State): Goods[] {
  const moved = { ...s, sun: nextNoon(s) }
  if (s.clouds.includes(s.turn)) return s.stock.map(empty)
  return grow(moved).map((g, i) =>
    i === moved.sun
      ? empty()
      : { light: g.light - s.stock[i]!.light, shade: g.shade - s.stock[i]!.shade },
  )
}

export function simulateAction(input: State, action: Action): { state: State; events: Event[] } {
  if (isTerminal(input)) throw new RangeError('Game over')
  const events: Event[] = []
  let s = act(input, action, events)

  s = { ...s, riders: s.riders.map((p) => (p === null ? null : (p + 1) % C.POSITIONS)) }
  events.push({ type: 'ride', state: s })
  s = { ...s, sun: nextNoon(s) }
  events.push({ type: 'sun', state: s })
  if (s.clouds.includes(s.turn)) {
    events.push({ type: 'cloud', state: s })
  } else {
    s = { ...s, stock: grow(s) }
    events.push({ type: 'growth', state: s })
  }

  const lost = s.stock[s.sun]!
  s = { ...s, stock: withItem(s.stock, s.sun, empty()), turn: s.turn + 1 }
  events.push({ type: 'noon', lost, state: s })
  if (isTerminal(s)) events.push({ type: 'end', state: s })
  return { state: s, events }
}

// During partial preview, keep current stock and show only the future light.
// Full preview exposes the after-Noon board, as a move would leave it.
export function preview(s: State, action: Action = { type: 'wait' }): State | null {
  if (s.flags.PREVIEW === 'off' || isTerminal(s)) return null
  const { state } = simulateAction(s, action)
  if (s.flags.PREVIEW === 'full') return state
  return { ...s, sun: state.sun, sites: state.sites, inventory: state.inventory }
}
