/** One flat rectangle: x, y, width, height, color, in his own small pixels. */
export type Part = readonly [number, number, number, number, string]

/**
 * How many of those pixels make a column and a row, which sets how big everyone is drawn. These two come out square,
 * and at 150% scaling exactly two screen pixels each, so every edge is sharp.
 */
export const PER_COLUMN = 16 / 3
export const PER_ROW = 12
/** Clawd's own space, and what each helper beside him adds. */
export const WIDTH = 96
export const HELPER_WIDTH = 38
/** The most who stand beside him. Every agent still has its bar on his screen. */
export const MOST_HELPERS = 5
export const HEIGHT = 48
export const COMPUTERS = 5

// An astronaut. CLAY is the suit and HAND the gloves, under the names the rest of the drawing knows.
export const CLAY = '#b9c7e6'
export const HAND = '#5b6275'
export const SHELL = '#e4ebfa'
export const SHADE = '#8d9abb'
export const EDGE = '#141a33'
export const VISOR = '#1c1b4d'
export const SHEEN = '#4a47a0'
export const GLOW = '#7ef0ff'
export const COAT = '#b9c7e6'
export const TRIM = '#a78bfa'
export const STEEL = '#c9d1d9'
export const WRAP = '#33405c'
export const INK = '#1f1e1d'
export const PAPER = '#f4f1ea'
export const LINE = '#9aa8a0'
export const GREEN = '#2f8560'
export const MINT = '#8fd0b1'
export const GOLD = '#f2bd4b'
export const RED = '#c8323c'
export const BLUE = '#6aabf1'
export const PALE = '#c9d6ce'
export const GRAY = '#7f958a'

/** Room to the left of the art, for the sparks when he hops. */
export const LEFT = 12

/** All that shows of what is being drawn, for a page under the edges of its screen. */
type Window = { left: number; top: number; right: number; bottom: number }
/**
 * The drawing under way. `origin` is where the art's own left edge is: Clawd's, or a helper's. `drop` is how far down
 * it has slipped behind the message box, which hides what is below its edge. `isBlinking` shuts eyes that are open.
 * `window` is all that shows of it for now, if not everything. `into` is how much he is still in the middle of
 * passing the time: 1 while he is, falling to 0 as he puts it away. `lean` is how far he leans toward his screen, off his
 * feet, and `shrug` how far his arms are up.
 */
export const paint: { parts: Part[]; origin: number; drop: number; isBlinking: boolean; window?: Window | undefined; into: number; lean: number; shrug: number; isUnarmed?: boolean } = {
  parts: [],
  origin: LEFT,
  drop: 0,
  isBlinking: false,
  into: 1,
  lean: 0,
  shrug: 0,
}
/**
 * Set by `clicks.ts` before a frame in which someone answers a click: each draws a face its own way, his or a helper's, and
 * answers whether it did.
 */
export const clicked: { him?: (left: number, y: number, gap: number) => boolean; mini?: (id: number) => boolean } = {}
/** On the move, art may stop halfway between two of his pixels: still a whole one on a sharp screen. */
const half = (n: number): number => Math.round(n * 2) / 2

/** Draws a rectangle where the art now is, leaving off whatever the message box hides. */
const lay = (x: number, y: number, width: number, h: number, color: string): void => {
  const left = x + half(paint.origin)
  const from = y + half(paint.drop)
  const top = Math.max(0, from)
  const height = Math.min(HEIGHT, from + h) - top

  if (width > 0 && height > 0) paint.parts.push([left, top, width, height, color])
}
export const put = (x: number, y: number, w: number, h: number, color: string): void => {
  const { window } = paint
  if (window === undefined) return lay(x, y, w, h, color)
  const left = Math.max(x, window.left)
  const top = Math.max(y, window.top)
  lay(left, top, Math.min(x + w, window.right) - left, Math.min(y + h, window.bottom) - top, color)
}
/** Draws only what falls inside a window, such as a page scrolling under the edges of its screen. */
export const within = (left: number, top: number, right: number, bottom: number, draw: () => void): void => {
  const { window: outer } = paint
  paint.window =
    outer === undefined
      ? { left, top, right, bottom }
      : { left: Math.max(left, outer.left), top: Math.max(top, outer.top), right: Math.min(right, outer.right), bottom: Math.min(bottom, outer.bottom) }
  if (paint.window.left < paint.window.right && paint.window.top < paint.window.bottom) draw()
  paint.window = outer
}
export const r = (x: number, y: number, w: number, h: number, color: string): void =>
  put(Math.round(x), Math.round(y), Math.round(w), Math.round(h), color)
/** A thin edge around something white, or it is lost on a white background. There is none before the thing itself comes up. */
export const edge = (x: number, y: number, w: number, h: number): void => {
  if (y + half(paint.drop) < HEIGHT) put(x - 0.5, y - 0.5, w + 1, h + 1, LINE)
}
export const times = (n: number, fn: (i: number) => void): void => {
  for (let i = 0; i < n; i++) fn(i)
}
/** How far `t` has got from one moment to the next, eased, from 0 to 1. */
export const ease = (t: number, from: number, to: number): number => {
  const p = Math.max(0, Math.min(1, (t - from) / (to - from)))

  return (1 - Math.cos(p * Math.PI)) / 2
}
export const pick = <T,>(list: readonly [T, ...T[]], i: number): T => list[i % list.length] ?? list[0]

/**
 * A tiny picture spelled out in rows, a letter for each dot's color and `.` for none, drawn a run at a time. Its dots
 * are half the size of his pixels, which is still a whole one on a sharp screen.
 */
export const stamp = (x: number, y: number, rows: readonly string[], inks: Readonly<Record<string, string>>): void =>
  rows.forEach((row, j) => {
    for (const run of row.matchAll(/([^.])\1*/g)) put(x + run.index / 2, y + j / 2, run[0].length / 2, 0.5, inks[run[1] ?? ''] ?? INK)
  })

// ---- Clawd's own pieces ----

export type Look = 'open' | 'shut' | 'happy'
export const body = (x: number, y: number, h = 16): void => {
  const at = x + paint.lean
  // Two sword hilts over the shoulders, unless they lie on the floor.
  if (paint.isUnarmed !== true)
    for (let i = 0; i < 4; i++) {
      r(at - 2 - i, y + 7 - i * 2, 2, 2, i === 2 ? STEEL : TRIM)
      r(at + 24 + i, y + 7 - i * 2, 2, 2, i === 2 ? STEEL : TRIM)
    }
  // Backpack, then the suit.
  r(at - 3, y + 8, 30, h - 9, HAND)
  r(at, y + 9, 24, h - 9, CLAY)
  r(at, y + 9, 2, h - 9, SHADE)
  // Chest panel.
  if (h > 12) {
    r(at + 7, y + 11, 10, h - 12, SHELL)
    r(at + 9, y + 12, 2, 2, TRIM)
    r(at + 13, y + 12, 2, 2, GLOW)
  }
  // Helmet: outlined, rounded, with a pod at each ear.
  r(at + 4, y - 11, 16, 1, EDGE)
  r(at + 2, y - 10, 20, 1, EDGE)
  r(at, y - 9, 24, 19, EDGE)
  r(at - 3, y - 2, 3, 8, EDGE)
  r(at + 24, y - 2, 3, 8, EDGE)
  r(at - 2, y - 1, 2, 6, SHELL)
  r(at + 24, y - 1, 2, 6, SHADE)
  r(at + 4, y - 10, 16, 1, SHELL)
  r(at + 2, y - 9, 20, 1, SHELL)
  r(at + 1, y - 8, 22, 17, SHELL)
  r(at + 20, y - 7, 3, 15, CLAY)
  r(at + 9, y - 13, 6, 2, TRIM)
  // The glass, where the face shows.
  r(at + 3, y - 5, 18, 13, EDGE)
  r(at + 4, y - 4, 16, 11, VISOR)
  r(at + 2, y - 3, 20, 9, VISOR)
  r(at + 5, y - 3, 5, 1, SHEEN)
  r(at + 4, y - 2, 2, 3, SHEEN)
}
export const stub = (x: number, y: number): void => r(x + paint.lean, y - paint.shrug, 5, 4, CLAY)
export const legs = (x: number, y: number): void =>
  [5, 14].forEach(q => {
    r(x + q, y - 1, 5, 4, CLAY)
    r(x + q - (q < 10 ? 1 : 0), y + 2, 6, 2, HAND)
  })
export const hand = (x: number, y: number): void => r(x, y - paint.shrug, 4, 4, HAND)
export const keys = (x: number, y: number, n: number, gap: number): void => times(n, i => r(x + i * gap, y, gap > 3 ? 2 : 1, 1, GRAY))
export const eyes = (left: number, eyeY: number, look: Look, gap = 12): void => {
  // Raised into the middle of the glass, with a mouth beneath.
  const y = eyeY - 3
  if (clicked.him?.(left, y, gap) === true) return
  const mouth = left + gap / 2 - 1
  if (look === 'happy') {
    r(mouth - 1, y + 5, 1, 1, GLOW)
    r(mouth, y + 6, 4, 1, GLOW)
    r(mouth + 4, y + 5, 1, 1, GLOW)
  } else r(mouth, y + 6, look === 'shut' ? 2 : 4, 1, GLOW)
  ;[left, left + gap].forEach(x => {
    if (look === 'open' && !paint.isBlinking) return r(x, y, 2, 4, GLOW)
    if (look !== 'happy') return r(x - 1, y + 2, 4, 1, GLOW)
    r(x - 2, y + 2, 2, 2, GLOW)
    r(x, y, 2, 2, GLOW)
    r(x + 2, y + 2, 2, 2, GLOW)
  })
}
