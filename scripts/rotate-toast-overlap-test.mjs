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

async function boxIfPresent(locator) {
  if (await locator.count() === 0) return null
  if (!(await locator.first().isVisible().catch(() => false))) return null
  return locator.first().boundingBox()
}

async function selectFirstPiece(page) {
  await page.waitForFunction(() => window.__rrr && window.__rrr.current && window.__rrr.current.layout.cell > 0)
  const layout = await page.evaluate(() => window.__rrr.current.layout)
  const box = await page.locator('canvas').boundingBox()
  await page.mouse.click(
    box.x + ((layout.W / 6) / layout.W) * box.width,
    box.y + ((layout.ty + layout.th / 2) / layout.H) * box.height,
  )
  await page.getByTestId('rotate-toast').waitFor({ timeout: 8000 })
}

async function boardAndTrayBoxes(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas')
    const rect = canvas.getBoundingClientRect()
    const layout = window.__rrr.current.layout
    const scaleX = rect.width / layout.W
    const scaleY = rect.height / layout.H
    return {
      board: {
        x: rect.left + layout.bx * scaleX,
        y: rect.top + layout.by * scaleY,
        width: 8 * layout.cell * scaleX,
        height: 8 * layout.cell * scaleY,
      },
      tray: {
        x: rect.left,
        y: rect.top + layout.ty * scaleY,
        width: rect.width,
        height: layout.th * scaleY,
      },
    }
  })
}

async function assertMode(page, label) {
  await selectFirstPiece(page)
  const toast = await page.getByTestId('rotate-toast').boundingBox()
  assert(toast, `${label}: first-select rotate tip missing`)
  assert(
    toast && toast.x >= 0 && toast.y >= 0 && toast.x + toast.width <= 375 && toast.y + toast.height <= 812,
    `${label}: rotate tip clipped at 375x812: ${JSON.stringify(toast)}`,
  )
  assert(
    (await page.getByTestId('rotate-toast').innerText()).includes('Tip: Tap a piece again (or ↻) to rotate!'),
    `${label}: rotate tip copy mismatch`,
  )

  const mega = await page.getByRole('button', { name: /Mega/ }).boundingBox()
  const rotate = await page.getByTestId('rotate-button').boundingBox()
  const swap = await page.getByRole('button', { name: /Swap/ }).boundingBox()
  const instructions = await boxIfPresent(page.getByText('Drag shapes onto the grid'))
  const dailyGoal = await boxIfPresent(page.getByText(/Daily target/))
  const missionGoal = await boxIfPresent(page.getByText(/Quantum Rift/))
  const starProgress = await page.getByTestId('star-progress').boundingBox()
  if (label === 'Classic' || label === 'Daily') {
    assert(instructions, `${label}: instructions box missing`)
  }
  if (label === 'Daily') assert(dailyGoal, 'Daily: goal box missing')
  if (label === 'Level 29') assert(missionGoal, 'Level 29: mission goal box missing')
  const { board, tray } = await boardAndTrayBoxes(page)
  const canvas = await page.locator('canvas').boundingBox()

  const targets = [
    ['Mega button', mega],
    ['Rotate button', rotate],
    ['Swap button', swap],
    ['instructions box', instructions],
    ['Daily goal box', dailyGoal],
    ['mission goal box', missionGoal],
    ['star progress', starProgress],
    ['board', board],
    ['tray pieces', tray],
    ['canvas', canvas],
  ]

  for (const [name, box] of targets) {
    if (!box) continue
    assert(!overlaps(toast, box), `${label}: rotate tip overlaps ${name}: tip=${JSON.stringify(toast)} target=${JSON.stringify(box)}`)
  }

  const canvasBox = canvas
  assert(canvasBox && toast.y >= canvasBox.y + canvasBox.height - 1, `${label}: rotate tip should sit below the tray`)
}

try {
  const classic = await browser.newPage({ viewport: { width: 375, height: 812 } })
  await classic.goto(base, { waitUntil: 'networkidle' })
  await classic.evaluate(() => localStorage.clear())
  await classic.reload({ waitUntil: 'networkidle' })
  await classic.getByTestId('home-screen').getByRole('button', { name: 'Classic' }).click()
  await classic.getByTestId('home-screen').waitFor({ state: 'hidden' })
  await assertMode(classic, 'Classic')
  await classic.close()

  const daily = await browser.newPage({ viewport: { width: 375, height: 812 } })
  await daily.goto(base, { waitUntil: 'networkidle' })
  await daily.evaluate(() => localStorage.clear())
  await daily.reload({ waitUntil: 'networkidle' })
  await daily.getByTestId('home-screen').getByRole('button', { name: 'Daily' }).click()
  await daily.getByTestId('home-screen').waitFor({ state: 'hidden' })
  await assertMode(daily, 'Daily')
  await daily.close()

  const levels = await browser.newPage({ viewport: { width: 375, height: 812 } })
  await levels.goto(base + '/?familytest=1', { waitUntil: 'networkidle' })
  await levels.evaluate(() => {
    localStorage.removeItem('rrr_rotate_hint_v1')
    localStorage.removeItem('rrr_saved_runs_v1')
  })
  await levels.reload({ waitUntil: 'networkidle' })
  await levels.getByTestId('home-screen').getByRole('button', { name: 'Levels' }).click()
  await levels.getByText('Space Missions').waitFor()
  await levels.getByRole('button', { name: 'Level 29 Quantum Rift' }).click()
  await levels.getByText('Space Missions').waitFor({ state: 'hidden' })
  await assertMode(levels, 'Level 29')
  await levels.close()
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
console.log('Rotate toast overlap verification passed')
