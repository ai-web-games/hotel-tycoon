import type { Game, Room, Point } from './game'
import type { Layout } from './world'
import grid from '../data/building.json'

export const slab = (r: Room) => r.build?.layout ?? r.layout
export const level = (n: number) => Math.floor(n / 100)
export const baseline = (f: number) => 461 - 128 * (f - 1)
export const left = (slot: number) => 20 + (slot - 1) * 48
export function bounds(r: Room) {
  const plan = slab(r)
  const x = left(plan?.slot ?? 1),
    width = (plan?.span ?? 1) * 48
  return { x, width, center: x + width / 2, y: baseline(level(r.no)) }
}
export function target(g: Game, n: number, off = 0): Point {
  const r = g.rooms.find((o) => o.no === n)
  if (!r) return [196, 461]
  const b = bounds(r)
  return [b.center + Math.min(b.width * 0.25, 14) * off, b.y]
}
export function fits(g: Game, f: number, slot: number, span: number, ignore = 0) {
  if (
    !Number.isInteger(f) ||
    f < 2 ||
    !Number.isInteger(slot) ||
    slot < 1 ||
    !grid.widths.includes(span) ||
    slot + span - 1 > grid.cells
  )
    return false
  return !g.rooms.some((r) => {
    if (r.no === ignore || level(r.no) !== f) return false
    const l = slab(r)
    return l?.type !== 6 && slot < (l?.slot ?? 1) + (l?.span ?? 1) && slot + span > (l?.slot ?? 1)
  })
}
export function validRoom(g: Game, r: Room, limit: number) {
  const f = level(r.no),
    l = slab(r)
  if (!l || f < 2 || f > limit || r.no % 100 < 1 || r.no % 100 > grid.cells) return false
  const valid = (p: Layout) => p.type === 6 || (p.type < 3 && fits(g, f, p.slot!, p.span!, r.no))
  return valid(l) && (!r.layout || valid(r.layout))
}
export function roomNo(g: Game, f: number) {
  const blank = g.rooms.find((r) => level(r.no) === f && !r.build && r.layout?.type === 6)
  if (blank) return blank.no
  for (let i = 1; i <= grid.cells; i++) if (!g.rooms.some((r) => r.no === 100 * f + i)) return 100 * f + i
  return 0
}
export function lightEdit(old: Room | undefined, l: Layout) {
  const before = old?.layout
  if (!l.span || !before || before.type !== l.type || before.span !== l.span) return false
  const heavy = (p: Layout) =>
    p.items
      .filter((i) => !grid.small.includes(i.kind))
      .map((i) => i.kind)
      .sort()
      .join(',')
  return heavy(l) === heavy(before)
}
