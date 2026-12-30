import { rules } from './data'

const key = 'hotel-tycoon.power'
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const display = rules.display

function preference() {
  try {
    const value = localStorage.getItem(key)
    if (value === 'eco' || value === 'normal') return value === 'eco'
  } catch {
    // Private browsing may disallow persistent settings.
  }
  return (
    matchMedia('(pointer: coarse)').matches ||
    (navigator.maxTouchPoints > 0 && /Mobile|iPhone|iPad|Android/.test(navigator.userAgent))
  )
}

export let saving = preference()
document.body.classList.toggle('eco', saving)
export const interval = () => (saving ? display.saverIntervalMs : display.normalIntervalMs)

export function toggle() {
  saving = !saving
  document.body.classList.toggle('eco', saving)
  try {
    localStorage.setItem(key, saving ? 'eco' : 'normal')
  } catch {
    // Keep the selection in memory for this session.
  }
}

// Reuse the game clock's wake-ups. No independent animation loop in battery mode.
export function pose(now: number) {
  if (!saving || reducedMotion.matches) return
  const alternate = Math.floor(now / display.poseIntervalMs) % 2 === 1
  for (const actor of document.querySelectorAll(':is(#inn,#campus) :is(.walking,.clean,.repair)'))
    actor.classList.toggle('alternate', alternate)
}
