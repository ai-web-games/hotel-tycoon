import config from '../data/amenities.json'
import type { Game } from './game'

export const { services, lifts, premiumBudget, longStayNights } = config
export const outsiderEvery = (kind: number) => services[kind].outsiderEvery ?? config.outsiderEvery
export const segments = {
  solo: 'มาคนเดียว',
  couple: 'มาเป็นคู่',
  family: 'ครอบครัวและกลุ่มใหญ่',
  longStay: 'พักหลายคืน',
  premium: 'งบสูง',
  comfort: 'ชอบความสะดวก',
  value: 'เน้นความคุ้มค่า',
  rush: 'กำลังรีบ',
}
type Segment = keyof typeof segments
export type Benefit = {
  review: number
  price: number
  perFloor?: number
  walkIn: number
  online: number
  mix: Partial<Record<Segment, number>>
}

// A hotel's advertised amenities remain attractive outside operating hours.
// Neither fees nor live queues should change a quote as the clock advances.
export function serviceBenefit(kind: number, level = 1): Benefit {
  const base = services[kind],
    extra = config.perUpgrade,
    n = level - 1
  return n
    ? {
        ...base,
        review: base.review + n * extra.review,
        price: base.price + n * extra.price,
        walkIn: base.walkIn + n * extra.walkIn,
        online: base.online + n * extra.online,
      }
    : base
}
export function benefits(g: Game) {
  const mix: Record<Segment, number> = {
    solo: 0,
    couple: 0,
    family: 0,
    longStay: 0,
    premium: 0,
    comfort: 0,
    value: 0,
    rush: 0,
  }
  let review = 0,
    price = 0,
    walkIn = 0,
    online = 0
  const { caps } = config
  const area = g.growth && !g.office ? g.grounds : undefined
  function add(b: Benefit) {
    review = Math.min(caps.review, review + b.review)
    walkIn = Math.min(caps.walkIn, walkIn + b.walkIn)
    online = Math.min(caps.online, online + b.online)
    for (const key of Object.keys(b.mix) as Segment[]) {
      mix[key] = Math.min(caps.weight, mix[key] + b.mix[key]!)
    }
  }
  for (const v of area?.venues ?? []) {
    if (!v.enabled || area?.orders.some((o) => o.kind === v.kind)) continue
    const b = serviceBenefit(v.kind, v.level)
    add(b)
    price += b.price
  }
  const lift = lifts[(area?.lift ?? 0) - 1]
  if (lift) add(lift)
  const priceAt = (floor: number) => {
    const extra = lift ? Math.min(lift.price, Math.max(0, floor - 1) * lift.perFloor) : 0
    return Math.min(caps.price, price + extra)
  }
  return { review: review / 100, priceAt, walkIn, online, mix }
}

export type Mix = ReturnType<typeof benefits>['mix']
