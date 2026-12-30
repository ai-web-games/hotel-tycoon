import { positions, staff } from './data'
import { timeText } from './game'
import { drawPerson, fullName, nameRandom, validPerson, type Person } from './identity'

const { hiring, pay, growth, dayNames, presets, traits } = staff
const { questions, profiles } = hiring
export const shiftNames = ['เช้า', 'บ่าย', 'ดึก']
const inRange = (n: number, max: number) => Number.isSafeInteger(n) && n >= 0 && n < max
const validDays = (days: number[]) =>
  Array.isArray(days) &&
  days.length < dayNames.length &&
  new Set(days).size === days.length &&
  days.every((d) => inRange(d, dayNames.length))
const validIndex = (n: number) => inRange(n, shiftNames.length)
if (
  ![hiring.foreignChance, hiring.friendsChance].every((n) => Number.isFinite(n) && n >= 0 && n <= 1) ||
  !Number.isSafeInteger(hiring.agencyMinutes) ||
  hiring.agencyMinutes <= 0 ||
  hiring.agencyMinutes > 1440 ||
  profiles.length < 2 ||
  !profiles.every(
    (p) =>
      validDays(p.daysOff) &&
      validIndex(p.alternate) &&
      inRange(p.experience, growth.maxLevel + 1) &&
      inRange(p.discount, pay.maximum + 1),
  ) ||
  questions.length < 2 ||
  !questions.every(
    (q) =>
      q.answers.length === traits.length && [q.label, ...q.answers].every((s) => s.trim() && !/[<>]/.test(s)),
  )
)
  throw new Error('ตรวจข้อมูลการรับสมัครใน data/staff.json')

type Terms = { shift: number; wage: number; off: number[] }
export type Candidate = {
  person: Person
  trait: number
  experience: number
  ask: number
  discount: number
  available: number[]
  requestedOff: number[]
  answers: number[]
  offer: Terms
  result?: 'agreed' | 'refused'
}
export type Vacancy = { role: number; shift: number; applicants: Candidate[]; selected?: number }

const clamp = (wage: number) => Math.max(pay.minimum, Math.min(pay.maximum, wage))
export function recruit(seed: number, role: number, shift: number): Vacancy {
  const random = nameRandom(seed)
  const applicants = profiles.map(({ experience, daysOff, alternate, discount }) => {
    const trait = Math.floor(random() * traits.length)
    const ask = clamp(positions[role].daily + experience * pay.perLevel + (trait === 2 ? pay.traitBonus : 0))
    return {
      person: drawPerson(random, hiring.foreignChance),
      trait,
      experience,
      ask,
      discount,
      available: [...new Set([shift, alternate])],
      requestedOff: [...daysOff],
      answers: [],
      offer: { shift, wage: ask, off: [...daysOff] },
    }
  })
  return { role, shift, applicants }
}

function refusal(a: Candidate) {
  const o = a.offer
  if (!a.available.includes(o.shift)) return 'ช่วงเวลานี้ทำงานไม่ได้'
  if (!validDays(o.off)) return 'ต้องมีวันทำงานอย่างน้อยหนึ่งวัน'
  if (a.requestedOff.some((d) => !o.off.includes(d))) return 'ขอหยุดวัน' + days(a.requestedOff)
  if (o.wage < a.ask - a.discount) return 'ค่าแรงยังต่ำเกินไป'
  return ''
}
export function validVacancy(v: Vacancy) {
  if (
    !v ||
    !inRange(v.role, positions.length) ||
    !v.role ||
    !validIndex(v.shift) ||
    !Array.isArray(v.applicants) ||
    v.applicants.length > 100 ||
    (v.selected !== undefined && !inRange(v.selected, v.applicants.length))
  )
    return false
  return v.applicants.every(
    (a) =>
      !!a &&
      validPerson(a.person) &&
      inRange(a.trait, traits.length) &&
      inRange(a.experience, growth.maxLevel + 1) &&
      inRange(a.ask, pay.maximum + 1) &&
      a.ask >= pay.minimum &&
      inRange(a.discount, pay.maximum + 1) &&
      Array.isArray(a.available) &&
      a.available.includes(v.shift) &&
      a.available.every(validIndex) &&
      validDays(a.requestedOff) &&
      Array.isArray(a.answers) &&
      a.answers.length <= questions.length &&
      a.answers.every((i) => inRange(i, questions.length)) &&
      !!a.offer &&
      validIndex(a.offer.shift) &&
      validDays(a.offer.off) &&
      inRange(a.offer.wage, pay.maximum + 1) &&
      a.offer.wage >= pay.minimum &&
      (a.result === undefined || (a.answers.length > 0 && a.result === (refusal(a) ? 'refused' : 'agreed'))),
  )
}
export const selected = (v: Vacancy) => (v.selected === undefined ? undefined : v.applicants[v.selected])
export const agreed = (a: Candidate) => a.answers.length > 0 && a.result === 'agreed' && !refusal(a)
export const resumes = (v: Vacancy) => 'resumes:' + v.role + ':' + v.shift
const interview = (v: Vacancy) => 'interview:' + v.selected

export function recruitmentAction(v: Vacancy, op: string, n: number): string | undefined {
  if (op === 'interview' && inRange(n, v.applicants.length)) {
    v.selected = n
    return interview(v)
  }
  const a = selected(v)
  if (!a) return
  if (op === 'decline') {
    v.applicants.splice(v.selected!, 1)
    delete v.selected
    return resumes(v)
  }
  if (op === 'quick' || (op === 'question' && inRange(n, questions.length))) {
    const asked = op === 'quick' ? [0, 1] : [n]
    a.answers = [...new Set([...a.answers, ...asked])]
    return interview(v)
  }
  if (!a.answers.length) return
  const o = a.offer
  if (op === 'negotiate') return 'negotiate'
  if (op === 'submit') {
    a.result = refusal(a) ? 'refused' : 'agreed'
    return 'negotiate'
  }
  if (op === 'offerPay' && pay.steps.includes(n)) o.wage = clamp(o.wage + n)
  else if (op === 'offerShift' && validIndex(n)) o.shift = n
  else if (op === 'offerOff' && inRange(n, dayNames.length)) {
    const off = o.off.includes(n) ? o.off.filter((d) => d !== n) : [...o.off, n].sort()
    if (validDays(off)) o.off = off
  } else if (op === 'offerReset') {
    a.offer = { shift: v.shift, wage: a.ask, off: [...a.requestedOff] }
  } else return
  delete a.result
  return 'negotiate'
}

// Use the existing mobile sheet controls for team and recruitment pages.
export const btn = (act: string, label: string, cls = 'full', disabled = false) =>
  `<button data-act="team:${act}" class="${cls}" ${disabled ? 'disabled' : ''}>${label}</button>`
export const row = (act: string, label: string, sub: string, disabled = false) =>
  btn(act, `<span>${label}<small>${sub}</small></span><i>›</i>`, 'row', disabled)
export const stat = (label: string, value: string | number) =>
  `<div class="stat">${label}<b>${value}</b></div>`
export const group = (...buttons: string[]) => '<div class="inline">' + buttons.join('') + '</div>'

const days = (off: number[]) => off.map((d) => dayNames[d]).join(' · ') || 'ไม่ระบุ'
export function shiftLabel(i: number) {
  const [from, len] = presets[i]
  return shiftNames[i] + ' ' + timeText(from) + '–' + timeText(from + len)
}
const bio = (a: Candidate) =>
  (a.experience ? 'ประสบการณ์ระดับ ' + a.experience : 'เริ่มงานครั้งแรก') +
  ' · ขอ ฿' +
  a.ask +
  '/วัน<br>สะดวกกะ' +
  a.available.map(shiftLabel).join(' และกะ') +
  '<br>วันหยุดที่ขอ · ' +
  days(a.requestedOff)
const answer = (a: Candidate, i: number) =>
  '<p><b>' +
  questions[i].label +
  '</b><br>' +
  (i === 0 ? (a.requestedOff.includes(5) ? 'ขอหยุดวันเสาร์ทุกสัปดาห์นะ ' : 'ทำงานวันเสาร์ได้ ') : '') +
  questions[i].answers[a.trait] +
  '</p>'

export function recruitmentScreen(
  v: Vacancy,
  page: string,
  branch: string,
  legacy: boolean,
): [string, string] {
  const a = selected(v)
  const heading =
    '<p>' +
    branch +
    ' · ' +
    positions[v.role].name +
    ' · กะ' +
    shiftLabel(v.shift) +
    '<br>กะละ ' +
    presets[v.shift][1] / 60 +
    ' ชั่วโมง รวมเวลาส่งเวรในค่าแรงปกติ</p>'
  const list = btn(resumes(v), 'เปรียบเทียบเรซูเม่', 'plain')
  if (!a || (page !== 'negotiate' && page !== interview(v)))
    return [
      'เรซูเม่ผู้สมัคร',
      heading +
        '<p>ดูประวัติและสัมภาษณ์ฟรี ยังไม่คิดค่าแรง</p>' +
        v.applicants
          .map((p, i) =>
            row('interview:' + i, fullName(p.person) + (p.answers.length ? ' · สัมภาษณ์แล้ว' : ''), bio(p)),
          )
          .join('') +
        (!v.applicants.length ? btn('reopen', 'เปิดรับสมัครรอบใหม่') : '') +
        btn('offer:' + v.role, 'กลับไปเลือกกะ', 'plain'),
    ]

  const person = '<h3>' + fullName(a.person) + '</h3><p>' + bio(a) + '</p>'
  if (page !== 'negotiate' || !a.answers.length)
    return [
      'สัมภาษณ์ผู้สมัคร',
      heading +
        person +
        a.answers.map((i) => answer(a, i)).join('') +
        (a.answers.length ? btn('negotiate', 'เจรจาเงื่อนไข', 'primary') : '') +
        (![0, 1].every((i) => a.answers.includes(i)) ? btn('quick', 'สัมภาษณ์แบบรวดเร็ว', 'primary') : '') +
        questions.map((q, i) => (a.answers.includes(i) ? '' : btn('question:' + i, q.label))).join('') +
        '<p>เมื่อเริ่มทำงาน ลองพูดคุยเพื่อรู้จักนิสัยและความต้องการเพิ่มเติม</p>' +
        group(list, btn('decline', 'ปฏิเสธผู้สมัคร', 'plain')),
    ]

  const o = a.offer
  const decision =
    a.result === 'refused'
      ? '<p>ยังไม่ตกลง · ' + refusal(a) + '</p>'
      : agreed(a)
        ? '<p>ผู้สมัครตกลงแล้ว · ' +
          fullName(a.person) +
          '</p>' +
          (legacy
            ? btn('contracts', 'ตรวจสัญญาเดิมก่อนจ้าง', 'primary')
            : btn('sign', 'ยืนยันจ้าง · ฿' + o.wage + '/วันทำงาน', 'primary'))
        : ''
  return [
    'เจรจาก่อนจ้าง',
    heading +
      person +
      stat('กะที่เสนอ', shiftLabel(o.shift)) +
      stat('วันหยุด', o.off.length ? days(o.off) : 'ไม่มี') +
      stat('ค่าแรงต่อวันทำงาน', '฿' + o.wage) +
      stat('รวมต่อสัปดาห์', '฿' + (dayNames.length - o.off.length) * o.wage) +
      decision +
      (!agreed(a) ? btn('submit', 'ยื่นข้อเสนอ', 'primary') : '') +
      '<h3>ปรับค่าแรง</h3>' +
      group(...pay.steps.map((n) => btn('offerPay:' + n, (n > 0 ? '+' : '') + n))) +
      '<h3>เลือกกะ</h3>' +
      group(
        ...shiftNames.map((name, i) => btn('offerShift:' + i, name, i === o.shift ? 'primary' : 'full')),
      ) +
      '<h3>แตะเพื่อเพิ่มหรือลบวันหยุด</h3>' +
      dayNames
        .map((d, i) =>
          btn(
            'offerOff:' + i,
            d + (o.off.includes(i) ? ' · หยุด' : ' · ทำงาน'),
            o.off.includes(i) ? 'primary' : 'full',
            o.off.length === dayNames.length - 1 && !o.off.includes(i),
          ),
        )
        .join('') +
      btn('offerReset', 'ใช้เงื่อนไขที่ผู้สมัครขอ') +
      group(btn(interview(v), 'กลับไปสัมภาษณ์'), btn('decline', 'ปฏิเสธผู้สมัคร', 'plain')),
  ]
}
