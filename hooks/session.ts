// Facts about this session on one card: the model, how long it has run, how full the context is, what it has cost,
// and which tools were called. Counted while this mod is loaded.
import type { Usage } from '../types'
import { HEAD_H, PAD, cardHead, fit, modelName, nameOf, slab, svg, text, time } from './draw'
import { tr } from './lang'

const LINE_H = 18
const TOP = 4

/** The card as a drawing, its height, and the same in words. */
export const sessionCard = (W: number, u: Usage, tools: Record<string, number>, agents: number, now: number): { source: string; height: number; alt: string } => {
  const total = Object.values(tools).reduce((n, x) => n + x, 0)
  const top = Object.entries(tools).sort((a, b) => b[1] - a[1]).slice(0, TOP)
  const facts: [string, string][] = []
  if (u.model) facts.push([tr('Model', 'Modell'), modelName(u.model)])
  if (u.startedAt !== undefined && now > u.startedAt) facts.push([tr('Running for', 'Läuft seit'), time(now - u.startedAt)])
  if (u.contextPercent !== undefined) facts.push([tr('Context used', 'Kontext belegt'), `${Math.round(u.contextPercent)}%`])
  if (u.usd !== undefined) facts.push([tr('Estimated cost', 'Geschätzte Kosten'), `$${u.usd.toFixed(2)}`])
  facts.push([tr('Tool calls', 'Tool-Aufrufe'), String(total)])
  facts.push([tr('Agents started', 'Gestartete Agenten'), String(agents)])
  if (top.length) facts.push([tr('Most used', 'Meist genutzt'), top.map(([tool, n]) => `${nameOf(tool)} ${n}`).join(' · ')])
  const height = HEAD_H + facts.length * LINE_H + 10
  const title = tr('This session', 'Diese Sitzung')
  const body = facts
    .map(([label, value], i) => {
      const y = HEAD_H + 12 + i * LINE_H
      return `${text(PAD, y, label, { size: 12, cls: 's' })}${text(W - PAD, y, fit(value, 12.5, W - 2 * PAD - 80), { size: 12.5, end: true })}`
    })
    .join('')
  return {
    height,
    source: svg(W, height, {}, `${slab(W, height, { top: true, bottom: true })}${cardHead(W - PAD - 16, title, '', '', '')}${body}`),
    alt: `${title}. ${facts.map(f => f.join(': ')).join('. ')}`,
  }
}
