import { dialogue as lines } from '../data/scene.json'
import type { Layer } from './layers'
import type { Point } from './game'
export type Pair = {
  topic: 'desk' | 'guests' | 'team' | 'roof'
  seed: number
  since: number
  speakers: [Point, Point]
}

// Select speech from the simulation clock. Looking at another floor, pausing or
// reloading a save never consumes random numbers or raises a decision.
export function dialogue(time: number, pairs: Pair[]): Layer | undefined {
  const cycle = lines.lineMinutes * 2 + lines.gapMinutes
  for (const { topic, seed, since, speakers } of pairs) {
    const age = time - since
    if (age < 0) continue
    const interval = Math.floor(age / cycle)
    const who = Math.floor((age % cycle) / lines.lineMinutes)
    if (who > 1) continue
    const choices = lines[topic]
    const text = choices[(seed + interval) % choices.length][who]
    const [x, y] = speakers[who]
    const w = Math.max(
      83,
      Math.round(text.replace(/[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/g, '').length * 7.7) + 20,
    )
    const left = Math.round(Math.max(topic === 'desk' ? 168 : 12, Math.min(x - w / 2, 375 - w)))
    const tail = Math.max(10, Math.min(w - 10, x - left))
    const fill = who ? '#fff8db' : '#e6fff4'
    return {
      key: 'conversation',
      transform: 'translate(' + left + ' ' + Math.round(y - (topic === 'desk' ? 96 : 78)) + ')',
      art: `<g class="speech" pointer-events="none"><rect y="2" width="${w}" height="27" rx="12" fill="#56321944"/><rect width="${w}" height="27" rx="12" fill="${fill}" stroke="#945e3a"/><path d="M${tail - 6} 25L${x - left} 34L${tail + 6} 25" fill="${fill}" stroke="#945e3a" stroke-linejoin="round"/><text x="${w / 2}" y="18" fill="#134b46" font-size="12.5" font-weight="700" text-anchor="middle">${text}</text></g>`,
    }
  }
}
