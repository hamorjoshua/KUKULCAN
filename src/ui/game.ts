import { Session } from './session.ts'
import {
  each,
  sprite,
  group,
  scale,
  xy,
  mark,
  radial,
  target,
  svg,
  piece,
  stats,
  stat,
  prompt,
  btn,
  icon,
  picture,
} from './art.ts'
import {
  C,
  shadeCounts,
  radius,
  site,
  cone,
  positionAction,
  turns,
  nextNoon,
  growthAhead,
  actionWorks,
  score,
  legalActions,
  simulateAction,
  preview,
  isTerminal,
  type Action,
  type State,
  type Event,
  type Piece,
} from '../engine/index.ts'
import { targetsFor } from '../engine/boards.ts'
const words = ['Build', 'Clear', 'Harvest', 'Deliver']
const guide = [
  'In light, place a small post or a wide wall on any empty site. In shade, just collect.',
  'In shade, move an object to an empty site or take it back. In light, just collect.',
  'In light, double the light goods you pick up. In shade, double the shade goods instead.',
  'Convert every light and shade pair in the store into 1 point each in light or 2 each in shade.',
]
const instructions = `<h3>Collect light and shade</h3>
<p>Step off at Deliver with matching pairs to score. Each turn, board a rider at the sun, step off to collect a station’s goods and use its action, or wait.</p>
<p>Riders travel clockwise while the sun moves the other way. A faded rider can still collect goods, but its station action is inactive.</p>
<h3>Read the forecast</h3>
<p>Growth happens after the sun moves. The small symbols inside the rim show what each station will grow this turn.</p>
<div class="weights"><span>${piece(1)} Light · 1</span><span>${piece(3)} Shade · 1 or 2</span></div>
<p>Overlapping shadows produce two shade goods. Each station holds at most three goods.</p>
<h3>Clouds and Noon</h3>
<p>The cloud numbers mark turns with no growth. At Noon, the sun burns all goods at its next stop, even on cloudy turns. Look for the red triangle.</p>
<h3>Before the last turn</h3>
<p>Deliver your pairs in time. Goods left in the store score nothing.</p>`
const R = 243
let rider = -1,
  boarding = -1,
  from = -1,
  kind: Piece | undefined
let choices: Extract<Action, { type: 'step' }>[] = []
let stage: State | undefined
const game = new Session({
  name: 'Shadows',
  words,
  guide,
  instructions,
  render,
  key,
  hold,
  pending: () => rider !== -1 || boarding !== -1,
  clear: () => {
    stage = kind = undefined
    rider = boarding = from = -1
    choices = []
  },
  experiments: {
    SHORT_GAME: 'Two passes of the sun (24 turns)',
    WAKE_UP: 'Choose entry up to 3 ahead. Only +3 doubles Harvest.',
  },
  tiers: (s) => targetsFor(s.flags),
})
const base = sprite('board-plaza', 640)
function cones(s: State, sun: number) {
  return s.sites
    .map((v, i) => {
      if (!v) return ''
      const [a, b] = cone(sun, i, v)
      return `<path d="M${xy(radial(sun * 30, R))}L${xy(scale(a, R))}A${R} ${R} 0 0 1 ${xy(scale(b, R))}Z" fill="#40426d" fill-opacity=".53"/>`
    })
    .join('')
}
// What a position grows this turn: a gold pip per light good, a violet pip
// per shade good, drawn just inside the rim.
function growthPips(g: { light: number; shade: number } | undefined, i: number) {
  if (!g || g.light + g.shade === 0) return ''
  const count = g.light + g.shade
  // Run each forecast along the rim so the pips never cover a stock tray.
  const angle = i * 30
  const tangent = angle + (angle > 90 && angle <= 270 ? 180 : 0)
  const inward = radial(angle + 180, 55)
  const along = (x: number) => radial(tangent + 90, x)
  return group(
    inward,
    group(along(-count * 9), sprite('plus', 17)) +
      each(count, (j) =>
        group(
          along((j - (count - 2) / 2) * 19),
          sprite(j < g.light ? 'pip-growth-light' : 'pip-growth-shade', 21),
        ),
      ) +
      '<title>Growth · ' +
      g.light +
      ' light, ' +
      g.shade +
      ' shade</title>',
  )
}
function render(event?: Event, peek?: State) {
  const s = event?.state ?? peek ?? stage ?? game.state
  const shade = shadeCounts(s)
  const active = !event && !peek && !isTerminal(s)
  // Growth this turn uses the shadows after the sun moves, not the ones drawn.
  const ahead = !event && !peek && !isTerminal(s) ? growthAhead(s) : []
  const objects = s.sites
    .map((v, i) => {
      const p = scale(site(i), R)
      const enabled =
        active &&
        choices.some((a) => {
          const e = a.effect
          return (
            (e.type === 'build' && e.piece === kind && e.site === i) ||
            (e.type === 'clear' && (e.site === i || (e.site === from && e.to === i)))
          )
        })
      const r = v ? radius(v) * R : 10
      const selected = from === i
      const body =
        (enabled
          ? sprite(selected ? 'ring-selected' : 'ring-target', Math.max(47, r * 2 + 18))
          : '') + (v ? sprite(v, r * 2 + 6) : enabled ? sprite('plus', 23) : '')
      return target(p, enabled ? 'site-' + i : '', (v ?? 'Site') + ' ' + (i + 1), body, r)
    })
    .join('')
  const ring = each(12, (i) => {
    const g = s.stock[i]!,
      shaded = shade[i]! > 0
    const sun = i === s.sun
    const noon = i === nextNoon(s)
    const selected = stage && game.state.riders[rider] === i
    const occupants = s.riders.flatMap((p, j) => (p === i ? [j] : []))
    const occupied = occupants.length > 0
    const word = words[i % 4]!
    const angle = i * 30
    const body =
      (selected || occupied || sun ? sprite(selected ? 'ring-selected' : 'ring-target', 90) : '') +
      mark(word, 72, 0, -5, shaded ? '-shade' : sun ? '-active' : '') +
      `<rect x="-32" y="15" width="64" height="23" rx="11.5" class="tray"/>` +
      each(C.STOCK_CAP, (j) =>
        j < g.light + g.shade
          ? sprite(j < g.light ? 'sun' : 'moon', 21, (j - 1) * 19, 26.5)
          : `<circle class="slot" cx="${(j - 1) * 19}" cy="26.5" r="5.6"/>`,
      ) +
      (noon ? group(radial(angle + (occupied ? 46 : 0), 54), sprite('noon', 34)) : '') +
      growthPips(ahead[i], i)
    const enabled = active && !stage && boarding === -1
    const position = target(
      radial(i * 30, R),
      enabled && occupied
        ? 'off-' + occupants[0]
        : enabled && sun && s.riders.includes(null)
          ? 'board-' + s.riders.indexOf(null)
          : '',
      occupied ? 'Step off at ' + word + (shaded ? ' in shade' : ' in light') : 'Board at the sun',
      body,
      38,
    )
    return position
  })
  const markers = s.riders
    .map((p, i) => {
      if (p === null) return ''
      const others = s.riders.flatMap((pos, j) => (pos === p ? [j] : []))
      const ang = p * 30 + (others.indexOf(i) - (others.length - 1) / 2) * 9
      const works = actionWorks(s, p)
      return target(
        radial(ang, 294),
        active && !stage && boarding === -1 ? 'off-' + i : '',
        'Step off rider ' + (i + 1) + (works ? '' : ', ' + words[p % 4] + ' does nothing here now'),
        sprite('rider-' + (i + 1) + (rider === i ? '-selected' : works ? '' : '-inactive'), 49) +
          (others.at(-1) === i
            ? `<g transform="rotate(${ang})">${sprite('arrow-rider-cw', 30, 36)}</g>`
            : ''),
        22,
      )
    })
    .join('')
  const below =
    `<span class="row">${icon('cloud', 20)} Clouds</span>` +
    s.clouds
      .map(
        (c) => `<span class="cloud ${c < s.turn ? 'past' : c === s.turn ? 'now' : ''}">${c}</span>`,
      )
      .join('') +
    '<span class="row">' +
    picture('noon', 18) +
    'Noon</span>'
  const orbit = s.sun * 30
  const ridersAtSun = s.riders.filter((p) => p === s.sun).length
  const sunOffset = ridersAtSun ? -5 - 4.5 * ridersAtSun : 0
  const sunlight = `<g id="orbit"><g transform="rotate(${orbit + sunOffset})">${sprite('sun', 56, 0, -292)}${sprite('arrow-sun-ccw', 34, -42, -289)}</g></g>`
  const pairs = Math.min(s.store.light, s.store.shade)
  const details =
    stats(
      stat('Turn', Math.min(s.turn, turns(s)), turns(s)),
      stat('Score', score(s), game.target),
      stat('Riders', s.riders.filter((v) => v === null).length, 3),
    ) +
    `<div class="store"><span class="label">Store</span><span class="resource">${piece(1, 30)} ${s.store.light}</span><span class="resource">${piece(3, 30)} ${s.store.shade}</span><span class="sets">${pairs} ${pairs === 1 ? 'pair' : 'pairs'}</span></div>`
  game.display(
    svg(
      base +
        '<g id="cones">' +
        cones(s, s.sun) +
        '</g>' +
        objects +
        ring +
        sunlight +
        '<g id="markers">' +
        markers +
        '</g>',
    ),
    below,
    details,
    event
      ? prompt(eventTitle(event), 'Tap anywhere to skip playback.', '', 'round')
      : peek
        ? prompt(
            'Next turn',
            game.preview === 'full'
              ? 'Field after growth and Noon.'
              : 'Next shadows before growth.',
            '',
            'eye',
          )
        : controls(s),
  )
}
function controls(s: State) {
  if (boarding !== -1)
    return prompt(
      'Choose entry',
      'Only +3 doubles a Harvest.',
      each(4, (i) => btn('offset-' + i, i ? '+' + i : 'Sun')) + btn('undo', 'Cancel'),
      'rider',
    )
  if (stage) {
    const p = game.state.riders[rider]!
    const word = words[p % 4]!,
      shaded = shadeCounts(s)[p]! > 0
    const a = choices[1]
    let text = '',
      buttons = ''
    if (!a)
      text =
        positionAction(p) === 'clear'
          ? 'Clear needs shade. Collect your goods.'
          : positionAction(p) === 'build'
            ? 'No build available. Collect your goods.'
            : 'This entry cannot double your harvest.'
    else if (a.effect.type === 'build') {
      text = kind ? 'Tap an empty site to build.' : 'Choose a piece, then tap a site.'
      buttons = (['post', 'wall'] as const)
        .map((k) =>
          s.inventory[k]
            ? btn(
                k,
                picture(k, 21) + (k === 'post' ? 'Post' : 'Wall') + ' ×' + s.inventory[k],
                k === kind ? 'primary' : '',
              )
            : '',
        )
        .join('')
    } else if (a.effect.type === 'clear') {
      text = from === -1 ? 'Tap an object in the field.' : 'Tap an empty site or return the object.'
      if (from !== -1) buttons = btn('remove', 'Remove', 'primary')
    } else {
      const event = simulateAction(game.state, a).events[1]!
      if (event.type === 'deliver') {
        text =
          event.pairs + ' pairs at ' + (shaded ? 2 : 1) + ' point' + (shaded ? 's' : '') + ' each.'
        buttons = btn('accept', 'Deliver +' + event.points, 'primary')
      }
      if (event.type === 'harvest') {
        text = 'Double the ' + (shaded ? 'shade' : 'light') + ' goods collected.'
        buttons = btn('accept', 'Harvest +' + (event.bonus.shade + event.bonus.light), 'primary')
      }
    }
    return prompt(
      word + (shaded ? ' · Shade' : ' · Light'),
      text,
      buttons + btn('decline', a ? 'Decline' : 'Collect', a ? '' : 'primary'),
      word,
    )
  }
  const hand = s.riders
    .map((p, i) =>
      p === null
        ? `<button data-key="board-${i}" aria-label="Board rider ${i + 1}" class="rider">${picture('rider-' + (i + 1), 46)}</button>`
        : '',
    )
    .join('')
  const title = s.clouds.includes(s.turn)
    ? 'Clouds · no growth'
    : !s.riders.includes(null)
      ? 'Step off or wait'
      : s.riders.every((v) => v === null)
        ? 'Board a rider'
        : 'Choose a rider'
  const message = !s.riders.includes(null)
    ? 'Tap a rider on the rim to collect goods.'
    : s.riders.every((v) => v === null)
      ? 'Tap a rider to board at the sun and travel clockwise.'
      : 'Tap below to board or tap a rider on the rim to step off.'
  return prompt(
    title,
    message,
    hand + btn('wait', icon('clock', 18) + 'Wait', 'wait'),
    s.clouds.includes(s.turn) ? 'cloud' : 'round',
  )
}
function eventTitle(e: Event) {
  switch (e.type) {
    case 'ride':
      return 'Riders advance'
    case 'sun':
      return 'Shadows move'
    case 'noon':
      return 'Noon · ' + (e.lost.light + e.lost.shade) + ' burned'
    case 'deliver':
      return 'Delivered · +' + e.points + ' points'
    case 'harvest':
      return 'Harvest · +' + (e.bonus.light + e.bonus.shade)
    case 'growth':
      return 'Growing goods'
    case 'cloud':
      return 'Clouds · no growth'
    default:
      return e.type[0]!.toUpperCase() + e.type.slice(1)
  }
}
async function act(action: Action) {
  const { events, state } = simulateAction(game.state, action)
  await game.play(stage ? events.slice(1) : events, (e) => {
    const ms =
      (
        {
          board: 150,
          build: 220,
          clear: 220,
          harvest: 260,
          deliver: 360,
          ride: 230,
          sun: 240,
          growth: 155,
          cloud: 260,
          noon: 180,
        } as Record<string, number>
      )[e.type] ?? 0
    if (ms) render(e)
    const duration = ms * (game.prefs.speed + 1)
    if (e.type === 'ride')
      document
        .querySelector('#markers')
        ?.animate([{ transform: 'rotate(-30deg)' }, { transform: 'rotate(0deg)' }], {
          duration,
          easing: 'ease-out',
        })
    if (e.type === 'sun') {
      document
        .querySelector('#orbit')
        ?.animate([{ transform: 'rotate(30deg)' }, { transform: 'rotate(0deg)' }], { duration })
      const layer = document.querySelector('#cones')!
      const start = performance.now()
      function sweep(t: number) {
        if (!layer.isConnected) return
        const phase = Math.min(1, (t - start) / duration)
        layer.innerHTML = cones(e.state, e.state.sun + 1 - phase)
        if (phase < 1) requestAnimationFrame(sweep)
      }
      requestAnimationFrame(sweep)
    }
    return ms
  })
  game.commit(state)
}
function hold(_k: string, show: boolean) {
  const s = game.state
  const peek = show ? preview({ ...s, flags: { ...s.flags, PREVIEW: game.preview } }) : null
  render(undefined, peek ?? undefined)
}
function key(k: string) {
  const i = Number(k.split('-')[1])
  if (stage) {
    if (k === 'decline') return act(choices[0]!)
    if (k === 'accept') return act(choices[1]!)
    if (k === 'post' || k === 'wall') kind = k
    if (k.startsWith('site-') && stage.sites[i]) from = i
    const action = choices.find(
      ({ effect: e }) =>
        (e.type === 'build' && e.piece === kind && e.site === i) ||
        (e.type === 'clear' && e.site === from && e.to === (k === 'remove' ? null : i)),
    )
    if (action) return act(action)
  } else if (k === 'wait') return act({ type: 'wait' })
  else if (k.startsWith('board-')) {
    if (!game.state.flags.WAKE_UP) return act({ type: 'board', rider: i })
    boarding = i
  } else if (k.startsWith('offset-')) return act({ type: 'board', rider: boarding, offset: i })
  else if (k.startsWith('off-')) {
    rider = i
    choices = legalActions(game.state).filter(
      (a): a is Extract<Action, { type: 'step' }> => a.type === 'step' && a.rider === i,
    )
    stage = simulateAction(game.state, choices[0]!).events[0]!.state
  }
  render()
}
game.init()
