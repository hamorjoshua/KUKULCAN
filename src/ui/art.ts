// Interface symbols share a line weight. The illustrated pieces stay on the board and in the key.
const paths: Record<string, string> = {
  undo: 'M9 4 3 10l6 6M3 10h11a6 6 0 0 1 0 12h-1',
  restart: 'M3 4v6h6M3.5 10a8.7 8.7 0 1 1 1.2 7',
  help: 'M12 6C9.5 4 6 3 2 4.2v15C6 18 9.5 19 12 21c2.5-2 6-3 10-1.8v-15C18 3 14.5 4 12 6v15',
  settings:
    'M3 7h4m6 0h8M3 17h9m6 0h3M7 7a3 3 0 1 0 6 0 3 3 0 0 0-6 0m5 10a3 3 0 1 0 6 0 3 3 0 0 0-6 0',
  close: 'M6 6l12 12M18 6 6 18',
  cloud: 'M7 18a5 5 0 1 1 .15-10 6.3 6.3 0 0 1 12 2A4.1 4.1 0 0 1 18 18Z',
  clock: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0m9-5v5l3 2',
}
function symbol(name: string, size = 22) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" class="symbol" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
}
export const brand = `<svg class="brand" viewBox="0 0 48 48" width="48" height="48" fill="none" aria-hidden="true"><g stroke="currentColor" stroke-width="3.6" stroke-linecap="round"><path transform="rotate(0 24 24)" d="M24 8V2"/><path transform="rotate(30 24 24)" d="M24 8V5"/><path transform="rotate(60 24 24)" d="M24 8V2"/><path transform="rotate(90 24 24)" d="M24 8V5"/><path transform="rotate(120 24 24)" d="M24 8V2"/><path transform="rotate(150 24 24)" d="M24 8V5"/><path transform="rotate(180 24 24)" d="M24 8V2"/><path transform="rotate(210 24 24)" d="M24 8V5"/><path transform="rotate(240 24 24)" d="M24 8V2"/><path transform="rotate(270 24 24)" d="M24 8V5"/><path transform="rotate(300 24 24)" d="M24 8V2"/><path transform="rotate(330 24 24)" d="M24 8V5"/><circle cx="24" cy="24" r="10.8"/></g><path d="M18 24h12a6 6 0 1 1-12 0Z" fill="var(--ink)"/></svg>`

const glyphs: Record<string, string> = {
  Build: 'icons-actions-build',
  Clear: 'icons-actions-clear',
  Harvest: 'icons-actions-harvest',
  Deliver: 'icons-actions-deliver',
}
const pieces = ['sun', 'shell', 'moon']
export function art(id: string) {
  return './art/' + id + '.webp'
}
export function picture(id: string, width: number, cls = '', alt = '') {
  return `<img class="illustration ${cls}" src="${art(id)}" alt="${alt}" width="${width}" height="${width}" draggable="false" />`
}
export function icon(key: string, size = 24) {
  return paths[key] ? symbol(key, size) : picture(glyphs[key]!, size, 'stamp')
}
export function piece(kind: number, size = 31) {
  return picture(pieces[kind - 1]!, size, 'piece', ['Light', 'Shell', 'Shade'][kind - 1])
}
export function sprite(id: string, size: number, x = 0, y = 0, height = size, extra = '') {
  return `<image href="${art(id)}" x="${x - size / 2}" y="${y - height / 2}" width="${size}" height="${height}" ${extra}/>`
}
export function mark(name: string, size: number, x = 0, y = 0, variant = '') {
  return sprite(glyphs[name]! + variant, size, x, y)
}
export type Point = { x: number; y: number }
export const radial = (angle: number, r: number) => ({
  x: r * Math.sin((angle * Math.PI) / 180),
  y: -r * Math.cos((angle * Math.PI) / 180),
})
export const scale = (p: Point, r: number) => ({ x: p.x * r, y: -p.y * r })
export const xy = (p: Point) => p.x + ',' + p.y
export const group = (p: Point, body: string, extra = '') =>
  `<g transform="translate(${xy(p)})" ${extra}>${body}</g>`
export const each = (n: number, fn: (i: number) => string) =>
  Array.from({ length: n }, (_, i) => fn(i)).join('')
export const svg = (body: string) =>
  `<svg id="field" viewBox="-320 -320 640 640" aria-label="Game board">${body}</svg>`
export function target(p: Point, key: string, label: string, body: string, r = 24) {
  // Recompute on resize so the transparent target stays at least 44 CSS pixels across.
  const hit = Math.max(
    r,
    (22.5 * 640) / (document.getElementById('board')!.getBoundingClientRect().width || 320),
  )
  return group(
    p,
    body + (key ? `<circle r="${hit}" fill="transparent" class="hit"/>` : ''),
    key ? `data-key="${key}" aria-label="${label}" role="button" tabindex="0" class="target"` : '',
  )
}
export const actionKey = (words: string[]) =>
  `<div class="legend">${words.map((word, i) => `<button data-key="info-${i}" aria-label="About ${word}">${icon(word, 40)}${word}</button>`).join('')}</div>`
export const btn = (key: string, title: string, cls = '') =>
  `<button class="${cls}" data-key="${key}">${title}</button>`
export const stat = (label: string, value: number | string, total?: string | number, detail = '') =>
  `<div><span class="label">${label}</span><strong>${value}</strong>${total != null ? `<small> / ${total}</small>` : ''}${detail}</div>`
export const stats = (...items: string[]) => '<div class="stats">' + items.join('') + '</div>'
export function prompt(title: string, message: string, buttons = '', glyph = 'hand') {
  // Only show an action medallion when the player is resolving that action.
  const action = glyphs[glyph]?.startsWith('icons-')
  return `<div class="prompt"><div class="message"><h3>${action ? icon(glyph, 32) : ''}${title}</h3><p>${message}</p></div>${buttons ? `<div class="choices">${buttons}</div>` : ''}</div>`
}
