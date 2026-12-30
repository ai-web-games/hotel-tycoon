// Vite bundles these same tables into the offline HTML. No fetch is required.
import calendar from '../data/calendar.json'
import business from '../data/business.json'
import names from '../data/names.json'
import rules from '../data/rules.json'
import catalog from '../data/catalog.json'
import guests from '../data/guests.json'
import staff from '../data/staff.json'
import economy from '../data/economy.json'
import market from '../data/market.json'
import amenities from '../data/amenities.json'
import { segments } from './amenities'
import grounds from '../data/grounds.json'
import scene from '../data/scene.json'
import building from '../data/building.json'
import goalData from '../data/goals.json'

function check(ok: unknown, label: string): asserts ok {
  if (!ok) throw new Error('ตรวจข้อมูลเกมอีกครั้ง · ' + label)
}
const labelOK = (s: string) => typeof s === 'string' && !!s.trim() && !/[<>]/.test(s)
const nonnegative = (n: number) => Number.isSafeInteger(n) && n >= 0
export const positive = (n: number) => nonnegative(n) && n > 0
function indexed<T extends { id: number; name: string }>(data: T[], minimum: number, label: string) {
  const items = data.slice().sort((a, b) => a.id - b.id)
  check(items.length >= minimum && items.every((v, i) => v.id === i && labelOK(v.name)), label)
  return items
}

const tables = { catalog, guests, staff, economy, goalData, rules }

// These are save-format safety bounds, not construction, hiring or occupancy policy.
// The active caps can be lowered without dropping a floor or splitting up an existing stay.
export const formatLimits = {
  floors: 99,
  guests: 8,
  branches: 100,
  staff: 99,
  rate: 9999,
  taskMinutes: 1440,
  history: 1000,
  speed: 64,
}
const inRange = (n: number, min: number, max: number) => Number.isSafeInteger(n) && n >= min && n <= max
const ratio = (n: number) => Number.isFinite(n) && n > 0 && n <= 1
function fields(obj: object, label: string, names: string, valid: (n: number) => boolean = positive) {
  for (const key of names.split(' ')) check(valid((obj as Record<string, number>)?.[key]), label + '.' + key)
}
function validateSettings({ rules, economy: e, guests: g, staff: t }: typeof tables) {
  const { limits: l, clock: c, start, showcase, owner, service, policies: p } = rules
  check(inRange(l.maxFloors, 3, formatLimits.floors), 'rules.limits.maxFloors')
  check(inRange(l.maxGuestsPerRoom, 1, formatLimits.guests), 'rules.limits.maxGuestsPerRoom')
  check(inRange(l.maxBranches, 1, formatLimits.branches), 'rules.limits.maxBranches')
  check(inRange(l.maxStaffPerBranch, 1, formatLimits.staff), 'rules.limits.maxStaffPerBranch')
  check(inRange(l.maxCleanersPerRoom, 1, formatLimits.staff + 1), 'rules.limits.maxCleanersPerRoom')
  fields(l, 'rules.limits', 'maxBudget maxReorder maxRestock maxLinenReserve')
  check(
    typeof start.autoHelp === 'boolean' &&
      [p.autoBuy, p.autoWash, p.autoRepair].every((v) => typeof v === 'boolean'),
    'rules · นโยบายอัตโนมัติ',
  )
  check(
    p.reorder <= l.maxReorder &&
      p.fill <= l.maxRestock &&
      p.reserve <= l.maxLinenReserve &&
      [p.branchBudget, p.purchasingBudget, p.repairBudget, p.laundryBudget].every((n) => n <= l.maxBudget),
    'rules.policies · วงเงินและคลัง',
  )
  check(
    inRange(service.linenPerRoom, 1, l.maxLinenReserve) && inRange(service.kitsPerRoom, 1, l.maxRestock),
    'rules.service · จำนวนของที่ใช้ต่อห้อง',
  )
  check(inRange(l.saveSlots, 1, 30), 'rules.limits.saveSlots')
  const display = rules.display
  check(
    inRange(display.normalIntervalMs, 16, 250) &&
      inRange(display.saverIntervalMs, display.normalIntervalMs, 250) &&
      inRange(display.poseIntervalMs, display.saverIntervalMs, 1000),
    'rules.display',
  )
  check(
    inRange(c.dayStartHour, 0, 23) &&
      inRange(c.minutesPerSecond, 1, 120) &&
      positive(c.summaryDay) &&
      positive(c.autosaveSeconds),
    'rules.clock',
  )
  check(
    c.speeds[0] === 1 &&
      c.speeds.every((n, i) => inRange(n, 1, formatLimits.speed) && (!i || n > c.speeds[i - 1])),
    'rules.clock.speeds',
  )
  check(
    inRange(c.sunsetMinute, 0, 1439) &&
      inRange(c.nightMinute, c.sunsetMinute, 1439) &&
      inRange(c.checkoutMinute, 0, 1439),
    'rules.clock · นาทีของวัน',
  )
  check(
    inRange(rules.clock.contractorStart, 0, 23) &&
      inRange(rules.clock.contractorEnd, rules.clock.contractorStart + 1, 24),
    'rules.clock.contractor',
  )
  fields(g.sleep, 'guests.sleep', 'bedStart riseStart window bedStep riseStep')
  check(
    g.sleep.bedStart + 2 * g.sleep.window <= 1440 &&
      g.sleep.riseStart + 2 * g.sleep.window < g.sleep.bedStart,
    'guests.sleep windows',
  )
  fields(start, 'rules.start', 'linen dirtyLinen kits nextWalk', nonnegative)
  check(
    labelOK(start.hotelName) &&
      start.hotelName.length <= 24 &&
      inRange(start.seed, 0, 4294967295) &&
      inRange(start.energy, 0, 100) &&
      inRange(start.cleaningProgress, 0, 100),
    'rules.start',
  )
  fields(showcase, 'rules.showcase', 'nextWalk nextBooking rate')
  check(
    showcase.bedConditions.every((n) => inRange(n, 0, 100)) && inRange(showcase.rate, 1, formatLimits.rate),
    'rules.showcase',
  )
  fields(rules.history, 'rules.history', 'ledger stays bookingUpdates events employee', (n) =>
    inRange(n, 1, formatLimits.history),
  )
  fields(
    rules.movement,
    'rules.movement',
    'staff guest guestWithBag contractor',
    (n) => Number.isFinite(n) && n > 0,
  )
  fields(
    owner,
    'rules.owner',
    'restMinutes deskRecovery counterSleep guestBed privateBed upgradedBed workFatigue slowBelow minEfficiency',
    (n) => Number.isFinite(n) && n > 0,
  )
  check(
    nonnegative(owner.restBuffer) &&
      inRange(owner.restMinutes, 1, formatLimits.taskMinutes) &&
      ratio(owner.minEfficiency),
    'rules.owner',
  )
  fields(
    service,
    'rules.service',
    'checkInMinutes repairMinutes scanMinutes urgentWithin inHouseWashMinutes outsourcedWashMinutes washLoad laundryForecastMinutes',
  )
  check(
    service.checkInMinutes <= formatLimits.taskMinutes &&
      service.cleaningMinutes.length === 5 &&
      service.cleaningMinutes.every(positive) &&
      service.cleaningMinutes.reduce((a, b) => a + b, 0) <= formatLimits.taskMinutes,
    'rules.service · เวลางาน',
  )
  fields(
    p,
    'rules.policies',
    'reorder fill reserve repairBelow repairBudget purchasingBudget laundryBudget nightStartHour nightEndHour night wake fullPolicy branchBudget',
    nonnegative,
  )
  check(
    p.fill > p.reorder &&
      p.repairBelow <= 100 &&
      p.nightStartHour < 24 &&
      p.nightEndHour < 24 &&
      p.nightStartHour !== p.nightEndHour &&
      p.alerts.length === 3 &&
      [p.night, p.wake, p.fullPolicy, ...p.alerts].every((i) => inRange(i, 0, 2)),
    'rules.policies',
  )
  fields(
    e,
    'economy',
    'initialCash showcaseCash computer renovation renovationIncrease renovationMinutes additionalCrew floor halfRoom wholeRoom refit newFloorMinutes newRoomMinutes refitMinutes branch travelMinutes tools purchasingSystem serviceKit kitPackSize outsourcedWash inHouseWash lowStock minRate maxRate defaultRate roomBase floorBonus floorBonusCap wideBonus rateRounding valuePerRoomRate baseStars bahtPerStar comfortBonus bargainMargin qualityPrice',
  )
  fields(e, 'economy', 'furnitureWeight repairRatio ownerRepairRatio resaleRatio', ratio)
  fields(e, 'economy', 'rushedWear cheapWear', (n) => Number.isFinite(n) && n > 0)
  check(e.travelMinutes <= 1440, 'economy.travelMinutes')
  check(
    e.baseStars <= 5 &&
      e.minRate <= e.maxRate &&
      e.maxRate <= formatLimits.rate &&
      e.defaultRate <= formatLimits.rate,
    'economy · ช่วงราคาและดาว',
  )
  const a = g.arrivals,
    o = g.outing,
    r = g.routine
  fields(
    a,
    'guests.arrivals',
    'walkInLimit onlineLimit walkInInterval walkInVariation walkInCutoff nextDayFirst nightRetry nightFirst branchFirst onlineFirst onlineInterval maxAdvanceDays defaultCheckIn firstSlot slotCount slotMinutes readyWaitMin readyWaitMax reofferWait',
    nonnegative,
  )
  fields(
    a,
    'guests.arrivals',
    'walkInLimit onlineLimit walkInInterval onlineInterval nightRetry maxAdvanceDays slotCount slotMinutes',
  )
  check(
    a.readyWaitMin <= a.readyWaitMax &&
      a.firstSlot + (a.slotCount - 1) * a.slotMinutes < 1440 &&
      a.defaultCheckIn < 1440 &&
      a.walkInCutoff < 1440 &&
      a.nextDayFirst < 1440,
    'guests.arrivals · เวลา',
  )
  check(
    inRange(g.first.face, 0, g.names.length - 1) &&
      inRange(g.first.kind, 0, g.personalities.length - 1) &&
      positive(g.first.budget) &&
      inRange(g.first.nights, 1, 30),
    'guests.first',
  )
  const weights = (w: number[], max: number) =>
    w.length > 0 && w.length <= max && w.every(nonnegative) && w.some(positive)
  check(
    weights(g.partyWeights, formatLimits.guests) &&
      g.partyWeights.slice(0, l.maxGuestsPerRoom).some(positive),
    'guests.partyWeights',
  )
  check(weights(g.stayWeights, 30), 'guests.stayWeights')
  fields(
    o,
    'guests.outing',
    'firstDeparture departureStep afterCheckIn lastDeparture latestReturn visitMinutes visitStep',
    nonnegative,
  )
  check(
    o.firstDeparture <= o.lastDeparture && o.lastDeparture < o.latestReturn && o.latestReturn < 1440,
    'guests.outing · เวลา',
  )
  for (const [size, plans] of [
    [2, o.couplePlans],
    [3, o.familyPlans],
  ] as const)
    check(
      plans.length > 0 &&
        plans.every(
          (plan) =>
            new Set(plan).size === plan.length &&
            plan.every((i) => inRange(i, 0, size - 1)) &&
            plan.some((i) => i < 2) &&
            (size === 2 || plan.includes(0) !== plan.includes(1) || plan.length === 3),
        ),
      'guests.outing · เด็กต้องอยู่กับผู้ใหญ่',
    )
  fields(
    r,
    'guests.routine',
    'transitionMinutes windowMinutes walkMinutes returnMinutes activityMinutes paceLevels paceStep',
  )
  check(
    [r.adults, r.children].every(
      (plan) =>
        plan.length &&
        plan.every((item) => ['photo', 'tea', 'read', 'stretch', 'phone', 'play', 'window'].includes(item)),
    ),
    'guests.routine · กิจกรรม',
  )
  const { defaults: d, controls, shifts: h, pay, growth, wellbeing, morale } = t
  fields(
    h,
    'staff.shifts',
    'breakMinutes breakStep minShift helpStep maxHelpMinutes reliefMinutes scheduleDays advanceDays',
  )
  check(
    h.scheduleDays <= h.advanceDays + 1 &&
      h.scheduleDays <= 31 &&
      h.breakMinutes <= 1440 &&
      Number.isFinite(h.otMultiplier) &&
      h.otMultiplier > 0,
    'staff.shifts',
  )
  fields(
    d,
    'staff.defaults',
    'maxOT budget energy stress delay replace helpMinutes trust happiness',
    nonnegative,
  )
  check(
    d.post.length === t.roles.length &&
      d.post.every((v) => typeof v === 'boolean') &&
      d.helpMinutes <= h.maxHelpMinutes &&
      d.happiness <= 100 &&
      d.trust <= 100,
    'staff.defaults',
  )
  for (const key of ['maxOT', 'budget', 'energy', 'stress', 'delay', 'replace'] as const) {
    const values = controls[key]
    check(
      values.includes(d[key]) &&
        values.every((v) =>
          inRange(v, 0, key === 'energy' || key === 'stress' ? 100 : key === 'replace' ? 2 : 1e9),
        ),
      'staff.controls.' + key,
    )
  }
  fields(
    pay,
    'staff.pay',
    'minimum maximum offerBelow offerAbove perLevel traitBonus promotion raise bonus sofa tv course',
  )
  check(
    pay.minimum <= pay.maximum &&
      [pay.steps, h.adjustments].every((steps) => steps.length && steps.every(Number.isSafeInteger)),
    'staff.pay · การปรับค่า',
  )
  fields(
    growth,
    'staff.growth',
    'maxLevel xpPerLevel specializeLevel trainingXP teachingXP workXP managementXP',
  )
  fields(growth, 'staff.growth', 'perLevel speedBonus leadBonus staminaFactor', ratio)
  check(growth.specializeLevel <= growth.maxLevel, 'staff.growth.specializeLevel')
  fields(
    wellbeing,
    'staff.wellbeing',
    'criticalEnergy criticalStress slowEnergy slowStress tiredFactor sofaRecovery breakRecovery offDutyRecovery tvRelief breakRelief offDutyRelief workFatigue idleFatigue otStress helpStress workStress idleStress',
    (n) => Number.isFinite(n) && n >= 0 && n <= 100,
  )
  check(ratio(wellbeing.tiredFactor), 'staff.wellbeing.tiredFactor')
  fields(
    morale,
    'staff.morale',
    'excessHelp excessOT excessStress lowPay fairPay dayOff noDayOff overload sensitiveOverload unhappyBelow bonusTrust minTrust recoveryFloor agreementGain listen fairPraise otherPraise unfairWarning fairWarning stressedAbove happyAt',
    Number.isSafeInteger,
  )
  check(
    morale.riskDays.length === 4 &&
      morale.riskDays.every((n, i) => positive(n) && (!i || n > morale.riskDays[i - 1])),
    'staff.morale.riskDays',
  )
}

export function readTables(source: typeof tables) {
  validateSettings(source)
  const { catalog, guests, staff, goalData } = source
  const items = indexed(catalog.furniture, 9, 'catalog.furniture')
  const categories = indexed(catalog.rooms, 7, 'catalog.rooms')
  const positions = indexed(staff.roles, 5, 'staff.roles')
  const faces = indexed(guests.names, 12, 'guests.names')
  const personalities = indexed(guests.personalities, 4, 'guests.personalities')
  const goals = indexed(goalData, 8, 'goals')
  check(
    items.every((i) => positive(i.price) && nonnegative(i.seats)),
    'catalog.furniture · ราคาหรือจำนวนที่นอน',
  )
  check(
    categories.every(
      (r) =>
        nonnegative(r.minCondition) &&
        r.minCondition <= 100 &&
        r.furniture.length <= 5 &&
        r.furniture.every((id) => nonnegative(id) && !!items[id]),
    ),
    'catalog.rooms · สภาพหรือรหัสเฟอร์นิเจอร์',
  )
  check(
    catalog.starterRooms.map((r) => r.no).join(',') === '201,301,302' &&
      catalog.starterRooms.every(
        (r) => positive(r.rate) && r.rate <= formatLimits.rate && labelOK(r.upgrade),
      ),
    'catalog.starterRooms',
  )
  for (const [size, slots] of [
    [12, catalog.layoutPositions.half],
    [18, catalog.layoutPositions.whole],
  ] as const) {
    check(
      slots.length === 5 &&
        slots.every((i) => inRange(i, 0, size - 1)) &&
        new Set(slots).size === slots.length,
      'catalog.layoutPositions',
    )
  }
  check(
    catalog.starterFurniture.every((i) => !!items[i.kind] && inRange(i.pos, 0, 11)) &&
      new Set(catalog.starterFurniture.map((i) => i.pos)).size === catalog.starterFurniture.length,
    'catalog.starterFurniture',
  )
  check(catalog.chores.length === 5 && catalog.chores.every(labelOK), 'catalog.chores')
  check(
    positions.length === 5 &&
      positions.every((p) => p.id === 0 || (positive(p.daily) && positive(p.hourly))) &&
      [positions[1], positions[2]].every((p) => positive(p.legacyHire!) && positive(p.legacyWage!)),
    'staff.roles',
  )
  check(
    staff.presets.length === 4 &&
      staff.presets.every((shift, i) => {
        const [start, len, pause] = shift
        return (
          shift.length === 3 &&
          inRange(start, -60, 1440) &&
          inRange(len, 0, 1440) &&
          (start >= 0 || start + len > 0) &&
          start + len <= 1440 &&
          (i === 3 ? len === 0 : len >= staff.shifts.minShift) &&
          (pause === -1 || (nonnegative(pause) && pause + staff.shifts.breakMinutes <= len))
        )
      }),
    'staff.presets',
  )
  check(
    staff.names.length >= 2 &&
      staff.needs.length === 3 &&
      staff.traits.length === 3 &&
      staff.skills.length === 5 &&
      staff.specialties.length === 3 &&
      staff.dayNames.length === 7 &&
      [staff.names, staff.needs, staff.traits, staff.skills, staff.specialties, staff.dayNames].every(
        (values) => values.every(labelOK),
      ),
    'staff · ชื่อและบุคลิก',
  )
  check(goals.length === 8 && goals.every((g) => positive(g.target) && positive(g.reward)), 'goals')
  check(
    guests.destinations.length > 0 &&
      guests.destinations.every(labelOK) &&
      [guests.bedtimes, guests.wakeTimes].every(
        (times) =>
          times.length > 0 &&
          guests.bedtimes.length === guests.wakeTimes.length &&
          times.every((t) => nonnegative(t) && t < 1440),
      ) &&
      personalities.length === 4 &&
      personalities.every(
        (v) =>
          positive(v.patience) &&
          typeof v.flexible === 'boolean' &&
          inRange(v.extraBudgetPct, 0, 100) &&
          inRange(v.extraValuePct, 0, 100),
      ) &&
      nonnegative(guests.maxRescheduleDays) &&
      [
        guests.confirmedWait,
        guests.requestTimeout,
        guests.walkInTimeout,
        guests.baseBudget,
        guests.budgetStep,
        guests.budgetLevels,
      ].every(positive),
    'guests',
  )
  return { items, categories, positions, faces, personalities, goals }
}

export const { items, categories, positions, faces, personalities, goals } = readTables(tables)
export { catalog, guests, staff, economy, rules }

// Validate the optional policy tables at the same entry point as the base game.
export function validateManagement(c = calendar, b = business, pools = names) {
  for (const origin of ['th', 'west'] as const)
    for (const group of ['male', 'female', 'last'] as const) {
      const values = pools[origin][group]
      check(
        values.length >= 100 && new Set(values).size === values.length && values.every(labelOK),
        'names.' + origin + '.' + group,
      )
    }
  const md = (n: number) =>
    positive(n) &&
    n % 100 > 0 &&
    n % 100 <= new Date(Date.UTC(2028, Math.floor(n / 100), 0)).getUTCDate() &&
    inRange(Math.floor(n / 100), 1, 12)
  check(
    c.locations.length > 0 &&
      c.locations.every(
        (l) =>
          labelOK(l.name) &&
          [...l.high, ...l.low].every((m) => inRange(m, 1, 12)) &&
          !l.low.some((n) => l.high.includes(n)) &&
          l.festivals.every((f) => labelOK(f.name) && md(f.from) && md(f.to)),
      ),
    'calendar.locations',
  )
  for (const k of ['high', 'low', 'normal', 'festival'] as const) {
    const s = c.seasons[k]
    check(
      labelOK(s?.name) && s.foreign >= 0 && s.foreign <= 1 && inRange(s.extraNights, 0, 29),
      'calendar.seasons.' + k,
    )
    fields(s, 'calendar.' + k, 'demand budget rate advance', (n) => Number.isFinite(n) && n > 0)
  }
  check(
    c.lateDiscounts.includes(0) &&
      c.lateDiscounts.every((n) => inRange(n, 0, 99)) &&
      c.lateCheckoutHours.length > 0 &&
      c.lateCheckoutHours.every((n) => inRange(n, 6, 23)) &&
      c.repeatChance >= 0 &&
      c.repeatChance <= 1 &&
      positive(c.maxSaveBytes),
    'calendar.late',
  )
  check(
    b.facilities.length === 3 &&
      [3, 4, 5].every((n) =>
        b.facilities.some(
          (f) =>
            f.type === n && labelOK(f.name) && labelOK(f.benefit) && positive(f.cost) && positive(f.upgrade),
        ),
      ),
    'business.facilities',
  )
  check(
    b.leaveOffers.includes(100) &&
      b.leaveOffers.every((n) => inRange(n, 0, 100)) &&
      inRange(b.minimumLeave, 0, 100),
    'business.leaveOffers',
  )
  fields(b, 'business', 'washFactor', ratio)
  fields(
    b,
    'business',
    'breakBoost loanInterest compensationPerNight moveAcceptance',
    (n) => n >= 0 && n <= 1,
  )
  fields(
    b,
    'business',
    'maintenancePerFloor reputationLoss severanceDays officeShiftMinutes officeShiftPay repayDays reopenReserve',
  )
  fields(
    b.valuation,
    'business.valuation',
    'building floor furnished wide profitDays profitFactor occupiedBonus starValue repeatValue supplyValue',
  )
  check(ratio(b.valuation.depreciation), 'business.valuation.depreciation')
}
validateManagement()

export function validateGrowth(grid = building, area = grounds, company = market, perks = amenities) {
  const { dialogue, terrace, street } = scene
  fields(dialogue, 'scene.dialogue', 'lineMinutes gapMinutes')
  for (const pairs of [dialogue.desk, dialogue.team, dialogue.guests, dialogue.roof])
    check(
      pairs.length > 0 && pairs.every((pair) => pair.length === 2 && pair.every(labelOK)),
      'scene.dialogue',
    )
  fields(terrace, 'scene.terrace', 'scanMinutes activityMinutes breakMinutes')
  check(
    terrace.openHour >= 6 &&
      terrace.closeHour <= 24 &&
      terrace.openHour < terrace.closeHour &&
      terrace.activities.length > 0 &&
      terrace.activities.every((a) => ['tea', 'read', 'photo', 'stretch', 'window'].includes(a)),
    'scene.terrace',
  )
  fields(street, 'scene.street', 'approach boarding driveAway')
  check(inRange(street.taxiPercent, 0, 100) && street.pedestrianStartX < 0, 'scene.street')
  check(grid.stairsX > 260 && grid.stairsX < 350, 'building.stairsX')
  // Five positions are encoded by both the scene and schema 4.
  check(grid.cells === 5 && grid.widths.join() === '1,2,3,5', 'building.widths')
  check(
    grid.widths.every(
      (w) =>
        positive(grid.prices[w]) &&
        Number.isFinite(grid.rates[w]) &&
        inRange(grid.beds[w], 1, formatLimits.guests),
    ),
    'building.beds',
  )
  check(
    grid.partyWeights.length >= Math.max(...grid.beds) && grid.partyWeights.every(positive),
    'building.partyWeights',
  )
  check(
    grid.elevatorX > 350 && grid.elevatorX < 390 && grid.travelScale > 0 && grid.doorsMinutes >= 0,
    'building.elevatorX',
  )
  check(
    area.lifts.length === 3 &&
      area.lifts.every(
        (l) =>
          positive(l.capacity) &&
          positive(l.price) &&
          positive(l.minutes) &&
          l.speed > 0 &&
          nonnegative(l.upkeep),
      ),
    'grounds.lifts',
  )
  check(
    area.services.length === 7 &&
      area.services.every(
        (s) =>
          labelOK(s.title) &&
          positive(s.price) &&
          positive(s.minutes) &&
          positive(s.capacity) &&
          positive(s.duration) &&
          inRange(s.level, 1, 3) &&
          s.roles.every((r) => !!area.roles[r]) &&
          inRange(s.fee, 0, area.maxPrice),
      ),
    'grounds.services',
  )
  const percent = (v: number) => inRange(v, 0, 100)
  check(
    area.shifts.length === 2 &&
      area.shifts.every((t) => inRange(t, 0, 23)) &&
      area.shifts[1] - area.shifts[0] === 12 &&
      area.shiftHours === 13,
    'grounds.shifts',
  )
  check(
    area.upgrades.length > 0 &&
      area.upgrades.every(
        (u, i) =>
          positive(u.minutes) &&
          positive(u.costPercent) &&
          u.addedCapacity > (area.upgrades[i - 1]?.addedCapacity ?? 0) &&
          u.speedPercent > (area.upgrades[i - 1]?.speedPercent ?? 100),
      ),
    'grounds.upgrades',
  )
  fields(area.demolition, 'grounds.demolition', 'minutes costPercent')
  fields(perks.perUpgrade, 'amenities.perUpgrade', 'review price walkIn online', percent)
  fields(perks.caps, 'amenities.caps', 'review price walkIn online', percent)
  fields(perks.caps, 'amenities.caps', 'weight', positive)
  fields(perks, 'amenities', 'outsiderEvery premiumBudget longStayNights')
  check(
    perks.services.length === area.services.length &&
      perks.services.every(
        (s, i) => s.kind === i && (s.outsiderEvery === undefined || positive(s.outsiderEvery)),
      ),
    'amenities.services',
  )
  check(
    perks.lifts.length === area.lifts.length &&
      perks.lifts.every((l, i) => l.level === i + 1 && percent(l.perFloor)),
    'amenities.lifts',
  )
  for (const b of [...perks.services, ...perks.lifts]) {
    fields(b, 'amenities', 'review price walkIn online', percent)
    check(
      b.mix &&
        Object.keys(b.mix).length > 0 &&
        Object.entries(b.mix).every(([key, n]) => Object.hasOwn(segments, key) && nonnegative(n)),
      'amenities.mix',
    )
  }
  check(
    positive(company.rotationDays) && company.tiers.length === 3 && company.tiers.every((t) => t.length),
    'market.tiers',
  )
  check(
    company.levels.length === 3 &&
      company.levels.every((l) => positive(l.funds) && company.tiers[0].every((o) => o.price <= l.funds)),
    'market.levels',
  )
  check(
    [...company.tiers.flat(), ...company.premium].every(
      (o) =>
        positive(o.price) &&
        o.rooms.length >= 2 &&
        o.rooms.length <= company.rooms.length &&
        o.rooms.every((t) => inRange(t, 0, 2)) &&
        o.services.every((k) => !!area.services[k]) &&
        inRange(o.lift, 0, area.lifts.length),
    ),
    'market.rooms',
  )
  check(
    new Set(company.companyNames).size >= 2 &&
      company.companyNames.every((s) => labelOK(s) && s.length <= 24),
    'market.companyNames',
  )
  const loans = company.loans
  check(
    loans.terms.length > 0 &&
      loans.terms.every(positive) &&
      positive(loans.minAmount) &&
      loans.minAmount <= loans.maxLimit &&
      positive(loans.incomeDays) &&
      positive(loans.restructureDays) &&
      nonnegative(loans.baseRateBps) &&
      nonnegative(loans.lateRateBps),
    'market.loans',
  )
}
validateGrowth()
