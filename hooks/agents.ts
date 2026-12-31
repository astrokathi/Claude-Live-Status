// The agents: who is at work, on what, and how long they still need.
// Pure functions. A figure's markup holds no clock, so it stays the same from second to
// second and its animation runs on undisturbed; everything that changes is in `rowSvg`.
import type { Agent, Call, Item, Mood, Role, Row, Status, Step } from '../types'
import { AMBER, BAR_H, CLAY as HANDS_ON, GREEN, HEAD_H, PAD, RED, TEXT_X, cardHead, fit, labelOf, nameOf, rail, segments, slab, station, svg, text, ticking, time, widthOf, wrap } from './draw'
import type { Pair } from './draw'
import { tr } from './lang'
import type { Both } from './lang'

export const ROLE: Record<Role, { name: Both; color: Pair }> = {
  chef: { name: ['Claude · Project lead', 'Claude · Projektleiter'], color: ['#c4572f', '#f0906b'] },
  suche: { name: ['Researcher', 'Rechercheur'], color: ['#12806f', '#58c9b6'] },
  code: { name: ['Programmer', 'Programmierer'], color: ['#2472c8', '#74b3f2'] },
  test: { name: ['Tester', 'Tester'], color: ['#1f8a5b', '#5fcb98'] },
  plan: { name: ['Planner', 'Planer'], color: ['#a36500', '#f2bc4b'] },
  design: { name: ['Designer', 'Designer'], color: ['#a8437f', '#ec92c5'] },
  grafik: { name: ['Graphic artist', 'Grafiker'], color: ['#66770f', '#c3d45a'] },
  ton: { name: ['Sound engineer', 'Tontechniker'], color: ['#94551a', '#e0a56a'] },
  text: { name: ['Writer', 'Texter'], color: ['#6a5fd8', '#aba4ff'] },
  daten: { name: ['Data analyst', 'Datenanalyst'], color: ['#1b7fa6', '#66c3e6'] },
  spiel: { name: ['Game developer', 'Spieleentwickler'], color: ['#8a3fc4', '#cf9cf5'] },
  technik: { name: ['Technician', 'Techniker'], color: ['#5d6470', '#aab2bf'] },
  allround: { name: ['Assistant', 'Assistent'], color: ['#c4572f', '#f0906b'] },
}
export const roleName = (role: Role): string => tr(...ROLE[role].name)

// --- what an agent works on ------------------------------------------------

const at = (words: string): RegExp => new RegExp(`(?<!\\p{L})(?:${words})`, 'giu')
const WORDS: [Role, RegExp][] = [
  ['spiel', at('game|spiel|unreal|blueprint|unity|godot|roblox|gameplay|npc')],
  ['grafik', at('grafik|graphic|logo|icon|svg|illustr|zeichn|textur|sprite|foto|draw|picture|bild(?!schirm)|image')],
  ['ton', at('ton\\b|töne|audio|sound|musik|music|klang|klänge|geräusch|sprachaufnahme')],
  ['design', at('design|ui\\b|ux\\b|css|layout|farb|colou?r|animation|styl|oberfläche|frontend')],
  ['test', at('test|review|prüf|verif|audit|check|valid|sicherheit|security|qualität')],
  ['plan', at('plan|architek|konzept|strateg|roadmap')],
  ['daten', at('daten|data\\b|csv|excel|sql|statisti|auswert|chart|diagramm|tabelle|table')],
  ['text', at('doku|docs?\\b|readme|text|übersetz|translat|bericht|zusammenfass|summar|artikel|changelog')],
  ['technik', at('deploy|server|install|build|docker|git\\b|setup|konfig|config|pipeline|hook')],
  ['suche', at('such|search|find|recherch|research|explor|web|fetch|quelle|lies|read\\b|untersuch|investigat')],
  ['code', at('implement|refactor|code|bug|fix|feature|funktion|function|programmier|skript|script|api\\b|modul')],
]
const TYPES: Record<string, Role> = {
  Explore: 'suche',
  'web-fetch': 'suche',
  'claude-code-guide': 'suche',
  Plan: 'plan',
  'statusline-setup': 'technik',
}

/** The subject of an agent: its type where that says it, else the words of its task, the short title counting most. */
export const roleOf = (type: string, description: string, prompt: string): Role => {
  const known = TYPES[type]
  if (known) return known
  const start = prompt.slice(0, 800)
  let best: Role = 'allround'
  let most = 0
  for (const [role, words] of WORDS) {
    const score = (`${type} ${description}`.match(words)?.length ?? 0) * 4 + Math.min(3, start.match(words)?.length ?? 0)
    if (score > most) [best, most] = [role, score]
  }
  return best
}

/** What an agent is called: its trade, with a number from the second of a kind on. */
export const nameOfAgent = (a: Agent): string => `${roleName(a.role ?? 'allround')}${(a.nr ?? 1) > 1 ? ` ${a.nr}` : ''}`

/** The next free number for an agent of this trade in the current task. */
export const nextNr = (agents: Agent[], { id, role }: Pick<Agent, 'id' | 'role'>): number =>
  Math.max(0, ...agents.filter(a => a.id !== id && !a.isPast && a.role === role).map(a => a.nr ?? 1)) + 1

// --- what an agent says of itself ------------------------------------------

/** Added to a subagent's task, so that the panel has something to show. */
export const brief = (): string => `

---
(Added by the user's own live-status panel, which shows them your progress.)
- In the text before your first tool call, and again whenever you are clearly further along, write one line of its own: STATUS: <percent done> % | <what you are doing now, at most 8 words, in ${tr('English', 'German')}>
- If you end up with concrete, optional next steps the user might want, put at most 3 at the very end of your final report, however you hand it in, each on a line of its own: ${tr('SUGGESTION', 'VORSCHLAG')}: <one self-contained sentence in ${tr('English', 'German')}, worded as an instruction, not a question>. Leave them out if you have none.
- Leave all of these lines out where your task asks for a fixed output format. They change nothing else about your task.`

/** The newest progress line in what an agent wrote so far. */
export const progressIn = (said: string): { percent: number; doing: string } | undefined => {
  const last = [...said.matchAll(/^[^\p{L}\n]*STATUS[^\p{L}\d\n]*(\d{1,3})\s*%[ \t]*[|:–—-]?[ \t]*(.*)$/gmu)].at(-1)
  if (!last) return undefined
  return { percent: Math.max(0, Math.min(99, Number(last[1]))), doing: (last[2] ?? '').replace(/[*`]+/g, '').trim() }
}

// `SUGGESTION:` or `VORSCHLAG:`, and what an agent makes of it in its own words: `Verbesserungsvorschlag 1:`.
const SUGGESTS = /^[^\p{L}\n]*(?:\p{L}*VORSCHLAG|(?:improvement )?SUGGESTION)(?:[ \t]*\d+)?[*`]*[ \t]*:/iu

/** The first sentence of a report that says something: no heading, no progress line. */
export const reportIn = (answer: string): string =>
  (answer.split('\n').find(l => /\p{L}{2}/u.test(l) && !/^\s*#|^[^\p{L}]*STATUS/u.test(l) && !SUGGESTS.test(l)) ?? '')
    .replace(/^\s*(?:[-*•>]|\d+\.)\s+/, '')
    .replace(/[*`]+/g, '')
    .trim()

export const suggestionsIn = (answer: string): string[] =>
  answer
    .split('\n')
    .filter(l => SUGGESTS.test(l))
    .map(l => l.replace(SUGGESTS, '').replace(/^[*`\s]+|[*`\s]+$/g, ''))
    .filter(Boolean)
    .slice(0, 5)

// --- how long it still takes -----------------------------------------------

export const median = (list: number[]): number | undefined => {
  const sorted = [...list].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

export type Rest = Row['rest']

/**
 * An estimate. An agent's own percentage, from 20 % on, is carried forward at the pace so far; early on, how long agents
 * of its type usually took counts for more. With neither there is none.
 */
export const restOf = (a: Agent, now: number, typical: number | undefined): Rest => {
  const elapsed = Math.max(0, now - a.startedAt)
  const share = (a.percent ?? 0) / 100
  const own = share >= 0.2 && a.percentAt !== undefined ? Math.max(1, a.percentAt - a.startedAt) / share : undefined
  const total = own !== undefined && typical !== undefined ? own * share + typical * (1 - share) : (own ?? typical)
  if (total === undefined) return a.percent === undefined ? {} : { share }
  return { ms: total - elapsed, share: Math.max(share, Math.min(0.95, elapsed / total)) }
}

/** The main conversation's, from its plan: the steps left, at the pace of the ones this turn finished. */
export const restOfPlan = (s: Status, steps: Step[], now: number): Rest => {
  if (!steps.length) return {}
  const done = steps.filter(x => x.status === 'completed').length
  const share = done / steps.length
  const finished = done - (s.stepsBefore ?? 0)
  if (finished < 1 || s.stepAt === undefined || done === steps.length) return { share }
  const pace = (s.stepAt - s.turnStartedAt) / finished
  return { ms: pace * (steps.length - done) - (now - s.stepAt), share }
}

export const restText = ({ ms }: Rest): string => {
  if (ms === undefined) return tr('time left unknown', 'Restzeit noch offen')
  if (ms <= 0) return tr('takes longer than estimated', 'dauert länger als geschätzt')
  if (ms < 10_000) return tr('almost done', 'gleich fertig')
  const about =
    ms < 90_000 ? `${Math.round(ms / 10_000) * 10} s` : ms < 5_400_000 ? `${Math.round(ms / 60_000)} ${tr('min', 'Min.')}` : `${Math.round(ms / 3_600_000)} ${tr('h', 'Std.')}`
  return tr(`≈ ${about} left`, `noch ≈ ${about}`)
}

// How the last turn ended, as the state keeps it.
const OUTCOME: Record<string, Both> = {
  fertig: ['finished', 'fertig'],
  abgebrochen: ['stopped', 'abgebrochen'],
  abgelehnt: ['declined', 'abgelehnt'],
  'API-Fehler': ['failed: API error', 'API-Fehler'],
}
const outcomeText = (outcome: string): string => {
  const known = OUTCOME[outcome]
  return known ? tr(...known) : outcome
}

/** The state of a step, in a word. */
export const stateText = (state: Item['state']): string =>
  state === 'fertig' ? tr('done', 'fertig') : state === 'fehler' ? tr('failed', 'fehler') : tr('open', 'offen')

// --- who is at work -------------------------------------------------------------

/** How long a finished agent stays to celebrate. */
export const LINGER = 8000
const MOST = 8
/** A tool that runs this long is time for a coffee. */
export const COFFEE = 20_000

export const isBusy = (d: Row): boolean => d.mood !== 'fertig' && d.mood !== 'fehler' && d.mood !== 'schläft'

export const isLingering = (a: Agent, now: number): boolean => a.endedAt !== undefined && now - a.endedAt < LINGER

/** The main conversation, always; then every agent at work, and whoever has just finished. */
export const rowsOf = (
  s: Status,
  steps: Step[],
  running: Call[],
  agents: Agent[],
  typical: Record<string, number[]>,
  now: number,
): Row[] => {
  const rows: Row[] = []
  // Between two calls it is the model that works: they think.
  const moodAt = (call: Call | undefined): Mood => (!call ? 'denkt' : now - call.startedAt >= COFFEE ? 'kaffee' : 'arbeitet')
  const isAsked = (id: string | undefined): boolean => s.phase === 'freigabe' && s.askedBy === id
  const isInTurn = s.turnStartedAt > 0 && s.turnEndedAt === undefined
  if (isInTurn || isAsked(undefined)) {
    const current = running.find(c => c.agentId === undefined)
    const tool = current ? [nameOf(current.tool), current.detail].filter(Boolean).join(' · ') : s.phase === 'freigabe' ? tr('Waiting for an agent', 'Wartet auf einen Agenten') : labelOf(s.phase)
    // In plain words where the plan has them; the tool in hand then stands beside.
    const step = steps.find(x => x.status === 'in_progress')?.content
    const asks = isAsked(undefined) && `${labelOf('freigabe')}: ${tr('please decide in the chat', 'bitte im Chat entscheiden')}`
    rows.push({
      id: 'chef',
      role: 'chef',
      mood: isAsked(undefined) ? 'fragt' : s.phase === 'schreibt' ? 'arbeitet' : moodAt(current),
      name: roleName('chef'),
      doing: asks || step || tool,
      note: asks ? step || s.prompt : step ? tool : s.prompt,
      clock: time(now - s.turnStartedAt),
      ticks: now - s.turnStartedAt,
      rest: restOfPlan(s, steps, now),
    })
  } else {
    rows.push({
      id: 'chef',
      role: 'chef',
      mood: 'schläft',
      name: roleName('chef'),
      doing: `${labelOf('bereit')} · ${s.outcome ? `${tr('Last task', 'Letzter Auftrag')} ${outcomeText(s.outcome)}` : tr('Just start typing', 'Schreib einfach los')}`,
      note: '',
      clock: s.turnEndedAt === undefined ? '' : time(s.turnEndedAt - s.turnStartedAt),
      rest: {},
    })
  }
  for (const a of agents) {
    const isRunning = a.state === 'läuft'
    if (!isRunning && !isLingering(a, now)) continue
    rows.push({
      id: a.id,
      role: a.role ?? 'allround',
      mood: isAsked(a.id) && isRunning ? 'fragt' : isRunning ? moodAt(running.find(c => c.agentId === a.id)) : a.state === 'fertig' ? 'fertig' : 'fehler',
      name: nameOfAgent(a),
      note: a.description,
      doing: isAsked(a.id) && isRunning
        ? tr('Needs your approval', 'Braucht deine Freigabe')
        : isRunning
          ? a.doing || a.last || tr('Just getting started', 'Legt gerade los')
          : a.state === 'fertig'
            ? a.report || tr('Done!', 'Fertig!')
            : tr('Did not work out', 'Hat nicht geklappt'),
      clock: time((a.endedAt ?? Math.max(now, a.startedAt)) - a.startedAt),
      ...(isRunning && { ticks: Math.max(0, now - a.startedAt) }),
      rest: isRunning ? restOf(a, now, median(typical[a.type ?? ''] ?? [])) : { share: a.state === 'fertig' ? 1 : 0 },
    })
  }
  return rows.slice(0, MOST)
}

/** When each step was begun and finished, carried from one state of the plan to the next. */
export const stampSteps = (before: Step[], after: Step[], now: number): Step[] =>
  after.map(({ content, status }) => {
    const old = before.find(x => x.content === content)
    const startedAt = old?.startedAt ?? (status === 'in_progress' ? now : undefined)
    if (status !== 'completed') return { content, status, ...(startedAt !== undefined && { startedAt }) }
    return {
      content,
      status,
      endedAt: old?.endedAt ?? now,
      ...(startedAt !== undefined && { startedAt }),
      ...(old?.isPast && { isPast: true as const }),
    }
  })

export type Work = { done: Item[]; next: Item[]; bar: ('ok' | 'bad' | 'now' | 'tr')[] }

/** The current task beyond those at work: what is through, in the order it happened, and what is still to come. */
export const workOf = (agents: Agent[], steps: Step[], isMainAtWork: boolean, now: number): Work => {
  const clockOf = (x: { startedAt?: number; endedAt?: number }): string =>
    x.startedAt === undefined || x.endedAt === undefined ? '' : time(x.endedAt - x.startedAt)
  const team = agents.filter(x => x.state === 'läuft' || !x.isPast)
  const list = steps.map((x, i) => ({ ...x, id: `step-${i}` })).filter(x => !x.isPast)
  const ended = [
    ...team.flatMap(x => (x.state === 'läuft' ? [] : [{ at: x.endedAt ?? 0, isShown: !isLingering(x, now), item: { id: x.id, title: `${nameOfAgent(x)} · ${x.description}`, state: x.state, clock: clockOf(x), agentId: x.id } }])),
    ...list.flatMap(x => (x.status !== 'completed' ? [] : [{ at: x.endedAt ?? 0, isShown: true, item: { id: x.id, title: x.content, state: 'fertig' as const, clock: clockOf(x) } }])),
  ].sort((x, z) => x.at - z.at)
  // The step in hand is what Claude's own line says; with Claude at rest it is open like the others.
  const next = list.filter(x => x.status === 'pending' || (x.status === 'in_progress' && !isMainAtWork))
  const atWork = team.filter(x => x.state === 'läuft').length + (isMainAtWork ? list.filter(x => x.status === 'in_progress').length : 0)
  return {
    done: ended.filter(x => x.isShown).map(x => x.item),
    next: next.map(x => ({ id: x.id, title: x.content, state: 'offen', clock: '' })),
    bar: [...ended.map(x => (x.item.state === 'fertig' ? ('ok' as const) : ('bad' as const))), ...Array<'now'>(atWork).fill('now'), ...next.map(() => 'tr' as const)],
  }
}

// --- the figure ------------------------------------------------------------

const TILE_W = 74
const TILE_H = 52
const TILE_Y = 3
/** The piece of the card that holds a figure, and how high a row with one is. */
export const FIGURE_W = PAD + TILE_W + 10
export const ROW_H = TILE_H + 2 * TILE_Y

/** Whether the line runs on above and beneath a piece. */
export type Link = { up: boolean; down: boolean }
const NO_LINK: Link = { up: false, down: false }

const CLAY = '#d97757'
const HAND = '#bf5f3e'
const INK = '#1f1e1d'
const PAPER = '#f4f1ea'

// One pixel of the art is one and a half on screen.
const r = (x: number, y: number, w: number, h: number, fill: string, cls = ''): string =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${cls ? ` class="${cls}"` : ''}/>`
// Paper has an edge, or it is lost on a light tile.
const sheet = (x: number, y: number, w: number, h: number): string => r(x - 0.5, y - 0.5, w + 1, h + 1, '#9aa8a0') + r(x, y, w, h, PAPER)
const g = (cls: string, inner: string): string => `<g class="${cls}">${inner}</g>`

const screen = (inner: string): string =>
  `${r(35, 14, 14, 10, '#3a3f4a')}${r(36, 15, 12, 8, '#171a21')}${inner}${r(33, 24, 17, 1, '#8d94a3')}`

// The crew: astronauts, one highlight colour and one piece of gear for each kind of agent. The head's top edge is at y 11.
type Mate = { light: string; gear: string }
const SUIT = '#b9c7e6'
const SHELL = '#e4ebfa'
const SHADE = '#8d9abb'
const EDGE = '#141a33'
const PACK = '#5b6275'
const SWORD_BACKS = [0, 1, 2, 3].map(i => r(11.5 - i * 1.6, 18 - i * 1.8, 2, 2, i === 2 ? '#c9d1d9' : '#a78bfa') + r(30.5 + i * 1.6, 18 - i * 1.8, 2, 2, i === 2 ? '#c9d1d9' : '#a78bfa')).join('')
/** Backpack, suit and helmet, outlined and shaded, with the role's colour on the chest and crest. */
const astronaut = (light: string): string =>
  r(10.5, 18, 23, 9, EDGE) + r(11, 18.5, 22, 8, PACK) +
  r(14.5, 18, 15, 9.5, EDGE) + r(15, 18.5, 14, 8.5, SUIT) + r(15, 18.5, 2, 8.5, SHADE) + r(27, 18.5, 2, 8.5, SHELL) +
  r(18, 20.5, 8, 4.5, EDGE) + r(18.5, 21, 7, 3.5, SHELL) + r(19.5, 22, 2, 1.5, light) + r(22.5, 22, 2, 1.5, '#f08a3c') +
  r(15, 25.5, 14, 1.5, SHADE) +
  r(16, 2.5, 12, 0.5, EDGE) + r(14, 3, 16, 1, EDGE) + r(12.5, 4, 19, 14, EDGE) + r(14, 18, 16, 1, EDGE) +
  r(10, 8.5, 2.5, 6.5, EDGE) + r(31.5, 8.5, 2.5, 6.5, EDGE) + r(10.5, 9, 2, 5.5, SHELL) + r(31.5, 9, 2, 5.5, SHADE) +
  r(16, 3, 12, 1, SHELL) + r(14, 4, 16, 1, SHELL) + r(13, 5, 18, 12, SHELL) + r(14.5, 17, 15, 1, SUIT) + r(28.5, 5.5, 2.5, 11, SUIT) +
  r(14.5, 5.5, 15, 11, EDGE) + r(15, 6, 14, 10, '#1c1b4d') + r(16, 6.5, 4, 0.8, '#4a47a0') + r(15.5, 7, 1, 3, '#4a47a0') +
  r(20, 1.5, 4, 1.5, light) + r(17, 17.5, 10, 1, light)
const antenna = (light: string): string => r(21.5, 4, 1, 4, '#8a92a6') + r(20.5, 3, 3, 2, light)
const CREW: Record<Role, Mate> = {
  chef: { light: '#a78bfa', gear: antenna('#a78bfa') },
  suche: { light: '#2ec4b6', gear: r(15, 3, 14, 5, '#d9b86c') + r(15, 6, 14, 1.5, '#2ec4b6') + r(8, 8, 28, 1.5, '#d9b86c') },
  code: { light: '#fb923c', gear: antenna('#fb923c') + r(8, 13, 4, 7, '#fb923c') + r(32, 13, 4, 7, '#fb923c') },
  test: { light: '#f87171', gear: r(17, 3, 10, 6, '#eef1f4') + r(21, 4, 2, 4, '#f87171') + r(20, 5, 4, 2, '#f87171') },
  plan: { light: '#60a5fa', gear: r(21.5, 1, 1, 8, '#8a92a6') + r(22.5, 1, 9, 5, '#60a5fa') },
  design: { light: '#f472b6', gear: r(20, 2, 4, 7, '#f472b6') + r(18, 4, 8, 3, '#f472b6') },
  grafik: { light: '#a3e635', gear: r(20, 6, 4, 3, '#8a6646') + r(19, 2, 6, 4, '#a3e635') },
  ton: { light: '#facc15', gear: r(13, 6, 18, 2, '#facc15') + r(8, 12, 4, 7, '#facc15') + r(32, 12, 4, 7, '#facc15') },
  text: { light: '#c4b5fd', gear: antenna('#c4b5fd') + r(32, 2, 2, 9, '#eef1f4') + r(31, 3, 1, 5, '#c4b5fd') },
  daten: { light: '#34d399', gear: [[12, -1], [31, 1]].map(([x = 0, way = 1]) => r(x, 2, 1.5, 7, '#a9805b') + r(x + way * 3, 3, 1.5, 3, '#a9805b') + r(Math.min(x, x + way * 3), 5.5, 4.5, 1.5, '#a9805b')).join('') },
  spiel: { light: '#e879f9', gear: antenna('#e879f9') + r(12, 6, 5, 3, '#e879f9') + r(27, 6, 5, 3, '#e879f9') },
  technik: { light: '#fbbf24', gear: r(15, 4, 14, 5, '#fbbf24') + r(12, 8, 20, 1.5, '#fbbf24') },
  allround: { light: '#38bdf8', gear: antenna('#38bdf8') + r(33, 6, 3, 14, '#38bdf8') + r(34, 4, 2, 2, '#eef1f4') },
}

// What stands beside each, its foot at y 25.
const WORKS: Record<Role, string> = {
  chef: `${r(38, 18, 7, 7, '#2472c8')}${r(45, 19, 2, 1, '#2472c8')}${r(46, 20, 1, 2, '#2472c8')}${r(45, 22, 2, 1, '#2472c8')}${r(38, 18, 7, 1, '#6e4f35')}${r(40, 21, 3, 2, '#f2bd4b')}${g('steam', r(39, 14, 1, 2, '#b3b1ab') + r(43, 13, 1, 2, '#b3b1ab'))}${g('steam late', r(41, 14, 1, 2, '#b3b1ab'))}`,
  suche: `${sheet(36, 20, 13, 5)}${r(37, 21, 9, 1, '#9aa8a0')}${r(37, 23, 11, 1, '#9aa8a0')}<g class="scan"><circle cx="40" cy="19" r="4" fill="#bfe6ff" fill-opacity=".75" stroke="#3a3f4a" stroke-width="1.500"/>${r(43, 22, 1.5, 3, '#8a6646')}</g>`,
  code: screen(`${r(37, 16, 7, 1, '#74b3f2', 'type')}${r(38, 18, 8, 1, '#8fd0b1', 'type t2')}${r(38, 20, 5, 1, '#f2bd4b', 'type t3')}${r(37, 22, 2, 1, PAPER, 'blip')}`),
  test: `${r(41, 13, 4, 5, '#cfe5ee')}${r(40, 12, 6, 1, '#9fb8c4')}<path d="M41 18h4l4 7H37z" fill="#cfe5ee"/><path d="M39.700 20.500h6.600l2.200 4.500H37.500z" fill="#5fcb98"/>${r(41, 22, 1, 1, '#dff3ea', 'bubble')}${r(44, 22, 1, 1, '#dff3ea', 'bubble late')}${r(42.5, 21, 1.5, 1.5, '#5fcb98', 'bubble t3')}`,
  plan: `${r(34, 13, 15, 12, '#2f6db3')}${r(34, 13, 15, 1, '#5b95d6')}<path class="draw" d="M36.500 23v-5l5-3 5 3v5zM40 23v-3h3v3" fill="none" stroke="#eaf3ff" stroke-width=".9"/>`,
  grafik: `<path d="M37 25l3-14M48 25l-3-14" stroke="#8a6646" stroke-width="1.200"/>${sheet(35, 11, 14, 11)}${r(37, 13, 4, 3, '#ec92c5', 'pop')}${r(42, 14, 5, 3, '#74b3f2', 'pop t2')}${r(38, 17, 6, 3, '#f2bd4b', 'pop t3')}${g('brush', r(33, 15, 5, 1, '#8a6646') + r(37.5, 14.5, 2, 2, '#c8323c'))}`,
  design: screen(`${r(37, 16, 10, 1.5, '#ec92c5', 'pop')}${r(37, 18.5, 4, 4, '#74b3f2', 'pop t2')}${r(42, 18.5, 5, 1.5, '#f2bd4b', 'pop t3')}${r(42, 21, 5, 1.5, '#5fcb98', 'pop')}`),
  ton: `${r(38, 12, 10, 13, '#3a3f4a')}<circle cx="43" cy="20.500" r="3.400" fill="#171a21"/><circle class="blip" cx="43" cy="20.500" r="1.800" fill="#e0a56a"/><circle cx="43" cy="14.800" r="1.700" fill="#171a21"/>${g('steam', r(37, 5, 1, 5, '#e0a56a') + r(35, 9, 2.5, 2, '#e0a56a') + r(38, 5, 2, 1, '#e0a56a'))}${g('steam late', r(45, 4, 1, 5, '#e0a56a') + r(43, 8, 2.5, 2, '#e0a56a'))}`,
  text: `${sheet(35, 14, 13, 11)}${r(37, 16, 9, 1, '#8b8983', 'type')}${r(37, 18, 8, 1, '#8b8983', 'type t2')}${r(37, 20, 9, 1, '#8b8983', 'type t3')}${g('scan', '<path d="M39 21l5-9 2 1-5 9z" fill="#aba4ff"/>' + r(38.5, 21, 1, 1.500, INK))}`,
  daten: screen(`${r(37, 17, 2, 6, '#74b3f2', 'bar')}${r(40, 18, 2, 5, '#5fcb98', 'bar t2')}${r(43, 16, 2, 7, '#f2bd4b', 'bar t3')}${r(46, 19, 1, 4, '#ec92c5', 'bar')}`),
  spiel: screen(`${r(37, 17, 1, 3, PAPER, 'padl')}${r(46, 18, 1, 3, PAPER, 'padl late')}${r(39, 18, 1.5, 1.5, '#f2bd4b', 'ball')}`),
  technik: `<g class="gear"><path d="M41 12h3v2.200l2 .8 1.600-1.500 2 2-1.500 1.600.8 2H51v3h-2.100l-.8 2 1.500 1.600-2 2-1.600-1.500-2 .8V29h-3v-2l-2-.8-1.600 1.500-2-2 1.500-1.600-.8-2H34v-3h2.100l.8-2-1.500-1.600 2-2L39 15l2-.8z" transform="translate(8.500 3.900) scale(.8)" fill="#8d94a3"/><circle cx="42.500" cy="20.300" r="2" fill="#3a3f4a"/></g>`,
  allround: screen(`${r(37, 16, 9, 1, '#f0906b', 'type')}${r(37, 18, 7, 1, '#aab2bf', 'type t2')}${r(37, 20, 8, 1, '#aab2bf', 'type t3')}`),
}

// The face on the helmet glass, which spans x 15 to 29 and y 6 to 15.
const GLOW = '#7ef0ff'
const line = (d: string, color = GLOW): string => `<path d="${d}" fill="none" stroke="${color}" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>`
const EYES: Record<Mood, string> = {
  arbeitet: g('eye', r(18, 9, 2, 3, GLOW) + r(24, 9, 2, 3, GLOW)) + r(20.5, 13, 3, 0.8, GLOW),
  // Looking up at the thought.
  denkt: g('eye', r(17, 8, 2, 2.5, GLOW) + r(23, 8, 2, 2.5, GLOW)) + r(21, 12.5, 1.5, 1.5, GLOW),
  kaffee: line('M17.500 10.500h3M23.500 10.500h3') + line('M20.500 12.500q1.500 1.500 3 0'),
  fragt: g('eye', r(18, 8.5, 2, 4, '#f2bd4b') + r(24, 8.5, 2, 4, '#f2bd4b')) + r(21, 13, 2, 1, '#f2bd4b'),
  fertig: line('M17.500 11l1.500-2 1.500 2M23.500 11l1.500-2 1.500 2') + line('M19.500 12.500q2.500 2.500 5 0'),
  fehler: line('M17.500 8.500l3 3M20.500 8.500l-3 3M23.500 8.500l3 3M26.500 8.500l-3 3M20 14q2-1.500 4 0', '#ff7b7b'),
  schläft: line('M17.500 10.500q1.500 1 3 0M23.500 10.500q1.500 1 3 0') + r(21.5, 13, 1, 0.8, GLOW),
}

/** Two swords on the floor, and the bubble at a sleeper's nose. */
const SWORDS = [[1, 1], [29, -1]].map(([x = 0, way]) => r(x, 31, 18, 1, '#aeb8c2') + r(way === 1 ? x : x + 13, 30.5, 5, 2, '#33405c') + r(way === 1 ? x + 5 : x + 12, 29.5, 1, 4, '#e8b85a')).join('')
const BUBBLE = `<circle class="nose" cx="35" cy="14" r="5" fill="#bfe6ff" fill-opacity=".55" stroke="#5aa9d6" stroke-width=".8"/>`
// Seen once, as the work arrives.
const BURST = `<g class="burst" stroke="#5aa9d6" stroke-width="1.200" stroke-linecap="round"><path d="M30 13v-3M36 16l3-2M37 22l3 1M33 26l2 3M24 14l-2-3"/></g>`

const CONFETTI = ([[6, 4, '#f2bd4b'], [12, 2, '#74b3f2'], [31, 3, '#ec92c5'], [37, 5, '#5fcb98'], [45, 3, '#f2bd4b'], [48, 8, '#74b3f2']] as const)
  .map(([x, y, fill], i) => r(x, y, 1.5, 1.5, fill, `fall t${(i % 3) + 1}`))
  .join('')

const MOTION = `
.bob{animation:bob 1.200s steps(1) infinite}.hop{animation:hop .7s ease-in-out infinite}.rest{animation:rest 4s ease-in-out infinite}
.tapa,.tapb{animation:tap .44s steps(1) infinite}.tapb{animation-delay:-.22s}.wave{animation:tap .5s steps(1) infinite}
.eye{transform-box:fill-box;transform-origin:50% 60%;animation:eye 4.300s steps(1) infinite}
.sway{transform-box:fill-box;transform-origin:50% 100%;animation:sway 1.800s ease-in-out infinite}
.blip{animation:blip 1s steps(1) infinite}.steam{animation:steam 2.400s linear infinite}.scan{animation:scan 3s ease-in-out infinite}
.type{transform-box:fill-box;transform-origin:0 50%;animation:type 3s steps(8) infinite}
.bar{transform-box:fill-box;transform-origin:50% 100%;animation:bar 1.800s ease-in-out infinite}
.bubble{animation:bubble 1.800s linear infinite}.draw{stroke-dasharray:40;animation:draw 4s linear infinite}
.pop{transform-box:fill-box;transform-origin:50% 50%;animation:pop 3.600s ease-in-out infinite}.brush{animation:brush 1.800s ease-in-out infinite}
.prop{transform-box:fill-box;transform-origin:50% 50%;animation:prop .3s steps(2) infinite}
.padl{animation:padl 1.200s ease-in-out infinite}.ball{animation:ball 1.200s linear infinite}
.gear{transform-origin:42.500px 20.300px;animation:gear 4s linear infinite}.fall{animation:fall 1.400s linear infinite}.zz{animation:zz 3.600s linear infinite}
.nose{transform-box:fill-box;transform-origin:0 60%;animation:nose 3.600s ease-in-out infinite}.burst{animation:burst .8s ease-out forwards}
@keyframes nose{0%,100%{transform:scale(.4)}50%{transform:scale(1.15)}}@keyframes burst{0%{opacity:1}100%{opacity:0}}
.off{opacity:.45}.sip{animation:sip 3.600s ease-in-out infinite}.ask{animation:hop .9s ease-in-out infinite}
.late{animation-delay:-.6s}.t2{animation-delay:-1.100s}.t3{animation-delay:-.5s}
@keyframes bob{50%{transform:translateY(-1px)}}@keyframes hop{50%{transform:translateY(-4px)}}@keyframes rest{50%{transform:translateY(.8px)}}
@keyframes sip{0%,55%,100%{transform:translateY(3px)}70%,85%{transform:none}}@keyframes tap{50%{transform:translateY(-1.500px)}}@keyframes eye{94%{transform:scaleY(.25)}98%{transform:none}}
@keyframes sway{0%,100%{transform:rotate(-7deg)}50%{transform:rotate(7deg)}}@keyframes blip{50%{opacity:.15}}
@keyframes steam{0%{opacity:0;transform:translateY(2px)}40%{opacity:.8}100%{opacity:0;transform:translateY(-4px)}}
@keyframes scan{0%,100%{transform:translateX(-1px)}50%{transform:translateX(5px)}}
@keyframes type{0%{transform:scaleX(0)}55%,100%{transform:none}}@keyframes bar{0%,100%{transform:scaleY(.35)}50%{transform:none}}
@keyframes bubble{0%{opacity:0;transform:translateY(2px)}30%{opacity:1}100%{opacity:0;transform:translateY(-12px)}}
@keyframes draw{0%{stroke-dashoffset:40}70%,100%{stroke-dashoffset:0}}@keyframes pop{0%,100%{transform:scale(.2)}40%,70%{transform:none}}
@keyframes brush{0%,100%{transform:none}50%{transform:translate(6px,3px)}}@keyframes prop{50%{transform:scaleX(.3)}}
@keyframes padl{50%{transform:translateY(2px)}}@keyframes ball{0%,100%{transform:none}50%{transform:translate(5.500px,2px)}}
@keyframes gear{to{transform:rotate(360deg)}}@keyframes fall{0%{transform:translateY(-3px);opacity:1}100%{transform:translateY(22px);opacity:0}}
@keyframes zz{0%{opacity:0;transform:translate(0,3px)}30%{opacity:1}100%{opacity:0;transform:translate(4px,-6px)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`

/** One Clawd, dressed for the subject, as a station on the line. The same for as long as role, mood and place stay. */
export const figureSvg = (role: Role, mood: Mood, link: Link = NO_LINK, isWaking = false): string => {
  const { light, gear } = CREW[role]
  const isUp = mood === 'fertig'
  const isTapping = mood === 'arbeitet'
  const arm = (x: number, cls: string): string =>
    isUp ? g('wave', r(x - 0.5, 11.5, 4, 9, EDGE) + r(x, 12, 3, 6, SUIT) + r(x, 12, 3, 2.5, PACK)) : g(cls, r(x - 0.5, 18.5, 4, 8, EDGE) + r(x, 19, 3, 7, SUIT) + r(x, 23.5, 3, 2.5, PACK))
  const move = { arbeitet: 'bob', denkt: 'rest', kaffee: 'rest', fragt: 'bob', fertig: 'hop', fehler: '', schläft: 'rest' }[mood]
  const extra =
    mood === 'fertig'
      ? `${CONFETTI}${g('wave', sheet(35, 7, 7, 5) + r(35, 7, 7, 1, '#c8323c') + r(38, 8, 1, 1, '#c8323c'))}`
      : mood === 'denkt'
        ? `${r(3, 4, 9, 6, '#ffffff')}${r(2, 5, 11, 4, '#ffffff')}${r(10, 11, 2, 1.5, '#ffffff')}${[4, 7, 10].map((x, i) => r(x - 0.5, 6.500, 1.500, 1.500, '#6a5fd8', `blip t${i + 1}`)).join('')}`
        : mood === 'kaffee'
          ? g('sip', `${r(19, 17, 6, 5, PAPER)}${r(25, 18, 2, 1, PAPER)}${r(26, 19, 1, 1, PAPER)}${r(25, 20, 2, 1, PAPER)}${r(19, 17, 6, 1, '#6e4f35')}${r(17, 19, 2, 3, HAND)}`) + g('steam', r(20, 6, 1, 2, '#b3b1ab') + r(23, 7, 1, 2, '#b3b1ab'))
      : mood === 'fragt'
        ? g('ask', r(4, 5, 2, 6, '#f2bd4b') + r(4, 12, 2, 2, '#f2bd4b'))
        : mood === 'fehler'
          ? r(31, 12, 1.5, 3, '#6aabf1', 'fall')
          : mood === 'schläft'
            ? BUBBLE
            : ''
  return svg(
    FIGURE_W,
    ROW_H,
    { a: ROLE[role].color },
    `<style>${MOTION}</style>${slab(FIGURE_W, ROW_H, { right: false })}${link.up ? rail(0, TILE_Y) : ''}${link.down ? rail(TILE_Y + TILE_H, ROW_H) : ''}
<g transform="translate(${PAD} ${TILE_Y})"><rect class="a" width="${TILE_W}" height="${TILE_H}" rx="10" opacity=".14"/>
<g transform="translate(-1.500 0) scale(1.5)"><ellipse cx="24" cy="31" rx="19" ry="1.200" fill="#000" opacity=".12"/>
${[16, 23].map(x => r(x - 0.5, 26, 6, 5.5, EDGE) + r(x, 26, 5, 3.5, SUIT) + r(x, 29, 5, 2, PACK)).join('')}
${mood === 'schläft' ? '' : g(mood === 'fehler' ? 'off' : '', `<g transform="translate(0 6)">${WORKS[role]}</g>`)}
${g(move, `${role === 'chef' && mood !== 'schläft' ? SWORD_BACKS : ''}${astronaut(light)}${EYES[mood]}<g transform="translate(0 -2.500)">${gear}</g>${arm(11.5, isTapping ? 'tapa' : '')}${arm(29.5, isTapping ? 'tapb' : '')}`)}
${mood === 'schläft' ? SWORDS : ''}${extra}${isWaking ? BURST : ''}</g></g>`,
  )
}

// --- the words beside it ---------------------------------------------------

/** Who it is, what it does right now, what is left, what it is all for and how far it is. */
export const rowSvg = (W: number, d: Row): string => {
  const { color } = ROLE[d.role]
  const w = W - PAD
  const share = d.rest.share
  const rest =
    { fertig: tr('done', 'erledigt'), fehler: tr('stopped', 'abgebrochen'), fragt: tr('paused until you decide', 'pausiert, bis du entscheidest'), schläft: '' }[d.mood as string] ?? restText(d.rest)
  const bar =
    share === undefined
      ? '<rect class="a pulse" y="47" width="14" height="5" rx="2.500"/>'
      : `<rect class="a" y="47" width="${Math.max(5, w * Math.min(1, share)).toFixed(1)}" height="5" rx="2.500"/>`
  // Semibold runs a little wider than the estimate.
  const room = w - widthOf(rest, 11.5) * 1.08 - 14
  const note = room > 50 ? fit(d.note, 11, room) : ''
  const nameRoom = (w - widthOf(d.clock, 12) - 8) * 0.95
  const name = widthOf(d.name, 13) > nameRoom ? (d.name.split(' · ')[0] ?? d.name) : d.name
  return svg(
    W,
    ROW_H,
    { a: d.mood === 'fertig' ? GREEN : d.mood === 'fehler' ? RED : color },
    `${slab(W, ROW_H, { left: false })}<g transform="translate(0 ${TILE_Y})">${
      d.mood === 'schläft'
        ? `${text(0, 22, fit(d.name, 13, w * 0.95), { size: 13, weight: 600, cls: 'a' })}${text(0, 39, fit([d.doing, d.clock].filter(Boolean).join(' · '), 12, w), { size: 12, cls: 's' })}`
        : `${text(0, 11, fit(name, 13, nameRoom), { size: 13, weight: 600, cls: 'a' })}${d.ticks === undefined ? text(w, 11, d.clock, { size: 12, cls: 'm', end: true }) : ticking(w, 11, d.ticks, { size: 12, cls: 'm', end: true })}
${text(0, 26, fit(d.doing, 12.5, w), { size: 12.5 })}
${text(0, 41, fit(rest, 11.5, w), { size: 11.5, weight: 600, cls: isBusy(d) && d.mood !== 'fragt' ? 's' : 'a' })}${note ? text(w, 41, note, { size: 11, cls: 'm', end: true }) : ''}
<rect class="tr" y="47" width="${w}" height="5" rx="2.500"/>${bar}`
    }</g>`,
  )
}

export const ITEM_H = 26

/** One step as a station: ticked off, crossed out or still open, and at its right how long it took or what a click does. */
export const itemSvg = (W: number, { title, state, right = '' }: { title: string; state: Item['state']; right?: string }, link: Link = NO_LINK): string => {
  const cy = ITEM_H / 2
  return svg(
    W,
    ITEM_H,
    { ok: GREEN, bad: RED },
    `${slab(W, ITEM_H)}${link.up ? rail(0, cy - 9) : ''}${link.down ? rail(cy + 9, ITEM_H) : ''}${station(state === 'fertig' ? 'ok' : state === 'fehler' ? 'bad' : 'to', cy)}
${text(TEXT_X, cy + 4.5, fit(title, 13, W - PAD - TEXT_X - (right ? widthOf(right, 12) + 10 : 0)), { size: 13, cls: 's' })}${right ? text(W - PAD, cy + 4.5, right, { size: 12, cls: 'm', end: true }) : ''}`,
  )
}

/** The top of a card made of pieces: its name, a few words beside it, and a number at its right. With `isOpen` a button's piece follows. */
export const headSvg = (W: number, title: string, right: string, { note = '', isOpen = false }: { note?: string; isOpen?: boolean } = {}): string =>
  svg(W, HEAD_H, { a: GREEN }, `${slab(W, HEAD_H, { top: true, right: !isOpen })}${cardHead(W - (isOpen ? 4 : PAD), title, note, right, 'a')}`)

/** Beneath the top: the bar, and the count in words where the top has no room for it. Nothing at all with neither. */
export const tallyHeight = (bar: Work['bar'], count: string): number => (bar.length ? BAR_H : 0) + (count ? 20 : 0)
/** One segment for each piece of the current task: through, failed, at work or still to come; and the same in words. */
export const tallySvg = (W: number, bar: Work['bar'], count: string): string => {
  const H = tallyHeight(bar, count)
  return svg(W, H, { ok: GREEN, bad: RED, now: HANDS_ON }, `${slab(W, H)}${bar.length ? segments(W, 0, bar) : ''}${count ? text(PAD, H - 9, fit(count, 12, W - 2 * PAD), { size: 12, cls: 's' }) : ''}`)
}

export const FOOT_H = 8
/** The lower end of a card made of pieces. */
export const footSvg = (W: number): string => svg(W, FOOT_H, {}, slab(W, FOOT_H, { bottom: true }))

const NOTE_Y = 4
export type Line = { text: string; look?: 'strong' | 'dim' | 'ok' | 'bad' | 'wait' | 'now'; most?: number }
/** What a click on a figure tells, on a tile of its own beside the line. */
export const noteSvg = (W: number, lines: Line[], link: Link = NO_LINK): { source: string; height: number } => {
  const w = W - PAD - TEXT_X
  // A little under the figure it belongs to.
  let y = NOTE_Y
  const body = lines.flatMap(({ text: s, look, most = 1 }) => {
    const size = look === 'dim' ? 11.5 : 12
    return wrap(s, size, w - 20, most).map(l => {
      y += 17
      return text(TEXT_X + 10, y + 5, l, { size, cls: { strong: 't', dim: 'm', ok: 'ok', bad: 'bad', wait: 'wait', now: 'now' }[look ?? 'strong'] })
    })
  })
  const H = y + 22
  return {
    height: H,
    source: svg(W, H, { ok: GREEN, bad: RED, wait: AMBER, now: HANDS_ON }, `${slab(W, H)}${link.down ? rail(0, H) : ''}<rect class="tr" x="${TEXT_X}" y="${NOTE_Y}" width="${w}" height="${H - 8 - NOTE_Y}" rx="8" opacity=".5"/>${body.join('')}`),
  }
}

export const PILL_H = 35
/** A button within a card: a quiet one on grey, or the main one in color, at the left or the right end. */
export const pillSvg = (W: number, label: string, look: { isMain?: boolean; isEnd?: boolean; left?: boolean; right?: boolean; link?: Link } = {}): string => {
  const { isMain = false, isEnd = false, left = true, right = true, link = NO_LINK } = look
  const w = widthOf(label, 12.5) * 1.08 + 28
  // In line with the words, or at the edge where there is no room for that.
  const x = isEnd ? W - PAD - w : !left ? 0 : TEXT_X + w + 6 > W ? PAD : TEXT_X
  return svg(
    W,
    PILL_H,
    { a: HANDS_ON },
    `${slab(W, PILL_H, { left, right })}${link.down ? rail(0, PILL_H) : ''}<rect class="${isMain ? 'a' : 'tr'}" x="${x.toFixed(1)}" y="1" width="${w.toFixed(1)}" height="28" rx="8"/>${text(x + w / 2, 19.5, label, { size: 12.5, weight: 600, cls: isMain ? 'tick-t' : 't', extra: ' text-anchor="middle"' })}`,
  )
}

/** A suggestion as a station that can be ticked. */
export const ideaSvg = (W: number, idea: { text: string; from: string; isPicked: boolean }): { source: string; height: number } => {
  const lines = wrap(idea.text, 13, W - PAD - TEXT_X, 6)
  const H = 4 + lines.length * 17 + 16 + 6
  return {
    height: H,
    source: svg(
      W,
      H,
      { ok: GREEN },
      `${slab(W, H)}${station(idea.isPicked ? 'ok' : 'to', 13)}${lines.map((l, i) => text(TEXT_X, 17.5 + i * 17, l, { size: 13, cls: idea.isPicked ? 't' : 's' })).join('')}${text(TEXT_X, 17.5 + lines.length * 17 - 1, fit(idea.from, 11.5, W - PAD - TEXT_X), { size: 11.5, cls: 'm' })}`,
    ),
  }
}

export const rowAlt = (d: Row): string =>
  [`${d.name}: ${d.doing}`, d.note, isBusy(d) && d.mood !== 'fragt' && restText(d.rest)].filter(Boolean).join('. ')
