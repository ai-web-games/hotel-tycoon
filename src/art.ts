import * as X from './world'
import * as T from './team'
import { workerId, type Crew } from './game'
import {
  type Game,
  type Actor,
  windowX,
  type Room,
  type Guest,
  trip,
  turnawayPosition,
  partySize,
  partyGap,
  names,
  lobbyX,
  seatSpacing,
  loungeGuests,
  restingAtDesk,
  roomScene,
  landings,
  desks,
  roomTask,
  status,
  staff,
  guestJob,
  stock,
  behindBuilding,
  deskOffset,
  crewPositions,
  renovation,
} from './game'

const many = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('')
const rect = (x: number, y: number, w: number, h: number, c: string, r = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`
const circ = (x: number, y: number, r: number, c: string) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`
const path = (d: string, c: string, s = 'none', w = 1) =>
  `<path d="${d}" fill="${c}" stroke="${s}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`
const group = (x: number, y: number, s: string, t = '') => `<g transform="translate(${x} ${y}) ${t}">${s}</g>`
const grad = (id: string, colors: string[], side = false) =>
  `<linearGradient id="${id}" x2="${side ? 1 : 0}" y2="${side ? 0 : 1}">${colors.map((c, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>`
const wood = '#87462c',
  trim = '#145051',
  cream = '#fff5cc'
const beam = 'url(#jade)',
  amber = 'url(#wood)',
  sun = 'url(#gold)',
  wheat = '#ffc979'
const flower = (x: number, y: number, s = 1, c = '#fa7467') =>
  group(
    x,
    y,
    many(5, (i) => `<ellipse rx="3" ry="5.4" cy="-4" fill="${c}" transform="rotate(${i * 72})"/>`) +
      circ(0, 0, 2, '#ffdf6c'),
    `scale(${s})`,
  )
const brush = (x: number, y: number, s = 1) =>
  group(
    x,
    y,
    many(11, (i) =>
      group(
        0,
        0,
        path('M0 0 Q-15-17 1-38 Q9-16 0 0', ['#154c40', '#487441', '#799343', '#42693e', '#98ac48'][i % 5]) +
          path('M0 0L0-28', 'none', '#d6db7655', 1),
        `rotate(${i * 21 - 108}) scale(${1 - (i % 3) * 0.18})`,
      ),
    ),
    `scale(${s})`,
  )
const pot = (x: number, y: number, s = 1) =>
  group(
    x,
    y,
    brush(0, -15, 0.72) +
      path('M-10-16H10L7 0H-7Z', amber, wood) +
      rect(-11, -19, 22, 5, wheat, 1) +
      rect(-8, -10, 16, 3, trim),
    `scale(${s})`,
  )
function palm(x: number, y: number, s: number) {
  return group(
    x,
    y,
    path('M0 0 Q-21 -63 5 -150 Q-9 -89 17 0', '#966441') +
      many(9, (i) =>
        group(
          5,
          -145,
          path(
            'M0 0Q35 -38 88 9L68 3L63 -4L64 3L50 1L43 -7L45 0Q14 -5 0 0',
            ['#528b48', '#276458', '#6e9f49'][i % 3],
          ) + path('M2 0 Q32-15 77 4', 'none', '#c9c975', 1.2),
          `scale(${i % 2 ? -1 : 1} 1) rotate(${Math.floor(i / 2) * 32 - 49})`,
        ),
      ),
    `scale(${s})`,
  )
}
const clouds = `<path class="cloud" d="M0 0 Q12-23 30-21 Q57-60 78-31 Q99-38 113-9 Q130-15 148 0Z" fill="#fffbeadc"/>`
export const scenery = `<svg id="sea" viewBox="0 0 1000 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs>${grad('sky', ['#68c5f3', '#ade9fa', '#ffe9ae'])}${grad('ocean', ['#4babbb', '#5cddcf', '#bdf3d6'])}${grad('sand', ['#ffeabc', '#dba967'])}</defs>
${rect(0, 0, 1000, 800, 'url(#sky)')}
${group(70, 188, clouds, 'scale(1.5)') + group(701, 123, clouds, 'scale(1.1)') + group(801, 296, clouds, 'scale(2)') + group(0, 339, clouds, 'scale(1.6)')}
${path('M0 460Q35 367 122 418Q150 390 198 424L243 390Q288 354 339 441L683 463 Q727 385 790 425 Q837 398 879 412 Q937 345 1000 425V512H0Z', '#5daba4')}
${rect(0, 461, 1000, 339, 'url(#ocean)')}
${many(90, (i) => rect((i * 437) % 1000, 470 + ((i * 37) % 136), 5 + (i % 9) * 4, 1.6, '#efffef80', 1))}
${group(822, 502, path('M-19 0H22L12 7H-11Z', wood) + path('M2-52L-18-4H2Z', '#fff8d6') + path('M6-39V-5H19Z', '#ff8155'))}
${path('M0 545Q187 610 417 575T1000 546V800H0Z', 'url(#sand)', '#fffde7', 7)}
${palm(83, 646, 2.7)}${palm(922, 679, 2.36)}
${many(22, (i) => brush(i * 48, 740 + (i % 3) * 40, 3.5) + flower(i * 49, 725 + (i % 3) * 44, 1.9))}
</svg>`
function windowPane(x: number, y: number, w: number, h: number) {
  return group(
    x,
    y,
    rect(-3, -3, w + 6, h + 8, '#a15d36', 2) +
      rect(0, 0, w, h, 'url(#view)') +
      rect(0, h * 0.63, w, h * 0.37, '#49bbbe') +
      rect(5, h * 0.73, w - 10, 1.5, '#b6eee0') +
      path(`M0 ${h * 0.63}q12 -10 20 0`, '#5ca38b') +
      brush(9, h, 0.31) +
      `<g class="night-window">${rect(0, 0, w, h, 'url(#midnight)') + circ(w * 0.68, 10, 5.4, '#fff3bd') + circ(w * 0.68 + 2, 8, 4.8, '#2f487d') + many(6, (i) => circ(3 + i * 7, 5 + ((i * 7) % 17), 0.85, '#fff6b3')) + path('M0 36 Q14 27 24 34T' + w + ' 32V49H0Z', '#24426b') + rect(0, 39, w, 10, '#37648a') + rect(w * 0.61, 42, 9, 0.8, '#ffedba')}</g>` +
      rect(w * 0.5 - 1, 0, 2, h, wood) +
      rect(0, h * 0.45, w, 2, wood) +
      rect(-5, h, w + 10, 4, amber, 1) +
      rect(-8, -6, w + 16, 3.6, wood, 1.8) +
      many(2, (i) =>
        group(
          i * w,
          0,
          path(`M-6-3H${w * 0.39}Q10 18 4 ${h * 0.69}L8 ${h + 6}H-6Z`, 'url(#drape)', '#cf9561', 0.7) +
            path(`M1 0V${h * 0.63}M8 0L3 ${h * 0.53}`, 'none', '#e7bc8d', 1) +
            rect(-7, h * 0.61, 14, 3, wheat, 1),
          `scale(${i ? -1 : 1} 1)`,
        ),
      ),
  )
}
function hanging(x: number, y: number, h: number) {
  return group(
    x,
    y,
    rect(-0.9, 0, 1.8, h, '#67412c') +
      circ(0, h + 7, 21, 'url(#glow)') +
      rect(-4, h - 3, 8, 5, wood, 2) +
      path(`M-9 ${h + 13} Q-9 ${h - 1} 0 ${h - 1}Q9 ${h - 1} 9 ${h + 13}Z`, sun, '#b06427') +
      many(5, (i) => rect(-6 + i * 3, h + 4, 1.3, 8, '#fff9bd')) +
      rect(-9, h + 12, 18, 2, wood, 1),
  )
}
function bed(x: number, y: number, s: number, shade: string) {
  return group(
    x,
    y,
    path('M-8 1H84L96 8H-17Z', '#eeb461', '#fff3c4', 1.3) +
      rect(-1, -36, 8, 40, amber, 2) +
      circ(3, -35, 4, amber) +
      path('M5-24Q25-53 50-22V-10H5Z', 'url(#cane)', wood, 2) +
      rect(8, -13, 5, 17, wood, 1) +
      rect(73, -13, 5, 17, wood, 1) +
      rect(4, -10, 77, 10, amber, 1) +
      rect(4, -6, 77, 2, wood) +
      rect(5, -20, 75, 14, 'url(#bedding)', 4) +
      path('M6-18 Q8-31 18-28L28-25L33-18Z', '#fffbe9', '#e3be95', 0.7) +
      path('M38-20H62L64-6H38Z', shade) +
      many(8, (i) => rect(39 + i * 3, -6, 1.5, 3, '#ffe4a4')) +
      rect(-10, -16, 21, 20, amber, 2) +
      rect(-7, -12, 15, 11, 'url(#cane)', 1) +
      rect(-12, -17, 24, 3, wheat, 1) +
      '<g class="bed-light">' +
      circ(-1, -28, 25, 'url(#glow)') +
      '</g>' +
      circ(-1, -21, 4, '#ba6a21') +
      '<g class="bed-shade">' +
      path('M-9-24L-6-36H4L8-24Z', '#fff7b1', '#cc802d', 1) +
      '</g>',
    `scale(${s})`,
  )
}
function room(n: number, x: number, y: number, w: number) {
  const wide = n === 201
  return group(
    x,
    y,
    `<g id="suite${n}" class="suite">` +
      '<g id="decor' +
      n +
      '">' +
      windowPane(wide ? 87 : 64, -77, wide ? 51 : 43, 49) +
      rect(21, -76, 23, 27, wood, 1) +
      rect(23, -74, 19, 23, cream) +
      (wide ? flower(32, -63, 0.86) : brush(33, -55, 0.38)) +
      bed(18, -8, wide ? 1.17 : 1, wide ? '#75a887' : n === 302 ? '#d48064' : '#5c9390') +
      (wide ? pot(w - 24, -6, 1.3) : pot(w - 11, -6, 0.61)) +
      `</g><g transform="translate(${-x} ${-y - (wide ? 219 : 91)})"><g id="mods${n}"></g></g><rect class="room-dark" x="0" y="-118" width="${w}" height="115" fill="url(#moonshade)"/><g transform="translate(${-x} ${-y - (wide ? 219 : 91)})"><g id="tenant${n}" class="tenant"></g></g></g>`,
  )
}
function stairs(i: number) {
  const [x, y] = landings[i],
    dir = i % 2 === 0 ? -1 : 1
  return group(
    x,
    y,
    path('M-12 0L60-128H86L22 0Z', '#854128') +
      many(12, (j) =>
        group(
          j * 5.75,
          -j * 10.67,
          rect(-12, -6, 33, 11, amber) + rect(-14, -8, 37, 4, '#ffc47a', 1) + rect(-14, -5, 37, 2, wood),
        ),
      ) +
      path('M19 0L86-126', 'none', wood, 4) +
      many(5, (j) => rect(18 + j * 13.8, -28 - j * 25.6, 3, 33, wood)) +
      path('M19-25L75-129', 'none', wood, 5) +
      path('M19-27L75-131', 'none', '#f3b767', 2),
    `scale(${dir} 1)`,
  )
}
function lobby() {
  return group(
    0,
    461,
    rect(32, -101, 72, 100, wood) +
      rect(36, -97, 64, 94, 'url(#view)') +
      rect(36, -46, 64, 42, '#68c9c1') +
      path('M36-20Q59-10 100-20V-2H36Z', '#ffe2a3') +
      brush(48, -15, 0.56) +
      `<g class="night-window">${
        rect(36, -97, 64, 94, 'url(#midnight)') +
        many(11, (i) => circ(40 + ((i * 17) % 57), -65 + ((i * 31) % 20), 0.8, '#fff6b3')) +
        rect(36, -46, 64, 42, '#326384') +
        rect(73, -39, 15, 1, '#89cad8') +
        rect(78, -36, 7, 1, '#b8d8e5') +
        path('M36-20Q59-10 100-20V-2H36Z', '#697482') +
        brush(48, -15, 0.56)
      }</g>` +
      path('M34-71H103M34-69Q66-122 102-69M68-97V-2', 'none', wood, 4) +
      rect(61, -37, 3, 13, sun, 1) +
      rect(72, -37, 3, 13, sun, 1) +
      sofa(87, -3, 0.87) +
      pot(87, -4, 0.85) +
      hanging(119, -118, 19) +
      hanging(198, -118, 12) +
      hanging(270, -118, 20) +
      rect(214, -95, 47, 41, amber, 2) +
      many(8, (i) =>
        group(
          221 + (i % 4) * 11,
          -85 + Math.floor(i / 4) * 18,
          rect(-5, -8, 10, 17, '#75422b') +
            circ(0, -2, 2.3, sun) +
            rect(-0.7, -1, 1.4, 7, wheat) +
            rect(0, 4, 2.5, 1.3, wheat),
        ),
      ),
  )
}
const counter = group(
  0,
  461,
  rect(174, -39, 112, 35, amber, 2) +
    rect(174, -11, 112, 8, wood) +
    many(4, (i) =>
      group(179 + i * 26, -10, path('M0 0V-10Q0-25 11-25Q22-25 22-10V0Z', 'url(#cane)', wood, 1.4)),
    ) +
    rect(169, -44, 121, 7, amber, 2) +
    rect(169, -44, 121, 2.2, wheat, 1) +
    path('M203-46Q204-59 216-59Q226-59 227-46Z', sun, '#9d581e') +
    circ(215, -60, 2.3, sun) +
    rect(201, -47, 28, 3, '#7a4027', 1) +
    pot(277, -44, 0.62) +
    flower(276, -62, 0.53, '#ffefb5') +
    `<g id="pc">${rect(237, -68, 31, 21, trim, 2) + rect(239, -66, 27, 16, '#67bcba', 1) + rect(248, -48, 8, 5, trim)}</g>`,
)

function roof() {
  const tile =
    path('M0 0Q10-7 20 0L22 15 Q11 8-1 15Z', 'url(#tile)', '#aa492d', 0.8) +
    path('M1 2Q11-4 19 1', 'none', '#ffb477', 1.8)
  return (
    path('M35 32H355L388 94H1Z', '#a2472e') +
    many(5, (i) =>
      group(
        35 - i * 7,
        37 + i * 11,
        many(16 + i, (j) => group(j * 20, 0, tile)),
        `scale(${(320 + i * 14) / (320 + i * 20)} 1)`,
      ),
    ) +
    many(16, (i) => rect(34 + i * 20, 30, 22, 8, 'url(#tile)', 3)) +
    path('M94 76L195 3L296 76Z', trim, wood, 2) +
    path('M129 71L195 23L261 71Z', 'url(#wall)', '#327970', 5) +
    path('M180 67A15 15 0 0 1 210 67Z', sun, '#dc812b', 1) +
    many(9, (i) => group(195, 67, rect(-1.6, -28, 3.2, 9, sun, 1.6), `rotate(${i * 20 - 80})`)) +
    many(2, (i) =>
      group(
        195,
        8,
        many(9, (j) => rect(j * 13, -6, 15, 12, 'url(#tile)', 2)),
        `scale(${i ? 1 : -1} 1) rotate(35)`,
      ),
    ) +
    circ(195, 9, 8, '#ac4e31') +
    circ(195, 7, 6, '#f88d56')
  )
}
function crossbar(y: number, end = 374) {
  return group(
    0,
    y,
    rect(16, 0, end - 16, 10, beam, 1) +
      rect(14, -3, end - 12, 5, amber, 1) +
      rect(14, -3, end - 12, 1.5, '#ffd18b'),
  )
}
function post(x: number, y: number) {
  return group(
    x,
    y,
    rect(-4, 0, 8, 126, beam) +
      path('M-16 0H16Q5 5 4 17H-4Q-6 5-16 0', beam, trim, 0.6) +
      rect(-6, 1, 12, 8, '#36776a', 1),
  )
}
const gradients =
  grad('midnight', ['#233860', '#364e87', '#678ac8']) +
  grad('moonshade', ['#101d48', '#1e3560', '#152143']) +
  grad('wall', ['#c1814f', '#ffdc99', '#ffe4b3', '#edb776']) +
  grad('jade', ['#123f40', '#33756a', '#235a52', '#113f41'], true) +
  grad('tile', ['#ffb273', '#de663d', '#b44c2b', '#f28a4a']) +
  grad('wood', ['#e5a35a', '#b56132', '#92442a']) +
  grad('view', ['#71cce3', '#d3f5ec', '#ffdd9b']) +
  grad('gold', ['#ffe994', '#ffc331', '#de7720']) +
  grad('drape', ['#f9d093', '#fff7d9', '#e0ad76'], true) +
  grad('bedding', ['#fffef5', '#ffefd3', '#f7ca99']) +
  `<radialGradient id="glow"><stop stop-color="#fff99f"/><stop offset="1" stop-color="#ffce3d" stop-opacity="0"/></radialGradient>
  <pattern id="cane" patternUnits="userSpaceOnUse" width="4" height="4"><rect width="4" height="4" fill="#efad58"/><path d="M0 0L4 4M0 4L4 0" stroke="#bb6a30" stroke-width=".7"/></pattern>
  <pattern id="plank" patternUnits="userSpaceOnUse" width="42" height="8"><rect width="42" height="8" fill="#ce8144"/><path d="M0 0H42M0 4H42M16 0V4M32 4V8" stroke="#99522d" stroke-width=".7"/></pattern>`

export { stairs, lobby, roof, counter, crossbar, windowPane, hanging, palm, bed, gradients }
export const building = `<svg id="inn" viewBox="0 0 390 500" preserveAspectRatio="none" aria-hidden="true">
<defs>${gradients}</defs>
<g class="night-window">${many(26, (i) => circ((i * 73) % 390, (i * 41) % 70, i % 4 ? 0.75 : 1.25, '#fff5d5'))}</g>
${group(-38, 67, clouds, 'scale(.9)') + group(295, 57, clouds, 'scale(.92)') + '<g class="grove">' + palm(-17, 468, 2.38) + palm(412, 471, 2.45) + '</g>'}
${rect(17, 95, 359, 376, '#66301f55', 5)}
${many(3, (i) =>
  group(
    0,
    91 + i * 128,
    rect(23, 0, 345, 121, 'url(#wall)') +
      rect(23, 96, 345, 5, wood) +
      rect(23, 101, 345, 17, 'url(#plank)') +
      many(43, (j) => rect(23 + j * 8, 0, 0.5, 98, '#bf773123')) +
      path('M38 0H89L154 101H86Z', '#fff8c331') +
      (i === 0
        ? room(301, 25, 114, 136) + room(302, 162, 114, 133) + hanging(316, 5, 18) + pot(348, 104, 0.83)
        : '') +
      (i === 1 ? room(201, 25, 114, 231) + hanging(333, 4, 24) : '') +
      post(24, 4) +
      post(366, 4) +
      (i === 0 ? post(161, 4) + post(296, 4) : i === 1 ? post(256, 4) : ''),
  ),
)}
${lobby() + group(346, 461, rect(-16, -76, 33, 76, wood, 3) + rect(-13, -72, 27, 72, trim, 2) + rect(-10, -69, 21, 66, '#347571', 2) + rect(-9, -66, 19, 16, '#194944', 2) + many(3, (i) => rect(-7, -63 + i * 5, 15, 1.8, '#448982')) + circ(7, -32, 2, sun)) + stairs(0) + stairs(1) + crossbar(205, 306) + crossbar(333, 261) + crossbar(461, 373)}
${rect(11, 470, 366, 10, '#d4a36d', 4) + rect(9, 469, 371, 4, '#ffe2ad', 2)}
${many(10, (i) => rect(15 + i * 38, 483 + (i % 2) * 3, 35, 8, '#fff4d0bb', 4))}
<g id="upper"></g><g id="cap">${crossbar(91, 386) + rect(3, 91, 384, 8, beam, 2) + roof()}
${many(10, (i) => brush(15 + (i % 2) * 4, 120 + i * 14, 0.52) + flower(10 + (i % 3) * 6, 113 + i * 15, 0.73))}
${many(6, (i) => brush(19 + i * 13, 104 - i * 3, 0.59) + flower(20 + i * 13, 92 - i * 3, 0.88, i % 2 ? '#ff656c' : '#ff8f81'))}</g>
${brush(24, 473, 1.67) + brush(359, 490, 1.55) + flower(28, 446, 1.3) + flower(11, 471, 1.1) + flower(58, 478, 1) + flower(344, 468, 0.95, cream) + flower(361, 461, 0.9, cream)}
<g id="actor1"></g><g id="actor2"></g><g id="actor0"></g><g id="moreWorkers"></g>
${counter}
<g id="seated"></g>
<g id="waiting"></g><g id="turnaways"></g>
<g id="tea">${rect(182, 409, 13, 8, cream, 3) + circ(195, 412, 3, cream) + rect(180, 416, 19, 2, cream, 1) + path('M185 406q-3-3 0-6M190 406q-3-3 0-6', 'none', cream, 1.4)}</g>
<g id="travelers"><g id="traveler201"></g><g id="traveler301"></g><g id="traveler302"></g></g>
<g id="contractors"></g><g id="moreCrews"></g>
</svg>`
const skin = ['#ffba7e', '#f2a86b', '#ffca95', '#d99059']
const shirts = ['#ffbe35', '#ef766f', '#9295ce', '#30aa9c', '#e68b4a', '#83b458']
function head(id: number, owner: boolean, asleep = false) {
  const c = skin[id % 4],
    hair = ['#30232a', '#523124', '#201f28'][id % 3]
  const bun = owner || id % 3 === 1
  return group(
    0,
    -50,
    (bun
      ? circ(-10, -12, 8, hair) +
        path('M-15-12Q-14-19-8-17', 'none', '#694d43', 1.4) +
        rect(-14, -9, 9, 4, '#eb9050', 2)
      : '') +
      circ(-1, -2, 15, hair) +
      circ(1, 1, 13, c) +
      circ(-10, 3, 3.8, c) +
      path('M-12 3Q-7 2 -2-9Q7-2 15-2Q13-17 0-16Q-15-17-12 3', hair) +
      (bun
        ? path('M-11-2Q-17 5-10 12Q-12 7-8 0', hair)
        : path('M-12-5Q-15-13-5-17L-8-20Q0-19 6-15L10-16L13-9Z', hair)) +
      path('M-11-8Q-6-14 0-13', 'none', '#ffffff2c', 2) +
      many(2, (i) =>
        group(
          i ? 10 : 0,
          2,
          path('M-2-4Q0-5 2-4', 'none', hair, 0.95) +
            (asleep
              ? path('M-2 0Q0 3 2 0', 'none', '#422b32', 1.25)
              : '<ellipse rx="1.9" ry="2.65" fill="#31212a"/>' + circ(0.6, -1, 0.71, 'white')) +
            circ(i ? 1 : -2.5, 4, 2.1, '#f2795777'),
        ),
      ) +
      path('M3 7Q6 10 8 6', 'none', '#aa4431', 1.15) +
      (bun ? circ(-11, 6, 1.45, '#ffdb57') : ''),
  )
}
function contractorGear(id: number, action: string) {
  const helmet = id === 2 ? '#ffbd27' : '#fff1c9'
  const hat =
    path('M-17-57Q-17-73-3-74Q12-75 15-58Z', helmet, '#915224', 1.1) +
    path('M-6-71Q-1-75 3-71L5-59H-5Z', helmet, '#ba783c', 0.8) +
    rect(-18, -60, 38, 5, helmet, 2) +
    '<path d="M-16 -55H18" stroke="#90532e" stroke-width="1.2"/>' +
    path('M-13-63Q-12-68-9-69', 'none', '#fffbe4', 2)
  const vest = path('M-7-34V-20M6-34V-20M-10-21H10', 'none', '#fff5a8', 2.4)
  if (action === 'repair') {
    const tool =
      id === 2
        ? path('M9-22L22-37', 'none', '#693724', 4) +
          path('M14-42L18-46L30-35L26-31Z', '#456274', wood, 0.8) +
          path('M17-44L27-34', 'none', '#9ab4b9', 2)
        : path('M9-21L22-34', 'none', '#385364', 5) +
          path('M9-21L22-34', 'none', '#c0d7df', 3) +
          path('M22-41L21-36L25-34L30-36Q29-27 21-29Q13-34 22-41Z', '#d1e2e5', '#344751', 1.3)
    return hat + vest + '<g class="handTool">' + tool + circ(11, -22, 3.1, skin[id % 4]) + '</g>'
  }
  return (
    hat +
    vest +
    path('M-9-12V-18H3V-12', 'none', '#4b3634', 2) +
    rect(-16, -14, 24, 13, '#98482b', 2) +
    rect(-16, -14, 24, 5, '#e4743e', 2) +
    rect(-6, -11, 4, 5, '#ffd968', 1)
  )
}
function drawCrew(g: Game, crew: Crew | null = g.crew, id = 'contractors') {
  const el = document.getElementById(id)!
  if (!crew) {
    if (el.hasChildNodes()) display(el.id, '', '')
    return
  }
  const positions = crewPositions(g, crew)
  const actions = positions.map((p) => (p.working ? 'repair' : p.walking ? 'walking' : ''))
  const key = crew.to + ':' + actions.join('-')
  if (el.dataset.draw !== key) {
    const [x, y] = desks[crew.to]
    const bench = positions[0].working
      ? group(
          x + 6,
          y - 1,
          rect(-12, -16, 4, 15, wood, 1) +
            rect(8, -16, 4, 15, wood, 1) +
            rect(-14, -19, 28, 5, '#78402c', 1) +
            rect(-14, -21, 28, 4, '#ecac5c', 1) +
            rect(-6, -24, 13, 3, '#496879', 1) +
            rect(-10, -10, 20, 3, '#ac6340', 1) +
            rect(-35, -10, 13, 9, '#b54c2c', 2) +
            rect(-35, -11, 13, 4, '#f1a53c', 1) +
            rect(-30, -9, 3, 4, cream, 1),
        )
      : ''
    display(
      el.id,
      actions.map((action, i) => group(0, 0, person(i === 0 ? 2 : 3, 3, action))).join('') + bench,
      key,
    )
  }
  positions.forEach(({ point: [x, y], dir }, i) => {
    const t = `translate(${x} ${y - 2}) scale(${dir * 0.88} .88)`
    if (el.children[i].getAttribute('transform') !== t) el.children[i].setAttribute('transform', t)
  })
}
function pastimes(activity: string, c: string) {
  const arm = (a: string) => path(a, 'none', c, 5)
  if (activity === 'photo')
    return (
      '<g class="camera">' +
      arm('M-6-31L5-35L12-41M9-29L19-38') +
      rect(5, -46, 21, 13, '#283948', 3) +
      rect(8, -48, 8, 4, '#2a4053', 1) +
      circ(17, -39, 5, '#ccdbcf') +
      circ(17, -39, 3.5, '#215864') +
      circ(18, -40, 1, 'white') +
      circ(6, -39, 3, c) +
      circ(25, -39, 2.8, c) +
      '<path class="flash" d="M24-52V-58M28-50L34-56M31-46H38" stroke="#fffadd" stroke-width="2.5" stroke-linecap="round"/></g>'
    )
  if (activity === 'phone')
    return (
      arm('M9-32L14-24L17-28') +
      group(
        14,
        -29,
        rect(-6, -9, 12, 19, '#173d55', 2) +
          rect(-4, -7, 8, 12, '#a6ece6', 1) +
          rect(-3, -5, 4, 3, '#418785', 1) +
          rect(-2, 0, 5, 2, 'white', 1) +
          circ(0, 7, 1, cream),
        'rotate(12)',
      ) +
      '<g class="swipe">' +
      arm('M-8-31L-3-21L10-27') +
      circ(10, -28, 3, c) +
      '</g>'
    )
  if (activity === 'tea')
    return (
      arm('M-7-30L-6-18') +
      '<g class="teaCup">' +
      arm('M9-31L13-23L13-29') +
      circ(18, -29, 5, cream) +
      circ(18, -29, 2.5, '#895d3e') +
      rect(3, -34, 14, 11, '#fff5db', 3) +
      rect(4, -33, 12, 2, '#a76339', 1) +
      rect(3, -28, 14, 2, '#21807b') +
      circ(17, -25, 3, c) +
      '<path class="steam" d="M8-36q4-3 0-6M13-36q4-3 0-6" fill="none" stroke="#fffbee" stroke-width="1.8"/></g>'
    )
  if (activity === 'stretch')
    return (
      '<g class="reach">' +
      arm('M-7-32L-17-43L-21-59M8-32L18-43L21-58') +
      circ(-21, -60, 3.5, c) +
      circ(21, -59, 3.5, c) +
      '</g>'
    )
  if (activity === 'play')
    return (
      arm('M-8-30L-8-19M9-31L18-25') +
      '<g class="ball">' +
      circ(18, -8, 7, '#f56440') +
      path('M12-11Q20-8 22-3M14-3Q14-12 21-14', 'none', cream, 2) +
      '</g>'
    )
  return ''
}
export function person(id: number, role = -1, activity = '', bag = false, kid = false) {
  const c = skin[id % 4],
    emp = role >= 0,
    uniform =
      role === 0
        ? '#177872'
        : role === 1
          ? '#c96354'
          : role === 3
            ? id === 2
              ? '#ed782d'
              : '#30719a'
            : '#22576b'
  const top = emp ? '#fff5d8' : shirts[id % 6]
  const leg = (i: number) =>
    `<g class="leg${i}">${rect(i ? -7 : 1, -17, 6.7, 15, c, 3) + rect(i ? -8 : 0, -5, 10.5, 5, emp ? '#272934' : '#fffae6', 2.4)}</g>`
  const clean = activity === 'clean'
  const prop = pastimes(activity, c)
  return `<g class="person ${activity}${kid ? ' kid' : ''}">
  <ellipse cx="0" cy="0" rx="16" ry="3" fill="#57281043"/>${leg(0) + leg(1)}
  <g class="torso">
  ${rect(-10, -22, 20, 11, emp ? '#273843' : '#db9865', 2)}
  ${!emp && bag ? rect(-18, -32, 14, 21, '#1c625c', 5) + rect(-18, -23, 7, 9, '#2c8174', 3) : ''}
  ${rect(-10, -38, 20, 22, top, 6)}
  ${emp ? path('M-6-37L-2-30H5L8-37L10-32L8-27L13-11H-12L-7-30L-10-34Z', uniform) + rect(-6, -24, 15, 1.6, '#fff3b877') + rect(-1, -22, 8, 6, '#043f4038', 1) : ''}
  ${clean ? `<g class="broom">${path('M7-37L25-9', 'none', wood, 2.7) + path('M20-10L25-13L35-3L22-1Z', '#edab38', '#9b5227', 0.8) + path('M22-8L28-10', 'none', '#b64428', 2) + path('M26-6L28-2M29-6L32-3', 'none', '#fff19f')}</g>` : ''}
  ${prop ? '' : path(clean ? 'M-7-31L0-24L12-28' : 'M-7-31L-6-23L-3-17', 'none', c, 5.8) + path('M-7-32L-6-28', 'none', top, 8)}
  ${prop ? '' : path(clean ? 'M8-30L11-23L16-23' : bag ? 'M8-31L12-25L19-24' : 'M8-30L11-18', 'none', c, 5.4)}
  ${kid ? path('M-7-25H8 M-7-21H8', 'none', cream, 2) : ''}
  ${head(id, role === 0, activity === 'break')}${prop}
  ${role === 3 ? contractorGear(id, activity) : ''}
  ${kid ? path('M-16-56Q-14-74 2-72Q13-72 15-57Z', '#248486') + path('M-1-57Q15-62 23-55Q13-53-1-53Z', '#f1b346') + circ(-1, -72, 2.5, '#ffc668') : ''}
  </g>
  ${bag ? rect(18, -23, 2, 14, wood) + rect(13, -16, 15, 14, '#d85c33', 3) + rect(16, -15, 1, 12, '#fda056') + rect(22, -15, 1, 12, '#fda056') + circ(16, -1, 2, trim) + circ(25, -1, 2, trim) : ''}
  </g>`
}
export const portrait = `<svg viewBox="-23 -72 46 46">${person(0, 0)}</svg>`
const pointer = path('M-8 -78L0-69L8-78Z', '#ffc52e', '#fff499', 2)
function display(id: string, content: string, key: string) {
  const e = document.getElementById(id)!
  if (e.dataset.draw !== key) {
    e.innerHTML = content
    e.dataset.draw = key
  }
}
// Both the bed art and the sleeping pose are anchored to the headboard.
function sleeper(face: number, owner: boolean, room: number) {
  const blanket = room === 201 ? '#62a58a' : room === 302 ? '#d47e6b' : '#568e92'
  return group(
    0,
    0,
    path('M9-18 Q7-33 21-33 H32 Q40-33 43-18Z', '#fff9e5', '#be8c65') +
      '<g class="breathing">' +
      path('M25-20 Q28-35 46-29 L64-25 V-18Z', owner ? trim : shirts[face % 6]) +
      group(22, -30, group(0, 50, head(face, owner, true)), 'rotate(-39) scale(.78)') +
      path('M30-27 Q43-36 62-28 Q78-28 80-17 V-6 H32Z', blanket, '#36505c', 0.7) +
      path('M32-24Q55-34 78-20', 'none', '#ffffff55', 1.5) +
      path('M31-26Q36-31 41-30L39-6H32Z', '#fff1ce') +
      path('M34-21L35-7M66-21L70-10', 'none', '#35596566', 1) +
      circ(34, -26, 3.6, skin[face % 4]) +
      '</g>' +
      '<g class="dream">' +
      path('M33-44h5l-5 6h5 M42-55h8l-8 9h8', 'none', '#18506b', 3.6) +
      path('M33-44h5l-5 6h5 M42-55h8l-8 9h8', 'none', '#fffad8', 1.7) +
      '</g>',
  )
}
function reader(face: number, action = 'read') {
  const c = skin[face % 4]
  return (
    path('M-8-20L-5-10L-3-2M5-20L8-10L10-2', 'none', c, 6) +
    rect(-7, -5, 10, 5, cream, 2) +
    rect(6, -5, 10, 5, cream, 2) +
    rect(-9, -25, 19, 10, '#bb704c', 3) +
    rect(-10, -39, 21, 19, shirts[face % 6], 5) +
    group(0, -1, head(face, false), 'rotate(6 0 -37)') +
    (action === 'read'
      ? path('M-7-33L6-29L19-33L18-21L6-18L-6-21Z', '#247f7c', '#f4d698', 1.35) +
        path('M6-29V-19', 'none', '#fff1c1') +
        circ(-6, -26, 3, c) +
        circ(17, -26, 3, c)
      : pastimes(action, c))
  )
}
type Group = { face: number; people?: number }
function memberFace(v: Group, i: number) {
  if (i === 0) return v.face
  if (i === 1) return (v.face + (v.face % 3 === 2 ? 5 : 1)) % names.length
  return (v.face + 2 + i) % names.length
}
function member(v: Group, i: number, activity: string, bag = false) {
  return person(memberFace(v, i), -1, activity, bag && i === 0, i >= 2)
}
const groupScale = (size: number) => Math.min(1, 3.25 / size)
function atReception(v: Group, walking = false, dir = 1) {
  const scale = partySize(v) > 1 ? 0.86 : 1
  return many(partySize(v), (i) =>
    group(
      -i * partyGap(partySize(v)) * dir,
      i >= 2 ? 3 : 0,
      member(v, i, walking ? 'walking' : i >= 2 ? 'play' : i === 1 ? 'phone' : 'relax', true),
      `scale(${(i >= 2 ? 0.6 : scale) * groupScale(partySize(v))})`,
    ),
  )
}
function sleepingGroup(v: Guest, room: number) {
  const count = partySize(v)
  const family = count === 3
  const blanket = room === 201 ? '#62a58a' : room === 302 ? '#d47e6b' : '#568e92'
  const pillows = rect(6, -42, 74, 29, cream, 10)
  const faces = many(partySize(v), (i) => {
    const x = count > 3 ? 43 + (i - (count - 1) / 2) * (72 / count) : family ? [19, 67, 43][i] : 28 + i * 32
    const face = memberFace(v, i)
    return group(
      x,
      i >= 2 ? -26 : -30,
      rect(-9, 7, 18, 11, shirts[face % 6], 6) + group(0, 50, head(face, false, true)),
      `rotate(${i === 1 ? 8 : -8}) scale(${(i >= 2 ? 0.56 : family ? 0.72 : 0.8) * groupScale(count)})`,
    )
  })
  return (
    pillows +
    '<g class="breathing">' +
    faces +
    path('M4-21Q21-25 39-19Q60-24 82-22V-5H4Z', blanket, wood, 0.7) +
    path('M6-20Q21-24 39-18Q60-23 80-21', 'none', cream, 3.6) +
    many(5, (i) => circ(13 + i * 15, -12, 1.7, '#fff2cd88')) +
    '</g>' +
    '<g class="dream">' +
    path('M31-46h5l-5 6h5 M40-57h8l-8 9h8', 'none', '#254158', 3.6) +
    path('M31-46h5l-5 6h5 M40-57h8l-8 9h8', 'none', cream, 1.7) +
    '</g>'
  )
}
function drawRoom(g: Game, r: Room) {
  const { pose, position, direction, lit, resting, present, routines } = roomScene(g, r)
  const suite = document.getElementById('suite' + r.no)!
  const node = document.getElementById('tenant' + r.no)!
  suite.classList.toggle('unlit', !lit)
  if (suite.dataset.pose !== pose) suite.dataset.pose = pose
  const face = resting ? 0 : pose === 'empty' ? undefined : r.stay?.face
  const size = resting || !r.stay ? 1 : partySize(r.stay)
  const key = [pose, face, resting, size, direction, ...present, ...routines.map((p) => p.activity)].join('-')
  const wide = r.no === 201
  const anchor = r.no === 302 ? 162 : r.no >= 400 && r.no % 100 === 2 ? 141 : 25
  const w = r.no === 201 || r.layout?.wide ? 230 : r.no < 400 ? 134 : 114
  const cols = r.layout?.wide ? 6 : 4
  const main = r.layout?.items.find((p) => p.kind === 1) ?? r.layout?.items.find((p) => p.kind === 0)
  const startX =
    anchor + (main ? Math.max(15, Math.min(w - 92, 5 + ((main.pos % cols) * (w - 12)) / cols)) : 18)
  const bedScale = main ? (w > 165 ? 1.12 : 0.93) : wide ? 1.17 : 1
  const y = desks[r.no][1]
  if (node.dataset.draw !== key) {
    let figure = ''
    if (face !== undefined) {
      if (pose === 'sleep') figure = size > 1 ? sleepingGroup(r.stay!, r.no) : sleeper(face, resting, r.no)
      else if (r.stay && routines.length)
        figure = routines
          .map((p) => {
            const pic =
              p.activity === 'read'
                ? '<g class="person reading">' + reader(memberFace(r.stay!, p.member)) + '</g>'
                : member(r.stay!, p.member, p.activity === 'walk' ? 'walking' : p.activity)
            return `<g data-member="${p.member}" data-activity="${p.activity}">${pic}</g>`
          })
          .join('')
      else if (r.stay)
        figure = many(present.length, (index) => {
          const i = present[index]
          const offset = (i - size + 1) * partyGap(size)
          const scale = (i >= 2 ? 0.58 : size > 1 ? 0.8 : 0.88) * groupScale(size)
          return pose === 'read'
            ? group(offset, 0, reader(memberFace(r.stay!, i)), `scale(${scale})`)
            : group(
                offset,
                0,
                member(r.stay!, i, pose === 'walk' ? 'walking' : 'relax'),
                `scale(${scale * direction} ${scale})`,
              )
        })
    }
    display(node.id, figure, key)
  }
  if (routines.length) {
    node.removeAttribute('transform')
    routines.forEach((p, index) => {
      const scale = (p.member >= 2 ? 0.58 : size > 1 ? 0.8 : 0.88) * groupScale(size)
      const transform = `translate(${p.x} ${y - 4}) scale(${p.dir * scale} ${scale})`
      const child = node.children[index]
      if (child.getAttribute('transform') !== transform) child.setAttribute('transform', transform)
    })
    return
  }
  const edge = startX + 53 * bedScale
  const x = edge + position * (windowX(r.no) - edge)
  const t =
    pose === 'sleep'
      ? `translate(${startX} ${y - 8}) scale(${bedScale})`
      : pose === 'read'
        ? `translate(${edge} ${y - 6})`
        : `translate(${x} ${y - 4})`
  if (node.getAttribute('transform') !== t) node.setAttribute('transform', t)
}

function sofa(x: number, y: number, s: number) {
  return group(
    x,
    y,
    rect(5, -14, 6, 14, wood, 1) +
      rect(66, -14, 6, 14, wood, 1) +
      rect(3, -34, 71, 27, '#1a665e', 7) +
      rect(6, -32, 65, 21, '#428c75', 6) +
      rect(2, -15, 73, 11, '#185954', 3) +
      rect(5, -19, 67, 9, '#a8d1a1', 4) +
      rect(8, -31, 12, 14, '#ffc875', 3) +
      rect(56, -31, 12, 14, cream, 3) +
      rect(0, -23, 7, 18, '#297a6e', 3) +
      rect(70, -23, 7, 18, '#297a6e', 3),
    `scale(${s})`,
  )
}
function guestsOnSofa(seats: Guest[], x: number, y: number, scale: number) {
  const people = seats.flatMap((v) =>
    Array.from({ length: partySize(v) }, (_, i) => ({ face: memberFace(v, i), kid: i >= 2 })).reverse(),
  )
  const size =
    scale > 1 ? Math.min(scale, 174 / Math.max(1, people.length * 32)) : seatSpacing(people.length) / 32
  return people
    .map(({ face, kid }, i) =>
      group(
        x + (i - (people.length - 1) / 2) * size * 32,
        y,
        '<g class="person reading">' + reader(face, kid ? 'read' : ['read', 'tea', 'phone'][i % 3]) + '</g>',
        `scale(${size * (kid ? 0.72 : 1)})`,
      ),
    )
    .join('')
}
export function loungeView(seats: Guest[]) {
  return `<svg class="lounge-view" aria-label="ห้องรับรองริมทะเล" viewBox="0 0 340 124">
    ${rect(0, 0, 340, 124, 'url(#wall)') + rect(0, 88, 340, 36, 'url(#plank)')}
    ${many(3, (i) => windowPane(60 + i * 78, 11, 62, 50)) + hanging(26, 0, 22) + hanging(316, 0, 22)}
    ${pot(27, 99, 1.5) + pot(311, 99, 1.5) + rect(57, 97, 224, 18, '#f8d787', 9) + rect(65, 100, 208, 10, '#ca7847', 5)}
    ${sofa(83, 103, 2.2) + guestsOnSofa(seats, 168, 100, 1.14)}
    ${rect(132, 102, 5, 12, wood) + rect(199, 102, 5, 12, wood) + rect(124, 98, 89, 7, amber, 3) + pot(168, 98, 0.46) + flower(168, 85, 0.5)}
    ${many(2, (i) => group(144 + i * 46, 94, rect(-5, -4, 9, 8, cream, 2) + circ(5, -1, 2.5, cream) + rect(-7, 3, 14, 2, cream, 1)))}
    </svg>`
}
function drawTraveler(g: Game, r: Room) {
  const el = document.getElementById('traveler' + r.no)!
  const journey = trip(g, r)
  const point = journey?.point
  if (!point || !r.stay) {
    if (el.hasChildNodes()) display(el.id, '', '')
    return
  }
  const v = r.stay
  const withBag = journey.stage === 'checkin'
  const key = [v.id, v.face, v.people, withBag, ...journey.members].join('-')
  if (el.dataset.draw !== key)
    display(el.id, journey.members.map((i) => group(0, 0, member(v, i, 'walking', withBag))).join(''), key)
  for (let index = 0; index < el.children.length; index++) {
    const i = journey.members[index]
    const p = index === 0 ? journey : trip(g, r, i)!
    const [x, y] = p.point!
    const scale = (i >= 2 ? 0.58 : partySize(v) > 1 ? 0.8 : 0.88) * groupScale(partySize(v))
    el.children[index].setAttribute('transform', `translate(${x} ${y - 4}) scale(${p.dir * scale} ${scale})`)
  }
}
function drawTurnaways(g: Game) {
  const el = document.getElementById('turnaways')!
  if (!g.turnaways.length && !el.hasChildNodes()) return
  const positions = g.turnaways.map((v) => turnawayPosition(g, v))
  const key = g.turnaways.map((v, i) => [v.face, v.people, v.since, positions[i]?.dir].join('-')).join(',')
  if (el.dataset.draw !== key)
    display(
      el.id,
      g.turnaways.map((v, i) => group(0, 0, atReception(v, true, positions[i]?.dir))).join(''),
      key,
    )
  positions.forEach((pose, i) => {
    if (!pose) return
    const [x, y] = pose.point
    el.children[i].setAttribute('transform', `translate(${x} ${y - 4}) scale(${pose.dir * 0.88} .88)`)
  })
}
function drawActor(g: Game, a: Actor) {
  const id = 'actor' + workerId(a)
  if (
    (g.business?.mode === 'paused' && !a.current) ||
    (!a.path.length && (a.current?.privateRest || (T.resting(g, a) && X.hasFacility(g, 'break')))) ||
    (behindBuilding(a) && !a.path.length) ||
    (!a.role && g.absent) ||
    (a.role && !T.onDuty(g, a) && !T.resting(g, a))
  ) {
    display(id, '', 'behind')
    return
  }
  const sleeping = a.current?.kind === 'rest' && a.current.room && !a.path.length
  if (sleeping) {
    display(id, '', 'bed')
    return
  }
  const action = a.path.length
    ? 'walking'
    : restingAtDesk(a) || a.current?.kind === 'rest'
      ? 'break'
      : X.repairing(g, a)
        ? 'repair'
        : T.resting(g, a)
          ? 'break'
          : (a.current?.kind ?? '')
  const node = document.getElementById(id)!
  const lift = Math.max(0, Math.min(1, (a.xy[0] - 168) / 15, (307 - a.xy[0]) / 15, (a.xy[1] - 447) / 12)) * 12
  const atCounter = !a.path.length && a.xy[1] === 461 && a.role !== 1
  const facing = atCounter || (a.current?.kind === 'clean' && !a.path.length) ? -1 : a.dir
  if (node.dataset.draw !== action || !node.hasChildNodes())
    display(id, group(0, 0, person(a.role, a.role, action)) + (a.role === 0 ? pointer : ''), action)
  const transform = `translate(${a.xy[0] + deskOffset(g, a)} ${a.xy[1] - lift}) scale(${facing} 1)`
  if (node.getAttribute('transform') !== transform) node.setAttribute('transform', transform)
}
export function draw(g: Game) {
  syncBuilding(g)
  for (const a of g.actors) drawActor(g, a)
  for (let i = 1; i <= 2; i++) if (!g.actors.some((a) => workerId(a) === i)) display('actor' + i, '', 'none')
  for (const [i, c] of (g.extras || []).entries()) drawCrew(g, c, 'crew' + i)
  drawCrew(g)
  drawTurnaways(g)
  const seated = loungeGuests(g)
  const seatsKey = seated.map((v) => [v.id, v.face, v.people].join('-')).join(',')
  if (document.getElementById('seated')!.dataset.draw !== seatsKey)
    display('seated', guestsOnSofa(seated, 120, 457, 0.63), seatsKey)
  const owner = g.actors[0]
  const tea = document.getElementById('tea')!
  tea.style.display =
    !g.absent &&
    (restingAtDesk(owner) ||
      (!owner.path.length &&
        owner.current?.kind === 'rest' &&
        !owner.current.room &&
        !owner.current.privateRest))
      ? ''
      : 'none'
  const waiting = g.guests.find((v) => (!v.online || v.booked) && !v.lounge)
  const key = [waiting?.id, waiting?.face, waiting?.people, seated.length].join('-')
  if (document.getElementById('waiting')!.dataset.draw !== key)
    display('waiting', waiting ? group(lobbyX(g, waiting), 461, atReception(waiting)) : '', key)
  document.getElementById('pc')!.style.display = g.computer ? '' : 'none'
  for (const r of g.rooms) {
    const [x, y] = desks[r.no],
      id = String(r.no)
    const dirt = r.dirt.some(Boolean)
    const state = status(g, r)
    const upgrade = renovation(g, r.no)
    const chip = document.getElementById('chip' + id)!
    const style =
      'chip ' +
      (r.stay ? 'taken' : dirt ? 'messy' : '') +
      (g.actors[0].current?.room === r.no ? ' chosen' : '') +
      (upgrade ? ' renovating' : '')
    if (chip.className !== style) chip.className = style
    const chipKey = upgrade ? state + '-' + upgrade.label + upgrade.percent : state
    if (chip.dataset.state !== chipKey) {
      chip.dataset.state = chipKey
      const journey = trip(g, r)
      const suffix = upgrade
        ? upgrade.working
          ? ' · ' + upgrade.percent + '%'
          : upgrade.active
            ? ' · ช่าง'
            : ' · คิว'
        : r.stay
          ? journey?.stage === 'checkin'
            ? ' ↑'
            : journey?.away
              ? ' ↗'
              : ' •'
          : dirt && !roomTask(g, r.no)
            ? ' !'
            : ''
      chip.textContent = (r.layout?.type === 6 && !r.build ? '＋ ที่ว่าง' : id) + suffix
      chip.setAttribute(
        'aria-label',
        'ห้อง ' + id + ' ' + state + (upgrade ? ' · คิวช่าง ' + upgrade.label : ''),
      )
    }
    drawRoom(g, r)
    drawTraveler(g, r)
    if (document.getElementById('mods' + id)!.dataset.draw !== String(dirt) + String(r.upgraded))
      display(
        'mods' + id,
        (dirt
          ? group(x - 26, y - 2, circ(0, 0, 3, cream) + circ(-5, -2, 2, cream) + circ(7, -1, 1.8, cream))
          : '') +
          (r.upgraded
            ? group(
                x - 20,
                y - 48,
                path('M0-7L2-2L7 0L2 2L0 7L-2 2L-7 0L-2-2Z', '#ffce35', 'white') +
                  rect(-48, 22, 21, 11, '#ffce6e', 4) +
                  path('M-39 23V33', 'none', '#fff0ad', 2),
              )
            : ''),
        String(dirt) + String(r.upgraded),
      )
  }
  const count = g.guests.filter((v) => !guestJob(g, v)).length + stock(g).alerts.length
  const bell = document.getElementById('bell')!
  const calling = g.guests.some(
    (v) => (!v.online || v.booked) && (!v.lounge || v.lounge.readyAt !== undefined) && !guestJob(g, v),
  )
  if (bell.hidden === calling) bell.hidden = !calling
  const dot = document.getElementById('dot')!
  if (dot.textContent !== (count ? String(count) : '')) dot.textContent = count ? String(count) : ''
}

export function furnitureArt(kind: number) {
  const shade = rect(3, 35, 37, 4, '#71351430', 3)
  const legs = rect(7, 29, 4, 9, wood, 1) + rect(31, 29, 4, 9, wood, 1)
  const dark = '#763a29',
    gold = '#ffc967'
  const piece = [
    rect(6, 4, 30, 33, wood, 4) +
      rect(8, 7, 26, 27, cream, 4) +
      rect(10, 10, 22, 9, '#ffc979', 4) +
      rect(8, 20, 26, 14, '#5ab4a5', 2),
    rect(1, 4, 40, 35, wood, 4) +
      rect(3, 7, 36, 28, cream, 4) +
      rect(6, 9, 14, 9, '#e4bb8c', 3) +
      rect(22, 9, 14, 9, '#e4bb8c', 3) +
      rect(3, 20, 36, 14, '#eb8670', 3) +
      rect(3, 20, 36, 4, '#fcad82', 2),
    legs +
      rect(6, 3, 30, 31, dark, 3) +
      rect(8, 5, 12, 27, '#bd6c44', 1) +
      rect(22, 5, 12, 27, '#e2955e', 1) +
      circ(17, 18, 1.6, gold) +
      circ(25, 18, 1.6, gold),
    rect(18, 15, 5, 22, wood) +
      rect(10, 34, 21, 4, dark, 2) +
      path('M6 22L13 4H29L36 22Z', gold, wood, 2) +
      rect(13, 5, 16, 4, cream, 2),
    legs +
      rect(4, 17, 34, 16, wood, 2) +
      rect(2, 14, 38, 5, '#e59b55', 2) +
      rect(7, 20, 28, 9, '#c97943', 1) +
      circ(21, 24, 2, cream) +
      rect(10, 8, 12, 6, trim, 1),
    pot(21, 37, 0.86),
    legs +
      rect(3, 8, 36, 25, trim, 6) +
      rect(7, 10, 28, 17, '#61a599', 4) +
      rect(8, 21, 26, 9, '#97c1a0', 4) +
      rect(1, 16, 7, 17, '#207875', 3) +
      rect(34, 16, 7, 17, '#207875', 3) +
      rect(12, 12, 10, 10, gold, 3),
    rect(4, 3, 34, 35, '#367f83', 4) +
      rect(6, 3, 30, 32, '#d8eeeb', 3) +
      circ(21, 22, 11, trim) +
      circ(21, 22, 8, '#4da5c0') +
      circ(18, 19, 3, '#9de7dd') +
      rect(9, 6, 11, 3, trim, 1) +
      circ(29, 7, 2, wood),
    rect(18, 24, 6, 12, dark) +
      rect(9, 33, 24, 4, dark, 2) +
      rect(1, 5, 40, 24, dark, 3) +
      rect(4, 8, 34, 17, '#17565c', 2) +
      path('M6 22L16 10H24L14 22Z', '#51a094'),
  ]
  return shade + (piece[kind] || '')
}
function decor(l: X.Layout, w: number) {
  const cols = l.wide ? 6 : 4
  return (
    windowPane(w / 2 - 21, -82, 42, 41) +
    l.items
      .slice()
      .sort((a, b) => a.pos - b.pos)
      .map((it) => {
        const x = 5 + ((it.pos % cols) * (w - 12)) / cols
        const mounted = [3, 8].includes(it.kind)
        const y = mounted ? -48 + Math.floor(it.pos / cols) * 12 : -10 + Math.floor(it.pos / cols) * 3
        const scale = it.kind === 7 ? 1.14 : Math.min(0.99, (w - 12) / cols / 38)
        const main = l.items.find((p) => p.kind === 1) ?? l.items.find((p) => p.kind === 0)
        return it === main
          ? bed(Math.max(15, Math.min(w - 92, x)), -8, w > 165 ? 1.12 : 0.93, it.kind ? '#d48064' : '#5c9390')
          : group(
              Math.min(x, w - 42 * scale - 1),
              y - 37 * scale,
              furnitureArt(it.kind),
              'scale(' + scale + ')',
            )
      })
      .join('')
  )
}
function extraFloor(g: Game, f: number) {
  const y = 461 - (f - 1) * 128
  const row = g.rooms.filter((r) => X.floorNo(r.no) === f)
  const suites = row
    .map((r) => {
      const id = r.no,
        x = id % 100 === 2 ? 141 : 25,
        w = (r.build?.layout ?? r.layout)?.wide ? 230 : 114
      return (
        '<g id="suite' +
        id +
        '" class="suite">' +
        group(x, y, '<g id="decor' + id + '"></g>') +
        '<g id="mods' +
        id +
        '"></g><rect class="room-dark" x="' +
        x +
        '" y="' +
        (y - 112) +
        '" width="' +
        w +
        '" height="114" fill="url(#moonshade)"/><g id="tenant' +
        id +
        '" class="tenant"></g></g><g id="traveler' +
        id +
        '"></g>'
      )
    })
    .join('')
  return (
    rect(23, y - 114, 345, 121, 'url(#wall)') +
    rect(23, y - 13, 345, 17, 'url(#plank)') +
    many(43, (j) => rect(23 + j * 8, y - 110, 0.6, 96, '#b9643325')) +
    path('M40 ' + (y - 107) + 'h51l60 93H88Z', '#fff4bb50') +
    suites +
    post(24, y - 110) +
    post(366, y - 110) +
    post(256, y - 110) +
    (row.some((r) => (r.build?.layout ?? r.layout)?.wide) ? '' : post(140, y - 110)) +
    crossbar(y, 261) +
    stairs(f - 2) +
    hanging(338, y - 107, 19)
  )
}
let buildingKey = '',
  lift = 0
export function focusFloor(g: Game, f: number) {
  X.state(g).view = Math.max(0, f - 3)
  buildingKey = ''
}
export function scrollFloors(g: Game, dir: number) {
  X.state(g).view = Math.max(0, Math.min(MFloor(g) - 3, lift + dir))
  buildingKey = ''
}
function MFloor(g: Game) {
  return Math.max(...g.rooms.map((r) => X.floorNo(r.no)))
}
function syncBuilding(g: Game) {
  const top = MFloor(g)
  const key =
    g.uid +
    X.branchId(g) +
    '|' +
    g.site?.view +
    '|' +
    g.rooms
      .map(
        (r) =>
          r.no +
          '_' +
          r.build?.cost +
          '_' +
          !!r.stay +
          '_' +
          r.layout?.type +
          '_' +
          r.layout?.items.map((i) => i.kind * 20 + i.pos).join('.'),
      )
      .join('/') +
    '|' +
    g.actors.map(workerId).join('.') +
    '|' +
    g.extras?.length +
    '|' +
    g.company?.awards.length
  if (key === buildingKey) return
  lift = g.site?.view ?? 0
  buildingKey = key
  lift = Math.min(lift, top - 3)
  const node = (id: string) => document.getElementById(id)!
  node('upper').innerHTML = many(top - 3, (i) => extraFloor(g, 4 + i))
  node('cap').setAttribute('transform', 'translate(0 ' + -(top - 3) * 128 + ')')
  node('moreWorkers').innerHTML = g.actors
    .filter((a) => workerId(a) > 2)
    .map((a) => '<g id="actor' + workerId(a) + '"></g>')
    .join('')
  node('moreCrews').innerHTML = many(g.extras?.length ?? 0, (i) => '<g id="crew' + i + '"></g>')
  if (g.company?.awards.length)
    node('upper').insertAdjacentHTML(
      'beforeend',
      many(g.company.awards.length, (i) => flower(93 + i * 16, 355, 0.82, '#ffb831')),
    )
  node('scene').classList.toggle('higher', lift > 0)
  node('inn').setAttribute('viewBox', '0 ' + -128 * lift + ' 390 500')
  node('inn').style.overflow = top > 3 ? 'hidden' : 'visible'
  node('upperHits').innerHTML = g.rooms
    .filter((r) => r.no > 399)
    .map(
      (r) =>
        '<button class="room" style="left:' +
        (r.no % 100 === 2 ? 36 : 6) +
        '%;width:' +
        ((r.layout ?? r.build?.layout)?.wide ? 59 : 29) +
        '%" data-act="room:' +
        r.no +
        '"><span id="chip' +
        r.no +
        '"></span></button>',
    )
    .join('')
  for (let f = 4; f <= top; f++)
    if (
      f <= lift + 3 &&
      f > lift &&
      !g.rooms.some(
        (r) =>
          X.floorNo(r.no) === f &&
          (r.no % 100 === 2 || r.layout?.wide || r.build?.layout.wide || r.build?.floor),
      )
    ) {
      node('upperHits').insertAdjacentHTML(
        'beforeend',
        '<button data-act="x:choose:' +
          (f * 100 + 2) +
          '" class="room freeBay" style="top:' +
          (24 + 25.6 * (3 + lift - f)) +
          '%"><b>＋</b>สร้างห้อง</button>',
      )
    }
  node('floorNav').innerHTML =
    top > 3
      ? '<button data-act="floors:1" aria-label="ขึ้นชั้น" ' +
        (lift >= top - 3 ? 'disabled' : '') +
        '>↑</button><b>' +
        (lift + 1) +
        '–' +
        (lift + 3) +
        '</b><button data-act="floors:-1" aria-label="ลงชั้น" ' +
        (!lift ? 'disabled' : '') +
        '>↓</button>'
      : ''
  for (const r of g.rooms) {
    const button = node('chip' + r.no).parentElement!,
      f = X.floorNo(r.no)
    button.hidden = f <= lift || f > lift + 3
    button.style.top = 20 + 25.6 * (3 + lift - f) + '%'
    const d = node('decor' + r.no),
      width = r.no === 201 ? 230 : r.no < 400 ? 134 : r.layout?.wide ? 230 : 114
    if (!d.dataset.initial) d.dataset.initial = d.innerHTML || ' '
    d.innerHTML =
      r.build && !r.stay
        ? rect(10, -54, width - 20, 33, wood, 4) +
          many(4, (i) => path('M' + (16 + (i * (width - 28)) / 4) + ' -24l13 -27', 'none', cream, 5))
        : r.layout
          ? decor(r.layout, width)
          : d.dataset.initial
  }
}
