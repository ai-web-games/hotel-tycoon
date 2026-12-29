const art: Record<string, string> = {
  sun: '<g stroke="#fa9e1b" stroke-width="3.5" stroke-linecap="round"><path d="M24 3v5M24 40v5M3 24h5M40 24h5M9 9l4 4M35 35l4 4M9 39l4-4M35 13l4-4"/></g><circle cx="24" cy="24" r="12" fill="#ffbc26" stroke="#f18b14" stroke-width="2"/>',
  moon: '<path d="M31 4C8 7 5 34 37 31A18 18 0 1 1 31 4" fill="#507794"/><path d="M33 8l3 8 8 3-8 2-3 8-3-8-7-2 7-3Z" fill="#fdbc31"/>',
  coin: '<circle cx="23" cy="25" r="20" fill="#b76a1d"/><circle cx="25" cy="22" r="19" fill="#ffcd4f" stroke="#f4a920" stroke-width="1.5"/><circle cx="25" cy="22" r="14" fill="#f5ad1c" stroke="#ffe18b" stroke-width="2"/><path fill="#ffdf73" d="M25 9l3 9 9 4-9 3-3 9-4-9-8-3 8-4Z"/>',
  hotel:
    '<path d="M7 18h34v26H7z" fill="#22746c"/><path d="M2 19L24 2l22 17-3 4L24 10 5 23Z" fill="#0b4646"/><path d="M18 44V34q6-7 12 0v10" fill="#ffe3a1"/><path d="M12 24h5m5 0h5m5 0h5M12 35h3m18 0h3" stroke="#fff1d1" stroke-width="6"/><circle cx="24" cy="16" r="3" fill="#ffbf38"/>',
  team:'<g stroke="#492d23" stroke-width="1.4"><path d="M2 41v-9q3-14 16-9l7 18Z" fill="#ee9543"/><circle cx="12" cy="16" r="8" fill="#ffc589"/><path d="M4 17Q0 4 13 6q8 0 7 9L11 9Z" fill="#784326"/><path d="M46 41v-9q-3-14-16-9l-7 18Z" fill="#c06055"/><circle cx="36" cy="16" r="8" fill="#f3b273"/><path d="M28 14q4-16 16-4l1 9-10-9Z" fill="#332b29"/><path d="M10 44v-5a14 14 0 0 1 28 0v5" fill="#1b8271"/><circle cx="24" cy="21" r="10" fill="#ffd69f"/><path d="M14 21q-1-13 11-12 10 0 9 12l-7-7q-5 6-13 7" fill="#442d28"/><path d="M21 21v3m6-3v3" stroke-width="2"/></g><path d="m20 32 4 8 4-8" fill="#fff0d2"/>',
  bell: '<path d="M5 34h38l3 7H2Z" fill="#773f1e"/><path d="M24 7V16" stroke="#b67617" stroke-width="4"/><ellipse cx="24" cy="7" rx="6" ry="3.5" fill="#ec9a12"/><path d="M5 32C5 5 43 5 43 32Z" fill="#ffbd1d" stroke="#c7760d" stroke-width="1.8"/><path d="M10 28q2-9 11-11" stroke="#fff09b" stroke-width="4" fill="none" stroke-linecap="round"/><rect x="3" y="31" width="42" height="5" rx="2" fill="#ea8b10"/><rect x="6" y="31" width="36" height="2" rx="1" fill="#ffe28b"/>',
  book: '<path d="M4 38L10 6L42 8L38 44H7Q2 44 4 38Z" fill="#854529"/><path d="M9 32H39L37 41H8Q3 38 9 32" fill="#ffecbe"/><path d="M5 34L11 4H43L39 34Z" fill="#b96936"/><path d="M13 5L9 34M11 12H5M10 21H4M8 29H3" stroke="#71391d" stroke-width="3" stroke-linecap="round"/><path d="M18 11H38L36 21H16Z" fill="#ffe291"/><path d="M22 16h11" stroke="#9d5524" stroke-width="2"/><path d="M29 37v10l3-3 3 3V37" fill="#da6141"/>',
  pause: '<path stroke="currentColor" stroke-linecap="round" stroke-width="8" d="M16 11v26M32 11v26"/>',
  play: '<path fill="currentColor" d="M12 6L42 24L12 42Z"/>',
  list: '<path stroke="currentColor" stroke-width="4" stroke-linecap="round" d="M16 12h24M16 24h24M16 36h24M6 12h1M6 24h1M6 36h1"/>',
}
export const icon = (name: string) =>
  `<svg aria-hidden="true" class="icon" viewBox="0 0 48 48">${art[name]}</svg>`
