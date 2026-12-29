import names from '../data/names.json'
import { faces, staff } from './data'

export type Person = {
  first: string
  last: string
  nickname?: string
  origin: 'th' | 'west'
}
export type Relation = 'solo' | 'couple' | 'family' | 'friends'
type Party = { face: number; people?: number; names?: Person[]; relation?: Relation }

const validPart = (s: unknown) =>
  typeof s === 'string' && s.length <= 48 && /^[\p{L}\p{M}][\p{L}\p{M} '.-]*$/u.test(s)
export function validPerson(value: unknown): value is Person {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const p = value as Person
  return (p.origin === 'th' || p.origin === 'west') &&
    validPart(p.first) && validPart(p.last) && (p.nickname === undefined || validPart(p.nickname))
}
for (const origin of Object.values(names))
  for (const pool of Object.values(origin))
    if (new Set(pool).size < 100 || !pool.every(validPart))
      throw new Error('ตรวจรายชื่อใน data/names.json')

// The arrival RNG and the portrait index must never decide one another's next result.
export function nameRandom(seed: number) {
  let n = seed >>> 0
  return () => {
    n = (n + 0x6d2b79f5) >>> 0
    let x = Math.imul(n ^ (n >>> 15), 1 | n)
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

export function drawPerson(random: () => number, foreignChance: number, family?: Person): Person {
  const origin = family?.origin ?? (random() < foreignChance ? 'west' : 'th')
  const pool = names[origin]
  const pick = (values: string[]) => values[Math.floor(random() * values.length)]
  return { origin, first: pick(random() < 0.5 ? pool.male : pool.female), last: family?.last ?? pick(pool.last) }
}

export const fullName = (p: Person) => p.first + ' ' + p.last + (p.nickname ? ' (' + p.nickname + ')' : '')
export function guestName(v: Party, index = 0): string {
  const p = v.names?.[index]
  return p && validPerson(p) ? fullName(p) : (faces[v.face]?.name ?? 'แขก')
}

export function ensureNames(v: Party, seed: number, foreignChance: number, legacy = false): void {
  const random = nameRandom(seed)
  const count = v.people ?? 1
  v.relation ??= count === 1 ? 'solo'
    : !legacy && random() < staff.hiring.friendsChance ? 'friends'
    : count === 2 ? 'couple' : 'family'
  const party = (v.names ??= [])
  while (party.length < count) {
    const family = v.relation === 'family' ? party[0] : undefined
    let p: Person
    do {
      p = drawPerson(random, foreignChance, family)
    } while (party.some((other) => other.first === p.first || (!family && other.last === p.last)))
    if (!party.length && legacy) p.nickname = faces[v.face]?.name
    party.push(p)
  }
}
