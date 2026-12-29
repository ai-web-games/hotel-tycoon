import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'

// The single-file game embeds its own fonts and scripts. Avoid caching another copy.
const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((file) => file.isFile() && file.name !== 'sw.js' && file.name !== 'Hotel-Tycoon.html')
  .map((file) => (file.parentPath + '/' + file.name).replaceAll('\\', '/').slice('dist/'.length))
  .sort()
const source = readFileSync('tools/sw.js', 'utf8')
const hash = createHash('sha256').update(source)
for (const file of files) hash.update(file).update(readFileSync('dist/' + file))
const version = hash.digest('hex').slice(0, 16)
writeFileSync(
  'dist/sw.js',
  source.replace('__VERSION__', version).replace('__ASSETS__', JSON.stringify(files)),
)
console.log('PWA', version, '·', files.length, 'offline assets')
