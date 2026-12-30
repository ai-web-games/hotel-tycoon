type Prompt = Event & {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
const standalone = window.matchMedia('(display-mode: standalone)')
export const enabled =
  import.meta.env.PROD &&
  /^https?:$/.test(location.protocol) &&
  !location.pathname.endsWith('/Hotel-Tycoon.html')
export const ios =
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
let installed = (navigator as Navigator & { standalone?: boolean }).standalone === true
let promptEvent: Prompt | undefined
let status: 'loading' | 'ready' | 'failed' = 'loading'
let updating = false
export const isApp = () => installed || standalone.matches
export const canInstall = () => !!promptEvent && !isApp()
export const label = () => (isApp() ? 'เล่นแบบออฟไลน์' : 'เพิ่มไปยังหน้าจอหลัก')
export const message = () => {
  if (updating) return 'มีเวอร์ชันใหม่ · ปิดเกมทุกหน้าต่างแล้วเปิดอีกครั้ง'
  if (status === 'ready') return 'พร้อมเล่นออฟไลน์'
  if (status === 'failed') return 'ยังไม่พร้อมออฟไลน์ · ลองเปิดใหม่ขณะออนไลน์'
  return 'กำลังเตรียมเกมสำหรับเล่นออฟไลน์…'
}
export async function install() {
  const event = promptEvent
  if (!event) return
  promptEvent = undefined
  await event.prompt()
  await event.userChoice
}
export function start(refresh: () => void) {
  if (!enabled) return
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    promptEvent = event as Prompt
    refresh()
  })
  window.addEventListener('appinstalled', () => {
    installed = true
    promptEvent = undefined
    refresh()
  })
  if (!window.isSecureContext || !('serviceWorker' in navigator)) {
    status = 'failed'
    return
  }
  const script = new URL('./sw.js', document.baseURI).href
  const check = () => {
    if (navigator.serviceWorker.controller?.scriptURL === script) status = 'ready'
    refresh()
  }
  navigator.serviceWorker.addEventListener('controllerchange', check)
  check()
  const register = () =>
    navigator.serviceWorker
      .register(script, { scope: './', updateViaCache: 'none' })
      .then((reg) => {
        const watch = () => {
          const worker = reg.installing
          if (!worker) return
          worker.addEventListener('statechange', () => {
            updating = !!reg.waiting && !!reg.active && reg.waiting !== reg.active
            if (worker.state === 'redundant' && !reg.active) status = 'failed'
            check()
          })
        }
        updating = !!reg.waiting && !!reg.active
        reg.addEventListener('updatefound', watch)
        reg.waiting?.addEventListener('statechange', () => {
          updating = !!reg.waiting && !!reg.active && reg.waiting !== reg.active
          check()
        })
        watch()
        check()
      })
      .catch(() => {
        if (status !== 'ready') status = 'failed'
        refresh()
      })
  // A cached cold start is already controlled. Refresh the worker once the
  // network returns, keeping the offline status accurate in the meantime.
  if (navigator.onLine || status !== 'ready') void register()
  else window.addEventListener('online', register, { once: true })
}
