import { createRequire } from 'node:module'
const require = createRequire('/Users/camen/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/')
const { chromium, webkit } = require('playwright-core')
const [engine, port, theme = 'light'] = process.argv.slice(2)
const shots = process.env.SHOTS || '/tmp/work-page-shots'
const browser = engine === 'webkit'
  ? await webkit.launch({ executablePath: `${process.env.HOME}/Library/Caches/ms-playwright/webkit-2370/pw_run.sh` })
  : await chromium.launch({ executablePath: `${process.env.HOME}/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell` })
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: theme })
const page = await context.newPage()
const problems = []
page.on('console', (message) => { if (message.type() === 'error') problems.push(`console: ${message.text()}`) })
page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}\n${error.stack}`))
for (const view of ['focus', 'everything']) {
  await page.goto('about:blank')
  await page.goto(`http://localhost:${port}/#view=${view}`)
  await page.waitForSelector('#view > *', { timeout: 8000, state: 'attached' }).catch(() => problems.push(`${view}: nothing drawn`))
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${shots}/${engine}-${theme}-${view}.png` })
  const error = await page.evaluate(() => (document.getElementById('page-error') || {}).textContent || '')
  if (error) problems.push(`${view}: ${error}`)
}
console.log(problems.length ? problems.join('\n') : 'no errors')
await browser.close()
