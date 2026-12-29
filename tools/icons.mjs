// Regenerate the home-screen icons with the project's local Chrome.
import { chromium } from 'playwright'

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage()
  for (const [name, size, scale] of [
    ['hotel-192', 192, 1],
    ['hotel-512', 512, 1],
    ['apple-touch-icon', 180, 1],
    ['hotel-maskable', 512, 0.8],
  ]) {
    await page.setViewportSize({ width: size, height: size })
    await page.setContent(`<!doctype html><body style="margin:0">
      <svg width="${size}" height="${size}" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="sky" x2="0" y2="1">
            <stop stop-color="#077c81"/><stop offset="1" stop-color="#39ccb1"/>
          </linearGradient>
          <linearGradient id="wall" x2="0" y2="1">
            <stop stop-color="#fff8df"/><stop offset="1" stop-color="#ffd993"/>
          </linearGradient>
          <linearGradient id="roof" x2="0" y2="1">
            <stop stop-color="#ffae53"/><stop offset="1" stop-color="#ed5836"/>
          </linearGradient>
          <g id="window">
            <rect x="-23" y="-29" width="46" height="63" rx="14" fill="#075357"/>
            <rect x="-15" y="-20" width="30" height="46" rx="8" fill="#ffc249"/>
            <path d="M-15 -13Q-15 -20 -8 -20H15L-15 12Z" fill="#fff4b5"/>
            <path d="M-28 32H28" stroke="#d88436" stroke-width="10" stroke-linecap="round"/>
          </g>
          <path id="glint" d="M0 -24Q4 -4 20 0Q4 4 0 24Q-4 4 -20 0Q-4 -4 0 -24Z" fill="#fff4b7"/>
        </defs>
        <path fill="url(#sky)" d="M0 0H512V512H0Z"/>
        <circle cx="256" cy="277" r="203" fill="#78e1be" opacity=".28"/>
        <circle cx="356" cy="156" r="94" fill="#ffdd70"/>
        <path d="M0 364Q100 310 216 374T512 338V512H0Z" fill="#07867a"/>
        <path d="M0 418Q134 395 228 421T512 399V512H0Z" fill="#03565a"/>
        <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
          <path d="M261 104V44Q301 22 337 51L322 64L334 80Q301 62 261 80" fill="#ffa140"/>
          <path d="M256 46V105" stroke="#603b2f" stroke-width="11" stroke-linecap="round"/>
          <rect x="83" y="242" width="346" height="169" rx="12" fill="url(#wall)" stroke="#0a4243" stroke-width="14"/>
          <path d="M93 219H419L450 267H62Z" fill="url(#roof)" stroke="#773529" stroke-linejoin="round" stroke-width="13"/>
          <path d="M163 409V189L256 108L349 189V409Z" fill="url(#wall)" stroke="#164344" stroke-width="13" stroke-linejoin="round"/>
          <path d="M122 191L256 78L390 191L365 218L256 129L147 218Z" fill="url(#roof)" stroke="#752e24" stroke-width="13" stroke-linejoin="round"/>
          <path d="M140 190L256 94L372 190" stroke="#ffca74" stroke-width="10" fill="none" stroke-linecap="round"/>
          <path d="M256 152L270 179L300 184L278 206L283 236L256 222L229 236L234 206L212 184L242 179Z" fill="#ffba29" stroke="#c56418" stroke-width="7" stroke-linejoin="round"/>
          <use href="#window" x="123" y="326"/><use href="#window" x="389" y="326"/>
          <path d="M208 413V334A48 48 0 0 1 304 334V413" fill="#0d6b6b" stroke="#073e42" stroke-width="14"/>
          <path d="M256 290V407" stroke="#073e42" stroke-width="8"/>
          <path d="M238 354V368M274 354V368" stroke="#ffce5e" stroke-width="9" stroke-linecap="round"/>
          <path d="M71 415H441" stroke="#073e42" stroke-width="23" stroke-linecap="round"/>
          <path d="M177 414H335M154 435H358" stroke="#ffce78" stroke-width="16" stroke-linecap="round"/>
          <use href="#glint" x="113" y="115"/><use href="#glint" x="435" y="214"/>
        </g>
      </svg>`)
    await page.screenshot({ path: 'public/' + name + '.png' })
  }
} finally {
  await browser.close()
}
