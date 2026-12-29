// Bundle only local build artifacts, including the font license, for offline play.
import { readFileSync, writeFileSync } from 'node:fs'
const read = (name) => readFileSync(name, 'utf8')
let html = read('dist/index.html')
const js = read('dist/' + html.match(/src="\.\/(assets\/[^"]+\.js)"/)[1])
const css = read('dist/' + html.match(/href="\.\/(assets\/[^"]+\.css)"/)[1]).replace(
  /url\(\.\/([^)]+\.woff2)\) format\("woff2"\),url\([^)]+\.woff\) format\("woff"\)/g,
  (_, font) =>
    'url(data:font/woff2;base64,' +
    readFileSync('dist/assets/' + font).toString('base64') +
    ') format("woff2")',
)
if (css.includes('.woff)') || css.includes('.woff2)')) throw Error('A font file was not embedded')
const license = read('node_modules/@fontsource/noto-sans-thai/LICENSE')
html = html
  .replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]*>/g, '')
  .replace(/<script type="module"[^>]*><\/script>/, '')
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>/* ' + license + ' */\n' + css + '</style>')
  .replace(
    '</body>',
    () => '<script type="module">\n' + js.replaceAll('</script', '<\\/script') + '</script></body>',
  )
writeFileSync('dist/Hotel-Tycoon.html', html)
writeFileSync('dist/FONT-LICENSE.txt', license)
