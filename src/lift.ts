import type { Game, Point, Actor } from './game'
import { route } from './game'
import { liftStats, liftLevel } from './grounds'
import { movement } from '../data/rules.json'
import grid from '../data/building.json'

export const shaft = grid.elevatorX
export type Ride = { from: number; to: number; depart: number; end: number }
export function height(c: Ride | undefined, time: number) {
  if (!c) return 461
  return c.from + (c.to - c.from) * Math.min(1, Math.max(0, (time - c.depart) / (c.end - c.depart)))
}
export function via(start: Point, end: Point, lift?: number): Point[] {
  return lift ? [[shaft, start[1]], [shaft, end[1]], end] : route(start, end)
}
// Reserve a whole trip for a party. If the cabin is busy or too small the
// stairs stay available, even while construction or an upgrade is underway.
export function reserve(g: Game, start: Point, end: Point, size: number, speed: number, delay = 0) {
  if (!g.growth || start[1] === end[1] || !Number.isInteger((461 - start[1]) / 128) || !liftLevel(g)) return 0
  const stats = liftStats(g)
  if (stats.capacity < size || (g.cabin && g.time < g.cabin.end)) return 0
  const factor = grid.travelScale * stats.speed
  const vertical = Math.abs(start[1] - end[1]) / (speed * factor)
  const approach = Math.abs(start[0] - shaft) / speed
  const exit = Math.abs(end[0] - shaft) / speed
  const emptyTravel = Math.abs((g.cabin?.to ?? 461) - start[1]) / (speed * factor)
  let p = start,
    distance = 0
  for (const q of route(start, end)) {
    distance += Math.hypot(p[0] - q[0], p[1] - q[1])
    p = q
  }
  if (emptyTravel > approach + delay || approach + exit + vertical + grid.doorsMinutes >= distance / speed)
    return 0
  const depart = g.time + delay + approach
  g.cabin = { from: start[1], to: end[1], depart, end: depart + vertical }
  return factor
}
export function journey(g: Game, a: Actor, end: Point, stamp: string) {
  if (a.planned === stamp) return
  a.planned = stamp
  const factor = reserve(g, a.xy, end, 1, movement.staff)
  a.path = via(a.xy, end, factor).filter((p) => p[0] !== a.xy[0] || p[1] !== a.xy[1])
}
export function enter(g: Game, a: Actor, y: number) {
  const stats = liftStats(g)
  const r = {
    from: a.xy[1],
    to: y,
    depart: g.time,
    end: g.time + Math.abs(y - a.xy[1]) / (movement.staff * stats.speed * grid.travelScale),
  }
  a.riding = r
  g.cabin = r
}
