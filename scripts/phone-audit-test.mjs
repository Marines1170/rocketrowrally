import { createServer } from 'node:http'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { extname, join, normalize, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { chromium } from 'playwright-core'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const built = spawnSync(process.execPath, [join(root, 'scripts/build.mjs')], { stdio: 'inherit' })
if (built.status !== 0) process.exit(built.status ?? 1)

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
}

const server = createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0])
  let file = join(dist, url === '/' ? 'index.html' : url)
  file = normalize(file)
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) {
    res.writeHead(404)
    res.end('Not found')
    return
  }
  res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' })
  res.end(readFileSync(file))
})

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const { port } = server.address()
const base = `http://127.0.0.1:${port}`

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-gpu'],
})

const failures = []
function assert(cond, message) {
  if (!cond) failures.push(message)
}

function overlaps(a, b) {
  if (!a || !b) return false
  return !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y)
}

try {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } })
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') pageErrors.push(msg.text())
  })

  await page.goto(base, { waitUntil: 'networkidle' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })
  const home = page.getByTestId('home-screen')
  await home.waitFor()
  await home.getByRole('button', { name: 'Levels' }).click()
  await page.getByText('Space Missions').waitFor()
  const levelsText = await page.locator('body').innerText()
  assert(!levelsText.includes('Family Test'), 'Levels screen must not show a public Family Test button')
  assert(!levelsText.includes('All 50 levels unlocked'), 'Regular players should not start with every level unlocked')
  const locked = page.getByRole('button', { name: /Level 2 / })
  assert(await locked.isVisible(), 'Level 2 should stay visible but locked for regular players')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByText('Space Missions').waitFor({ state: 'hidden' })

  await page.getByRole('button', { name: '★ Pro' }).click()
  await page.getByText('$4.99').waitFor()
  const proText = await page.locator('body').innerText()
  assert(proText.includes('All 50 Space Mission levels'), 'Pro screen should say All 50 Space Mission levels')
  assert(!proText.includes('100+'), 'Pro screen should not mention 100+ levels')
  assert(proText.includes('one-time unlock'), 'Pro screen should keep the one-time $4.99 price')
  await page.getByRole('button', { name: 'Continue' }).click()

  await page.getByRole('button', { name: 'Classic' }).click()
  if (await home.isVisible().catch(() => false)) {
    await home.getByRole('button', { name: 'Classic' }).click()
    await home.waitFor({ state: 'hidden' })
  }
  await page.getByTestId('rotate-hint').waitFor()
  await page.waitForFunction(() => window.__rrr && window.__rrr.current && window.__rrr.current.layout.cell > 0)

  const charge = page.getByTestId('charge-meter')
  await charge.waitFor()
  const chargeBox = await charge.boundingBox()
  const chargeText = await charge.innerText()
  assert(/Charge \d\/6/.test(chargeText), `Charge label missing, got "${chargeText}"`)
  assert(chargeBox && chargeBox.x >= 0 && chargeBox.x + chargeBox.width <= 375, `Charge counter clipped at 375px: ${JSON.stringify(chargeBox)}`)
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }))
  assert(overflow.scrollWidth <= overflow.innerWidth + 1, `Horizontal overflow at 375px: ${JSON.stringify(overflow)}`)

  const hintBox = await page.getByTestId('rotate-hint').boundingBox()
  const canvasBox = await page.locator('canvas').boundingBox()
  const rotateBox = await page.getByTestId('rotate-button').boundingBox()
  const hudBox = await page.getByText('SCORE', { exact: true }).boundingBox()
  const tipBox = await page.getByText('Drag shapes onto the grid').boundingBox().catch(() => null)
  assert(hintBox && hintBox.x >= 0 && hintBox.x + hintBox.width <= 375 && hintBox.y + hintBox.height <= 812, `Rotate tip clipped at 375x812: ${JSON.stringify(hintBox)}`)
  assert(canvasBox && hintBox.y >= canvasBox.y + canvasBox.height - 1, 'Rotate tip should sit below the tray')
  assert(!overlaps(hintBox, canvasBox), 'Rotate tip should not cover the board or tray pieces')
  assert(!overlaps(hintBox, rotateBox), 'Rotate tip should not cover the Rotate button')
  assert(!overlaps(hintBox, hudBox), 'Rotate tip should not cover the HUD')
  if (tipBox) assert(!overlaps(hintBox, tipBox), 'Rotate tip should not cover gameplay instructions')

  await page.getByRole('button', { name: 'Dismiss rotate hint' }).click()
  await page.evaluate(() => {
    const state = window.__rrr.current
    state.over = true
    state.reviveUsed = true
    state.paused = false
    state.resumePrompt = false
    state.score = 180
  })
  await page.getByText('Game over').waitFor()
  await page.getByTestId('share-score').waitFor()
  await page.getByTestId('trivia-tumble').waitFor()
  await page.getByTestId('level-signup').waitFor()
  assert(await page.getByTestId('trivia-tumble').getAttribute('href') === 'https://triviatumble.com/', 'Trivia Tumble href mismatch')
  const signupNote = await page.getByTestId('level-signup').innerText()
  assert(signupNote.includes('Get new levels first.'), 'Signup card copy missing')
  assert(signupNote.includes('Privacy Policy'), 'Signup Privacy Policy helper missing')
  await page.getByTestId('level-signup').locator('input').fill('not-an-email')
  await page.getByRole('button', { name: 'Join' }).click()
  assert((await page.getByTestId('level-signup').innerText()).includes('Enter a valid email address.'), 'Invalid emails should be rejected')

  await page.getByRole('button', { name: 'Exit' }).click()
  await home.waitFor()
  await home.getByRole('button', { name: 'Daily' }).click()
  await home.waitFor({ state: 'hidden' })
  await page.waitForFunction(() => window.__rrr && window.__rrr.current && window.__rrr.current.mode === 'daily')
  await page.getByTestId('daily-streak-header').waitFor()
  await page.evaluate(() => {
    const state = window.__rrr.current
    state.banner = true
    state.won = true
    state.score = 2600
    state.over = false
  })
  await page.getByText('Daily target beaten!').waitFor()
  await page.getByTestId('daily-streak').waitFor()
  assert((await page.getByTestId('daily-streak').innerText()).includes('day streak'), 'Daily completion should show the streak badge')

  await page.goto(base + '/?familytest=1', { waitUntil: 'networkidle' })
  await page.getByTestId('home-screen').waitFor()
  assert(await page.evaluate(() => localStorage.getItem('rrr_familytest_v1')) === '1', '?familytest=1 should persist tester unlock')
  await page.getByTestId('home-screen').getByRole('button', { name: 'Levels' }).click()
  await page.getByText('Space Missions').waitFor()
  assert((await page.locator('body').innerText()).includes('All 50 levels unlocked'), 'Tester unlock should open all 50 levels')
  assert(!(await page.locator('body').innerText()).includes('Family Test'), 'Tester unlock must not restore a public Family Test button')

  await page.goto(base + '/?familytest=0', { waitUntil: 'networkidle' })
  assert(await page.evaluate(() => localStorage.getItem('rrr_familytest_v1')) === '0', '?familytest=0 should clear tester unlock')

  await page.goto(base, { waitUntil: 'networkidle' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })
  const beta = page.getByTestId('home-screen').getByLabel('Beta version')
  for (let i = 0; i < 5; i++) await beta.click()
  await page.getByTestId('tester-toast').waitFor()
  assert((await page.getByTestId('tester-toast').innerText()).includes('Tester mode enabled'), 'Five taps on BETA should enable tester mode')
  await page.waitForTimeout(600)
  await page.getByTestId('home-screen').waitFor()
  assert(await page.evaluate(() => localStorage.getItem('rrr_familytest_v1')) === '1', 'BETA five-tap should persist tester mode')

  assert(pageErrors.length === 0, `Phone audit console/page errors: ${pageErrors.join(' | ')}`)
} catch (error) {
  failures.push(error instanceof Error ? error.message : String(error))
} finally {
  await browser.close()
  server.close()
}

if (failures.length) {
  console.error(failures.map((item) => `FAIL: ${item}`).join('\n'))
  process.exit(1)
}
console.log('Phone audit verification passed')
