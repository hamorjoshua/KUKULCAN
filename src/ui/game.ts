import { Session } from './session.ts'
import {
  ink,
  white,
  danger,
  gold,
  mint,
  violet,
  disc,
  each,
  group,
  mark,
  scale,
  xy,
  ticks,
  line,
  radial,
  target,
  svg,
  icon,
  btn,
  stats,
  stat,
  prompt,
  piece,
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
const instructions = `<p><b>Collect light and shade, then step off at Deliver to score.</b> Each turn you can board a rider at the sun, step one off to collect its stock and take its action, or wait.</p>
<p>Riders move clockwise. The sun moves the opposite way. Growth happens after the sun moves, so the small pips inside the rim show what each position will actually grow this turn. Lit positions grow one ${piece(1)} light good and shaded ones grow one ${piece(3, 14)} shade good, or two in overlapping shadows. Each holds three goods at most.</p>
<p>Clouds stop growth. At Noon, the sun burns all goods where it arrives, even on cloudy turns. The red triangle marks its next stop. Goods left in the store score nothing.</p>`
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
const base =
  disc(279, '#ffda82', ink, 3) +
  disc(269, 'none', ink, 1.5) +
  disc(207, '#fff3ce', ink, 2.5) +
  disc(197, 'none', '#cfb87d', 1.3) +
  [C.R_IN, C.R_OUT]
    .map((r) => disc(R * r, 'none', '#baaa7e', 1.6, 0, 0, 'stroke-dasharray="5 6"'))
    .join('') +
  each(6, (i) => line(radial(i * 30, 197), radial(i * 30 + 180, 197), '#eadab2', 1.1)) +
  ticks(120, 264, 7, 13) +
  each(12, (i) => group(radial(30 * i + 15, 237), disc(4.5, white, ink, 1.5)))
function cones(s: State, sun: number) {
  return s.sites
    .map((v, i) => {
      if (!v) return ''
      const [a, b] = cone(sun, i, v)
      return `<path d="M${xy(radial(sun * 30, R))}L${xy(scale(a, R))}A${R} ${R} 0 0 1 ${xy(scale(b, R))}Z" fill="#504783" fill-opacity=".40" stroke="#51486b" stroke-width="1.2"/>`
    })
    .join('')
}
// What a position grows this turn: a gold pip per light good, a violet pip
// per shade good, drawn just inside the rim.
function growthPips(g: { light: number; shade: number } | undefined, i: number) {
  if (!g || g.light + g.shade === 0) return ''
  const kinds = [...Array<string>(g.light).fill(gold), ...Array<string>(g.shade).fill(violet)]
  return (
    `<g transform="rotate(${i * 30}) translate(0 56)">` +
    kinds.map((c, j) => disc(6, c, ink, 1.4, (j - (kinds.length - 1) / 2) * 13, 0)).join('') +
    `<path d="M${-(kinds.length * 6.5) - 11} -4v8m-4-4h8" stroke="${ink}" stroke-width="1.8"/>` +
    '<title>Grows this turn</title></g>'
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
        (enabled ? disc(r + 9, selected ? mint : gold, ink, 2) : '') +
        (v
          ? disc(r, mint, ink, 2.5) + disc(r * 0.5, 'none', ink, 1.8) + disc(4, ink)
          : enabled
            ? mark('plus', 22)
            : disc(r, '#deca94', ink, 1.6) + disc(5, ink))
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
    const body =
      (sun ? disc(46, gold, ink, 2.5) + ticks(24, 53, 5, 5, 1) : '') +
      (selected || occupied ? disc(44, mint, ink, 2.5) : '') +
      disc(38, shaded ? '#42375f' : sun ? gold : white, ink, 2.5) +
      `<g color="${shaded ? white : ink}">${mark(word, 28, 0, -9)}</g>` +
      each(3, (j) =>
        disc(
          6.7,
          j < g.light ? gold : j < g.shade + g.light ? violet : shaded ? '#766999' : '#efe6cd',
          shaded ? white : ink,
          1.5,
          (j - 1) * 17,
          16,
        ),
      ) +
      (noon
        ? `<path transform="rotate(${i * 30})" d="M-12 -69H12L0 -51Z" stroke="${ink}" stroke-width="2.2" fill="${danger}"/>`
        : '') +
      (sun
        ? `<g transform="rotate(${i * 30}) translate(-44 -60) rotate(180)" color="${ink}">${mark('right', 26)}</g>`
        : '') +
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
        disc(22, works ? mint : '#d3dcd7', ink, 2.5, 0, 0, works ? '' : 'stroke-dasharray="4 3"') +
          `<g opacity="${works ? 1 : 0.45}">${mark('rider', 28)}</g>` +
          `<g transform="rotate(${ang}) translate(34 0)" color="${ink}">${mark('right', 22)}</g>`,
        22,
      )
    })
    .join('')
  const below =
    `<span class="row">${icon('cloud')} Clouds</span>` +
    s.clouds
      .map(
        (c) => `<span class="cloud ${c < s.turn ? 'past' : c === s.turn ? 'now' : ''}">${c}</span>`,
      )
      .join('') +
    '<span class="divider"></span><span class="row"><svg width="16" height="14" viewBox="0 0 16 14"><path d="M1 1h14L8 13Z" fill="' +
    danger +
    '" stroke="' +
    ink +
    '" stroke-width="1.6"/></svg>Noon</span>'
  const pairs = Math.min(s.store.light, s.store.shade)
  const details =
    stats(
      stat('Turn', Math.min(s.turn, turns(s)), turns(s), 'round'),
      stat('Score', score(s), game.target, 'Draw'),
      stat('Riders', s.riders.filter((v) => v === null).length, 3, 'rider'),
    ) +
    `<div class="store"><span class="label">Store</span><span class="resource">${piece(1, 18)} ${s.store.light}</span><span class="resource">${piece(3, 18)} ${s.store.shade}</span><span class="sets">${pairs} ${pairs === 1 ? 'pair' : 'pairs'}</span></div>`
  game.display(
    svg(
      base +
        '<g id="cones">' +
        cones(s, s.sun) +
        '</g>' +
        objects +
        ring +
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
                (k === 'post' ? 'Post' : 'Wall') + ' × ' + s.inventory[k],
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
        ? `<button data-key="board-${i}" aria-label="Board rider ${i + 1}" class="rider">${icon('rider', 24)}</button>`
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
      ? 'Tap a rider below to board at the sun and travel clockwise.'
      : 'Tap a rider below to board or one on the rim to step off.'
  return prompt(
    title,
    message,
    hand + btn('wait', icon('clock', 18) + 'Wait', 'wait'),
    s.clouds.includes(s.turn) ? 'cloud' : 'rider',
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
