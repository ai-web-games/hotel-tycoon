// Original, inline illustrations. No image downloads or animation loop.
const sketches = {
  build: `
   <g transform="rotate(-16 26 25)">
    <rect x="7" y="11" width="29" height="33" rx="3" fill="#4ca5dc"/>
    <path d="M12 17h18v20H12zm0 10h12m-4 0v10m5-20v5" stroke="#d2ffff" stroke-width="1.8" fill="none"/>
    <rect x="6" y="37" width="31" height="7" rx="3.5" fill="#d9ffff"/>
    <circle cx="33" cy="40.5" r="2" fill="#4894ce" stroke-width="1.3"/>
   </g>
   <g transform="rotate(32 30 25)">
     <rect x="25" y="13" width="8" height="35" rx="3" fill="#c15a27"/>
     <path d="M28 18v25" stroke="#ffad50" stroke-width="2.8"/>
     <path d="M14 7h18q9 0 14 10l-10-3-3 5H23l-2-4h-7z" fill="#a7cbd8"/>
     <path d="M15 7h17l6 3H14" fill="#eafbfa" stroke="none"/>
     <rect x="11" y="5" height="13" width="7" rx="2" fill="#d8f2f7"/>
   </g>`,
  stock: `
   <rect x="32" y="6" width="11" height="9" rx="2" fill="#f3485c"/>
   <path d="M32 12h11l4 9v16H28V21Z" fill="#56d7ef"/>
   <path d="M35 16l-3 6" stroke="white" stroke-width="3"/>
   <circle cx="38" cy="26" r="5" fill="#fff6b1" stroke="none"/>
   <rect x="9" y="9" width="22" height="11" rx="5" fill="#f5fffc"/>
   <rect x="5" y="18" width="24" height="11" rx="5" fill="#fba7a0"/>
   <path d="M13 15h12m-15 9h13" fill="none" stroke="#bb6662" stroke-width="1.8"/>
   <path d="M4 28h45l-5 17H10Z" fill="#ffa937"/>
   <path d="M14 31l2 10m8-10 1 10m8-10-1 10m9-10-2 10M9 36h35" stroke="#ba692e" stroke-width="2"/>
   <rect x="3" y="26" width="47" height="6" rx="3" fill="#ffda76"/>`,
  jobs: `
   <g transform="rotate(10 26 26)">
    <rect x="10" y="6" width="33" height="41" rx="5" fill="#bd6630"/>
    <rect x="14" y="10" width="25" height="32" rx="2" fill="#fffee9" stroke="#834521" stroke-width="1.4"/>
    <path d="M19 8h4a4 4 0 0 1 8 0h4v6H19Z" fill="#ffb539"/>
    <circle cx="27" cy="8" r="1.3" fill="#fff6db" stroke="none"/>
    <path d="M18 21l2 2 4-5m-6 11 2 2 4-5" stroke="#0eaa83" fill="none" stroke-width="3"/>
    <path d="M28 21h7m-7 8h7m-16 7h15" stroke="#749497" stroke-width="2"/>
   </g>
   <path d="M32 42l10-18 6 4-11 17-7 3z" fill="#ffac36"/>
   <path d="M32 42l5 3-7 3z" fill="#fff4ea" stroke-width="1.5"/>`,
  services: `
   <ellipse cx="26" cy="38" rx="22" ry="8" fill="#28cddd"/>
   <path d="M9 38q3 4 14 4m13-2 5-2" stroke="white" stroke-width="2" fill="none"/>
   <path d="M28 38 20 11" stroke-width="5"/><path d="M28 38 20 11" stroke="#fbab52" stroke-width="2.5"/>
   <g transform="rotate(-14 23 21)">
    <path d="M3 22Q5 8 23 7q16 1 21 15q-6 6-11 0-10 7-19 0-6 6-11 0Z" fill="#ff6742"/>
    <path d="M14 22Q15 11 23 7q8 5 10 15-10 7-19 0Z" fill="#fff3d8" stroke-width="1.6"/>
    <path d="M23 4v3" stroke-width="3"/>
   </g>
   <circle cx="39" cy="33" r="8" fill="#ffd539"/>
   <path d="M33 28q9 1 10 11m-9 0q3-8 12-7" fill="none" stroke="#ff6251" stroke-width="3"/>`,
}

const actions = [
  ['build', 'สร้าง', 'x:plan', 'ผังและก่อสร้าง'],
  ['stock', 'คลัง', 'stock', 'คลังและซักรีด'],
  ['jobs', 'งาน', 'jobs', 'งานทุกสาขา'],
  ['services', 'พื้นที่', 'grounds:home', 'พื้นที่บริการและลิฟต์'],
] as const

const preference = 'hotel-fold-shortcuts'
export function mount(root: HTMLElement) {
  const markup = actions.map(
    ([id, label, action, description]) =>
      '<button type="button" class="floating ' +
      id +
      '" data-act="' +
      action +
      '" aria-label="' +
      description +
      '">' +
      '<span class="disc"><svg viewBox="0 0 52 52" fill="none" stroke="#533424" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      sketches[id] +
      '</svg></span>' +
      '<span class="caption">' +
      label +
      '</span><b id="badge-' +
      id +
      '"></b></button>',
  )
  root.insertAdjacentHTML(
    'beforeend',
    '<div id="shortcuts" role="group" aria-label="ทางลัดโรงแรม"><div>' +
      markup.slice(0, 2).join('') +
      '</div><div>' +
      markup.slice(2).join('') +
      '</div></div>',
  )
  const controls = root.querySelector('.mapTools')!
  controls.insertAdjacentHTML(
    'beforeend',
    '<button id="foldShortcuts" aria-controls="shortcuts"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m4 6 6 6-6 6M20 6l-6 6 6 6"/></svg></button>',
  )
  const group = document.getElementById('shortcuts')!
  const toggle = document.getElementById('foldShortcuts')!
  const apply = (folded: boolean) => {
    group.hidden = folded
    toggle.setAttribute('aria-expanded', String(!folded))
    toggle.setAttribute('aria-label', folded ? 'แสดงปุ่มลัด' : 'พับปุ่มลัด')
    toggle.title = toggle.getAttribute('aria-label')!
  }
  let hidden = false
  try {
    hidden = localStorage.getItem(preference) === '1'
  } catch {}
  apply(hidden)
  toggle.addEventListener('click', () => {
    apply(!group.hidden)
    try {
      localStorage.setItem(preference, group.hidden ? '1' : '0')
    } catch {}
  })
}
export function badges(build: number, stock: number, jobs: number, services: number) {
  const counts = { build, stock, jobs, services }
  for (const [id, , , label] of actions) {
    const el = document.getElementById('badge-' + id)!
    const value = counts[id]
    const display = value > 99 ? '99+' : value ? String(value) : ''
    if (el.textContent === display) continue
    el.textContent = display
    el.parentElement!.setAttribute('aria-label', label + (value ? ' · ' + value + ' รายการ' : ''))
  }
}
