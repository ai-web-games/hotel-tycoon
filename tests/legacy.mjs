import { createGame } from '../src/game.ts'
import { pack } from '../src/storage.ts'

// Seed the previous release in a fresh Playwright profile for legacy regression tests.
export async function openLegacy(page) {
  await page.waitForSelector('#companyName:visible')
  await page.evaluate(
    (current) =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open('hotel-tycoon', 1)
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          const db = request.result
          const tx = db.transaction('hotels', 'readwrite')
          tx.objectStore('hotels').add({ key: 0, rev: 1, current })
          tx.oncomplete = () => {
            db.close()
            resolve()
          }
          tx.onabort = () => reject(tx.error)
        }
      }),
    pack(createGame()),
  )
  await page.reload()
  await page.locator('[data-act="resumeOld"]').click()
  await page.waitForSelector('#hint:visible')
}
