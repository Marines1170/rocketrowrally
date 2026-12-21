import { createServer } from 'node:http'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { extname, join, normalize, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { chromium } from 'playwright-core'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
if (!existsSync(join(dist, 'index.html'))) {
  const built = spawnSync(process.execPath, [join(root, 'scripts/build.mjs')], { stdio: 'inherit' })
  if (built.status !== 0) process.exit(built.status ?? 1)
}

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

try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.waitForSelector('text=Rocket Row Rally')
  const body = await page.locator('body').innerText()
  assert(body.includes('Rocket Row Rally'), 'Game title missing on load')
  assert(!/Grok|Cursor/.test(body), 'Unexpected Grok/Cursor branding on screen')
  assert(body.includes('More from Delavido Labs'), 'Delavido Labs footer missing')

  const charge = page.locator('text=/Charge \\d\\/6|Mega Rocket charge \\d\\/6/')
  await charge.first().waitFor()
  const chargeText = await charge.first().innerText()
  assert(/^Charge \d\/6$/.test(chargeText), `Narrow charge label should stay short, got "${chargeText}"`)
  const chargeBox = await charge.first().boundingBox()
  assert(chargeBox && chargeBox.height <= 28, `Charge label wrapped too far: ${chargeBox?.height}`)

  await page.getByRole('button', { name: 'Pause game' }).click()
  await page.getByRole('button', { name: 'Continue' }).waitFor()
  await page.getByRole('button', { name: 'Exit' }).waitFor()
  assert(await page.getByText('Paused').isVisible(), 'Pause screen missing')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByText('Paused').waitFor({ state: 'hidden' })

  await page.getByRole('button', { name: 'Pause game' }).click()
  await page.getByRole('button', { name: 'Exit' }).click()
  await page.getByRole('button', { name: 'Continue' }).waitFor()

  await page.reload({ waitUntil: 'networkidle' })
  await page.getByText('Welcome back!').waitFor()
  await page.getByRole('button', { name: 'Continue' }).waitFor()
  await page.getByRole('button', { name: 'Exit' }).waitFor()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByText('Welcome back!').waitFor({ state: 'hidden' })

  await page.getByRole('button', { name: '★ Pro' }).click()
  await page.getByText('$4.99').waitFor()
  await page.getByRole('button', { name: 'Continue' }).click()

  const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  await desktop.goto(base, { waitUntil: 'networkidle' })
  const desktopCharge = desktop.locator('text=/Mega Rocket charge \\d\\/6/')
  await desktopCharge.first().waitFor()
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
console.log('UI verification passed')
