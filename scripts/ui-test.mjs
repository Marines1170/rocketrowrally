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

try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') pageErrors.push(msg.text())
  })
  await page.goto(base, { waitUntil: 'networkidle' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('text=Rocket Row Rally')
  async function enterFromHome(target = page, mode = 'Classic') {
    const home = target.getByTestId('home-screen')
    if (await home.isVisible().catch(() => false)) {
      await home.getByRole('button', { name: mode }).click()
      await home.waitFor({ state: 'hidden' })
    }
    if (mode === 'Levels' && await target.getByText('Space Missions').isVisible().catch(() => false)) {
      await target.getByRole('button', { name: 'Level 1 Countdown' }).click()
      await target.getByText('Space Missions').waitFor({ state: 'hidden' })
    }
  }
  await enterFromHome(page, 'Classic')
  if (await page.getByText('Welcome back!').isVisible().catch(() => false)) {
    await page.getByRole('button', { name: 'Continue' }).click()
    await page.getByText('Welcome back!').waitFor({ state: 'hidden' })
  }
  await page.getByTestId('rotate-hint').waitFor()
  assert(await page.getByTestId('rotate-hint').innerText().then((text) => text.includes('Tap a piece again (or ↻) to rotate')), 'First-time rotate tooltip missing on a fresh session')
  const hintBox = await page.getByTestId('rotate-hint').boundingBox()
  const rotateBox = await page.getByTestId('rotate-button').boundingBox()
  assert(hintBox && hintBox.x >= 0 && hintBox.y >= 0 && hintBox.x + hintBox.width <= 390 && hintBox.y + hintBox.height <= 844, `Rotate tooltip clipped on 390x844: ${JSON.stringify(hintBox)}`)
  await page.waitForFunction(() => window.__rrr && window.__rrr.current && window.__rrr.current.layout.cell > 0)
  const canvasBoxForHint = await page.locator('canvas').boundingBox()
  const tipBanner = page.getByText('Drag shapes onto the grid')
  const tipBox = await tipBanner.boundingBox().catch(() => null)
  assert(hintBox && canvasBoxForHint && hintBox.y >= canvasBoxForHint.y + canvasBoxForHint.height - 1, 'Rotate tooltip should sit below the tray instead of covering gameplay instructions')
  assert(rotateBox && hintBox && hintBox.y >= rotateBox.y + rotateBox.height - 1, 'Rotate tooltip should not cover the Rotate button or HUD')
  if (tipBox && hintBox) {
    const overlap = !(hintBox.y >= tipBox.y + tipBox.height || hintBox.y + hintBox.height <= tipBox.y)
    assert(!overlap, 'Rotate tooltip should not cover the gameplay instruction banner')
  }
  const body = await page.locator('body').innerText()
  assert(body.includes('Rocket Row Rally'), 'Game title missing on load')
  assert(!/Grok|Cursor/.test(body), 'Unexpected Grok/Cursor branding on screen')
  assert(body.includes('More from Delavido Labs'), 'Delavido Labs footer missing')
  assert(body.includes('BETA'), 'BETA badge missing during beta testing')
  assert(body.includes('Privacy Policy'), 'Privacy Policy link missing')
  assert(body.includes('Support'), 'Support link missing')
  assert(!body.includes('Play Again'), 'Play Again should not appear')
  const privacy = page.getByRole('link', { name: 'Privacy Policy' })
  const support = page.getByRole('link', { name: 'Support' })
  assert(await privacy.getAttribute('href') === 'https://delavidolabs.com/privacy', 'Privacy Policy href mismatch')
  assert(await support.getAttribute('href') === 'https://delavidolabs.com/support', 'Support href mismatch')
  const privacyBox = await privacy.boundingBox()
  const supportBox = await support.boundingBox()
  assert(privacyBox && privacyBox.y >= 0 && privacyBox.y + privacyBox.height <= 844, 'Privacy Policy should stay fully visible on 390x844')
  assert(supportBox && supportBox.y >= 0 && supportBox.y + supportBox.height <= 844, 'Support should stay fully visible on 390x844')

  async function assertTouchTarget(locator, label) {
    const box = await locator.boundingBox()
    assert(box && box.height >= 44 && box.width >= 44, `${label} touch target too small: ${box ? `${Math.round(box.width)}x${Math.round(box.height)}` : 'missing'}`)
  }
  await assertTouchTarget(page.getByRole('button', { name: 'Toggle sound' }), 'Sound button')
  await assertTouchTarget(page.getByRole('button', { name: 'Pause game' }), 'Pause button')
  await assertTouchTarget(page.getByRole('button', { name: 'Restart game' }), 'Restart button')
  await assertTouchTarget(page.getByRole('button', { name: '★ Pro' }), 'Pro button')
  await assertTouchTarget(page.getByRole('button', { name: 'Classic' }), 'Classic button')
  await assertTouchTarget(privacy, 'Privacy Policy link')
  await assertTouchTarget(support, 'Support link')

  const charge = page.locator('text=/Charge \\d\\/6|Mega Rocket charge \\d\\/6/')
  await charge.first().waitFor()
  const chargeText = await charge.first().innerText()
  assert(/^Charge \d\/6$/.test(chargeText), `Narrow charge label should stay short, got "${chargeText}"`)
  const chargeBox = await charge.first().boundingBox()
  assert(chargeBox && chargeBox.height <= 28, `Charge label wrapped too far: ${chargeBox?.height}`)

  await page.waitForFunction(() => window.__rrr && window.__rrr.current && window.__rrr.current.layout.cell > 0)
  const canvas = page.locator('canvas')
  const canvasBox = await canvas.boundingBox()
  assert(canvasBox, 'Game canvas missing on phone viewport')

  const readState = () => page.evaluate(() => {
    const state = window.__rrr.current
    return {
      layout: state.layout,
      score: state.score,
      piecesPlaced: state.piecesPlaced,
      selected: state.selected,
      tray: state.tray.map((piece) => piece && { used: piece.used, w: piece.shape.w, h: piece.shape.h, cells: piece.shape.cells }),
      board: state.board,
    }
  })

  async function canvasPoint(x, y) {
    const box = await canvas.boundingBox()
    const state = await readState()
    return {
      x: box.x + (x / state.layout.W) * box.width,
      y: box.y + (y / state.layout.H) * box.height,
    }
  }

  async function dragCanvas(from, to) {
    const start = await canvasPoint(from.x, from.y)
    const end = await canvasPoint(to.x, to.y)
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move((start.x + end.x) / 2, (start.y + end.y) / 2, { steps: 8 })
    await page.mouse.move(end.x, end.y, { steps: 8 })
    await page.mouse.up()
    await page.waitForTimeout(140)
  }

  function firstOpenCell(board, shape) {
    for (let row = 0; row <= 8 - shape.h; row++) {
      for (let col = 0; col <= 8 - shape.w; col++) {
        const fits = shape.cells.every(([dr, dc]) => board[row + dr][col + dc] === 0)
        if (fits) return { row, col }
      }
    }
    return null
  }

  let state = await readState()
  const trayIndex = state.tray.findIndex((piece) => piece && !piece.used)
  assert(trayIndex >= 0, 'No tray piece available to drag')
  const piece = state.tray[trayIndex]
  const slotW = state.layout.W / 3
  const trayFrom = {
    x: trayIndex * slotW + slotW / 2,
    y: state.layout.ty + state.layout.th / 2,
  }
  const open = firstOpenCell(state.board, piece)
  assert(open, 'No open board cell for the first tray piece')
  const dropTo = {
    x: state.layout.bx + (open.col + piece.w / 2) * state.layout.cell,
    y: state.layout.by + (open.row + piece.h / 2) * state.layout.cell,
  }
  await dragCanvas(trayFrom, dropTo)
  state = await readState()
  assert(state.piecesPlaced >= 1, 'Drag-and-drop did not place a piece on the phone board')
  assert(state.score > 0, 'Placing a dragged piece did not score')
  await page.getByTestId('rotate-toast').waitFor()
  assert((await page.getByTestId('rotate-toast').innerText()).includes('Tap a piece again (or ↻) to rotate!'), 'First placement should show the rotate hint toast')

  const nextIndex = state.tray.findIndex((item) => item && !item.used)
  if (nextIndex >= 0) {
    const next = state.tray[nextIndex]
    let occupied = null
    for (let row = 0; row < 8 && !occupied; row++) {
      for (let col = 0; col < 8; col++) {
        if (state.board[row][col]) {
          occupied = { row, col }
          break
        }
      }
    }
    const snapTarget = firstOpenCell(state.board, next)
    if (occupied && snapTarget) {
      const magnetFrom = {
        x: nextIndex * slotW + slotW / 2,
        y: state.layout.ty + state.layout.th / 2,
      }
      // Hover just off the valid cell so magnetic snap has to engage.
      const magnetTo = {
        x: state.layout.bx + (snapTarget.col + next.w / 2) * state.layout.cell + state.layout.cell * 0.45,
        y: state.layout.by + (snapTarget.row + next.h / 2) * state.layout.cell,
      }
      const before = state.piecesPlaced
      await dragCanvas(magnetFrom, magnetTo)
      state = await readState()
      assert(state.piecesPlaced > before, 'Magnetic snap did not pop a piece into a nearby open box')
    }
  }

  await page.getByRole('button', { name: 'Rotate selected piece' }).click()
  state = await readState()
  assert(state.selected !== null, 'Rotate should keep tap-to-select working after a drag')
  await page.getByTestId('rotate-hint').waitFor({ state: 'hidden' })
  const rotateHintFlag = await page.evaluate(() => localStorage.getItem('rrr_rotate_hint_v1'))
  assert(rotateHintFlag === '1', 'Rotating a piece should persist the rotate-hint seen flag')

  await page.evaluate(() => {
    const state = window.__rrr.current
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) state.board[row][col] = col === 3 ? 0 : 1
    }
    state.tray[0] = {
      used: false,
      color: 1,
      shape: { w: 3, h: 1, cells: [[0, 0], [0, 1], [0, 2]], weight: 3 },
    }
    state.tray[1] = { ...state.tray[1], used: true }
    state.tray[2] = { ...state.tray[2], used: true }
    state.selected = 0
    state.rotateFitNudgeUntil = 0
    state.over = false
    state.paused = false
  })
  await page.getByTestId('rotate-fit-nudge').waitFor()
  assert(await page.getByTestId('rotate-fit-nudge').innerText() === '↻ Rotate to fit!', 'Rotate-to-fit nudge missing when a selected piece only fits after spinning')
  await page.getByRole('button', { name: 'Rotate selected piece' }).click()
  await page.getByTestId('rotate-fit-nudge').waitFor({ state: 'hidden' })
  const fitted = await page.evaluate(() => {
    const piece = window.__rrr.current.tray[0]
    return { w: piece.shape.w, h: piece.shape.h }
  })
  assert(fitted.w === 1 && fitted.h === 3, 'Rotate-to-fit should spin the blocked bar into the open column')

  await page.getByRole('button', { name: 'Pause game' }).click()
  await page.getByRole('button', { name: 'Continue' }).waitFor()
  await page.getByRole('button', { name: 'Exit' }).waitFor()
  assert(await page.getByText('Paused').isVisible(), 'Pause screen missing')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByText('Paused').waitFor({ state: 'hidden' })
  assert(!(await page.getByTestId('home-screen').isVisible().catch(() => false)), 'Pause Continue should resume the run')

  await page.getByRole('button', { name: 'Pause game' }).click()
  await page.getByRole('button', { name: 'Exit' }).click()
  await page.getByTestId('home-screen').waitFor()
  assert(await page.getByRole('button', { name: 'Continue saved run' }).isVisible(), 'Pause Exit should return to the title screen with Continue')
  await page.getByRole('button', { name: 'Continue saved run' }).click()
  await page.getByTestId('home-screen').waitFor({ state: 'hidden' })

  await page.reload({ waitUntil: 'networkidle' })
  await page.getByTestId('home-screen').waitFor()
  await page.getByRole('button', { name: 'Continue saved run' }).waitFor()
  await page.getByRole('button', { name: 'Continue saved run' }).click()
  await page.getByTestId('home-screen').waitFor({ state: 'hidden' })
  assert(!(await page.getByTestId('rotate-hint').isVisible().catch(() => false)), 'Returning players should not see the first-time rotate tooltip')

  await page.getByRole('button', { name: '★ Pro' }).click()
  await page.getByText('$4.99').waitFor()
  await page.getByText('All 50 Space Mission levels').waitFor()
  await page.getByText('nothing to buy yet').waitFor()
  await page.getByRole('button', { name: 'Continue' }).click()

  await page.evaluate(() => {
    const state = window.__rrr.current
    state.bonusBurst = { amount: 40, at: performance.now() }
  })
  await page.getByTestId('gold-coin').waitFor()
  await page.getByTestId('points-burst').waitFor()
  assert(await page.getByTestId('points-burst').innerText() === '+40', 'Bonus points burst missing from HUD')

  await page.evaluate(() => {
    const state = window.__rrr.current
    state.over = true
    state.reviveUsed = false
    state.paused = false
    state.resumePrompt = false
  })
  await page.getByText('Game over').waitFor()
  const overText = await page.locator('body').innerText()
  assert(overText.includes('Continue'), 'Game-over Continue missing')
  assert(overText.includes('New run'), 'Game-over new-run Continue missing')
  assert(overText.includes('Free Revive'), 'Game-over revive Continue missing')
  assert(overText.includes('Exit'), 'Game-over Exit missing')
  assert(!overText.includes('Play Again'), 'Play Again still shown on game over')
  assert(overText.includes('Preview of rewarded ad / Pro perk'), 'Revive preview placeholder missing')
  await page.getByRole('button', { name: /Continue \(Free Revive\)/ }).click()
  await page.getByText('Game over').waitFor({ state: 'hidden' })
  const revived = await page.evaluate(() => ({ over: window.__rrr.current.over, reviveUsed: window.__rrr.current.reviveUsed }))
  assert(!revived.over && revived.reviveUsed, 'Free Revive Continue did not resume the run')

  await page.evaluate(() => {
    const state = window.__rrr.current
    state.over = true
    state.reviveUsed = true
    state.paused = false
    state.resumePrompt = false
  })
  await page.getByText('Game over').waitFor()
  await page.getByRole('button', { name: 'Continue and start a new run' }).click()
  await page.getByText('Game over').waitFor({ state: 'hidden' })
  assert(!(await page.getByTestId('home-screen').isVisible().catch(() => false)), 'New-run Continue should start another Classic run')

  await page.evaluate(() => {
    const state = window.__rrr.current
    state.over = true
    state.reviveUsed = true
  })
  await page.getByText('Game over').waitFor()
  await page.getByRole('button', { name: 'Exit' }).click()
  await page.getByTestId('home-screen').waitFor()
  assert(!(await page.getByText('Game over').isVisible().catch(() => false)), 'Classic Game Over Exit should leave the game-over screen')

  await enterFromHome(page, 'Daily')
  await page.evaluate(() => {
    const state = window.__rrr.current
    state.banner = true
    state.won = true
    state.over = false
  })
  await page.getByText('Daily target beaten!').waitFor()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByText('Daily target beaten!').waitFor({ state: 'hidden' })
  await page.evaluate(() => {
    const state = window.__rrr.current
    state.banner = true
    state.won = true
  })
  await page.getByText('Daily target beaten!').waitFor()
  await page.getByRole('button', { name: 'Exit' }).click()
  await page.getByTestId('home-screen').waitFor()

  await enterFromHome(page, 'Levels')
  await page.getByRole('button', { name: 'Pause game' }).click()
  await page.getByText('Paused').waitFor()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByText('Paused').waitFor({ state: 'hidden' })
  await page.evaluate(() => {
    const state = window.__rrr.current
    state.over = true
    state.reviveUsed = false
  })
  await page.getByText(/Game over|Out of Fuel/).waitFor()
  await page.getByRole('button', { name: /Continue \(.*Free Revive\)|Continue \(\+5 Moves/ }).click()
  await page.getByText(/Game over|Out of Fuel/).waitFor({ state: 'hidden' })
  await page.evaluate(() => {
    const state = window.__rrr.current
    state.over = true
    state.reviveUsed = true
  })
  await page.getByText(/Game over|Out of Fuel/).waitFor()
  await page.getByRole('button', { name: 'Continue and retry this mission' }).click()
  await page.getByText(/Game over|Out of Fuel/).waitFor({ state: 'hidden' })
  await page.evaluate(() => {
    const state = window.__rrr.current
    state.over = true
    state.reviveUsed = true
  })
  await page.getByText(/Game over|Out of Fuel/).waitFor()
  await page.getByRole('button', { name: 'Exit' }).click()
  await page.getByTestId('home-screen').waitFor()

  await enterFromHome(page, 'Levels')
  await page.evaluate(() => {
    const state = window.__rrr.current
    state.missionDone = true
    state.missionStars = 2
    state.over = false
  })
  await page.getByText('MISSION COMPLETE').waitFor()
  await page.getByRole('button', { name: 'Continue and replay this mission' }).click()
  await page.getByText('MISSION COMPLETE').waitFor({ state: 'hidden' })
  await page.evaluate(() => {
    const state = window.__rrr.current
    state.missionDone = true
    state.missionStars = 2
  })
  await page.getByText('MISSION COMPLETE').waitFor()
  const levelBefore = await page.evaluate(() => window.__rrr.current.level)
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByText('MISSION COMPLETE').waitFor({ state: 'hidden' })
  const levelAfter = await page.evaluate(() => window.__rrr.current.level)
  assert(levelAfter === levelBefore + 1, `Mission Complete Continue should advance a level, got ${levelBefore} -> ${levelAfter}`)
  await page.evaluate(() => {
    const state = window.__rrr.current
    state.missionDone = true
    state.missionStars = 1
  })
  await page.getByText('MISSION COMPLETE').waitFor()
  await page.getByRole('button', { name: 'Exit' }).click()
  await page.getByTestId('home-screen').waitFor()
  assert(!(await page.getByText('MISSION COMPLETE').isVisible().catch(() => false)), 'Mission Complete Exit should leave the mission screen')

  const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  await desktop.goto(base, { waitUntil: 'networkidle' })
  await desktop.evaluate(() => localStorage.clear())
  await desktop.reload({ waitUntil: 'networkidle' })
  await enterFromHome(desktop, 'Classic')
  if (await desktop.getByText('Welcome back!').isVisible().catch(() => false)) {
    await desktop.getByRole('button', { name: 'Continue' }).click()
    await desktop.getByText('Welcome back!').waitFor({ state: 'hidden' })
  }
  await desktop.getByRole('button', { name: 'Pause game' }).click()
  await desktop.getByRole('button', { name: 'Exit' }).click()
  await desktop.getByTestId('home-screen').waitFor()
  await desktop.getByTestId('home-screen').getByRole('button', { name: 'Classic' }).click()
  await desktop.getByTestId('home-screen').waitFor({ state: 'hidden' })
  const desktopCharge = desktop.locator('text=/Mega Rocket charge \\d\\/6/')
  await desktopCharge.first().waitFor()
  await desktop.waitForFunction(() => window.__rrr && window.__rrr.current && window.__rrr.current.layout.cell > 0)
  const desktopCanvas = desktop.locator('canvas')
  const desktopBox = await desktopCanvas.boundingBox()
  const desktopState = await desktop.evaluate(() => {
    const state = window.__rrr.current
    return { layout: state.layout, tray: state.tray, piecesPlaced: state.piecesPlaced, board: state.board }
  })
  const desktopIndex = desktopState.tray.findIndex((piece) => piece && !piece.used)
  if (desktopBox && desktopIndex >= 0) {
    const shape = desktopState.tray[desktopIndex].shape
    let target = null
    for (let row = 0; row <= 8 - shape.h && !target; row++) {
      for (let col = 0; col <= 8 - shape.w; col++) {
        if (shape.cells.every(([dr, dc]) => desktopState.board[row + dr][col + dc] === 0)) {
          target = { row, col }
          break
        }
      }
    }
    if (target) {
      const slotW = desktopState.layout.W / 3
      const from = {
        x: desktopBox.x + ((desktopIndex * slotW + slotW / 2) / desktopState.layout.W) * desktopBox.width,
        y: desktopBox.y + ((desktopState.layout.ty + desktopState.layout.th / 2) / desktopState.layout.H) * desktopBox.height,
      }
      const to = {
        x: desktopBox.x + ((desktopState.layout.bx + (target.col + shape.w / 2) * desktopState.layout.cell) / desktopState.layout.W) * desktopBox.width,
        y: desktopBox.y + ((desktopState.layout.by + (target.row + shape.h / 2) * desktopState.layout.cell) / desktopState.layout.H) * desktopBox.height,
      }
      await desktop.mouse.move(from.x, from.y)
      await desktop.mouse.down()
      await desktop.mouse.move(to.x, to.y, { steps: 10 })
      await desktop.mouse.up()
      await desktop.waitForTimeout(140)
      const placed = await desktop.evaluate(() => window.__rrr.current.piecesPlaced)
      assert(placed >= 1, 'Desktop drag-and-drop did not place a piece')
    }
  }
  const tapPage = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const tapErrors = []
  tapPage.on('pageerror', (error) => tapErrors.push(error.message))
  tapPage.on('console', (msg) => {
    if (msg.type() === 'error') tapErrors.push(msg.text())
  })
  await tapPage.goto(base, { waitUntil: 'networkidle' })
  await tapPage.evaluate(() => localStorage.clear())
  await tapPage.reload({ waitUntil: 'networkidle' })
  await enterFromHome(tapPage, 'Classic')
  if (await tapPage.getByText('Welcome back!').isVisible().catch(() => false)) {
    await tapPage.getByRole('button', { name: 'Continue' }).click()
    await tapPage.getByText('Welcome back!').waitFor({ state: 'hidden' })
  }
  await tapPage.waitForFunction(() => window.__rrr && window.__rrr.current && window.__rrr.current.layout.cell > 0)
  await tapPage.evaluate(() => {
    const state = window.__rrr.current
    state.tray[0] = {
      used: false,
      color: 1,
      shape: { w: 3, h: 1, cells: [[0, 0], [0, 1], [0, 2]], weight: 3 },
    }
    state.selected = null
    state.rotateHintSeen = true
    state.over = false
    state.paused = false
  })
  async function tapCanvas(page, x, y) {
    const box = await page.locator('canvas').boundingBox()
    const layout = await page.evaluate(() => window.__rrr.current.layout)
    await page.mouse.click(
      box.x + (x / layout.W) * box.width,
      box.y + (y / layout.H) * box.height,
    )
    await page.waitForTimeout(80)
  }
  const tapLayout = await tapPage.evaluate(() => window.__rrr.current.layout)
  const tapSlot = { x: tapLayout.W / 6, y: tapLayout.ty + tapLayout.th / 2 }
  await tapCanvas(tapPage, tapSlot.x, tapSlot.y)
  let tapState = await tapPage.evaluate(() => ({
    selected: window.__rrr.current.selected,
    w: window.__rrr.current.tray[0].shape.w,
    h: window.__rrr.current.tray[0].shape.h,
  }))
  assert(tapState.selected === 0, 'First tap on an unselected tray piece should select it')
  assert(tapState.w === 3 && tapState.h === 1, 'Selecting a tray piece should not rotate it')
  await tapCanvas(tapPage, tapSlot.x, tapSlot.y)
  tapState = await tapPage.evaluate(() => ({
    selected: window.__rrr.current.selected,
    w: window.__rrr.current.tray[0].shape.w,
    h: window.__rrr.current.tray[0].shape.h,
    piecesPlaced: window.__rrr.current.piecesPlaced,
  }))
  assert(tapState.selected === 0, 'Tapping a selected tray piece should keep it selected')
  assert(tapState.w === 1 && tapState.h === 3, 'Tapping a selected tray piece should rotate it 90° clockwise')
  const dragStart = await tapPage.evaluate(() => {
    const layout = window.__rrr.current.layout
    const box = document.querySelector('canvas').getBoundingClientRect()
    return {
      x: box.x + ((layout.W / 6) / layout.W) * box.width,
      y: box.y + ((layout.ty + layout.th / 2) / layout.H) * box.height,
    }
  })
  await tapPage.mouse.move(dragStart.x, dragStart.y)
  await tapPage.mouse.down()
  await tapPage.mouse.move(dragStart.x + 18, dragStart.y - 24, { steps: 6 })
  const dragging = await tapPage.evaluate(() => !!window.__rrr.current.drag)
  await tapPage.mouse.up()
  await tapPage.waitForTimeout(80)
  assert(dragging, 'Moving past the drag threshold should start drag-and-drop instead of rotating')
  const afterDrag = await tapPage.evaluate(() => ({
    w: window.__rrr.current.tray[0].shape.w,
    h: window.__rrr.current.tray[0].shape.h,
  }))
  assert(afterDrag.w === 1 && afterDrag.h === 3, 'A drag should not rotate the piece again')
  assert(tapErrors.length === 0, `Tap-rotate console/page errors: ${tapErrors.join(' | ')}`)
  await tapPage.close()

  const safariPage = await browser.newPage({ viewport: { width: 390, height: 664 } })
  const safariErrors = []
  safariPage.on('pageerror', (error) => safariErrors.push(error.message))
  safariPage.on('console', (msg) => {
    if (msg.type() === 'error') safariErrors.push(msg.text())
  })
  await safariPage.goto(base, { waitUntil: 'networkidle' })
  await safariPage.evaluate(() => {
    localStorage.clear()
    localStorage.setItem('rrr_rotate_hint_v1', '1')
    localStorage.setItem('rrr_familytest_v1', '1')
  })
  await safariPage.reload({ waitUntil: 'networkidle' })
  await safariPage.getByTestId('home-screen').waitFor()
  await safariPage.getByTestId('home-screen').getByRole('button', { name: 'Levels' }).click()
  await safariPage.getByText('Space Missions').waitFor()
  await safariPage.getByRole('button', { name: 'Level 29 Quantum Rift' }).click()
  await safariPage.getByText('Space Missions').waitFor({ state: 'hidden' })
  await safariPage.waitForFunction(() => window.__rrr && window.__rrr.current && window.__rrr.current.layout.cell > 0)
  await safariPage.evaluate(() => {
    window.__rrr.current.score = 45
  })
  await safariPage.waitForTimeout(120)
  const titleBox = await safariPage.getByTestId('game-title').boundingBox()
  const titleText = await safariPage.getByTestId('game-title').innerText()
  const titleFits = await safariPage.getByTestId('game-title').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)
  assert(titleText === 'Rocket Row Rally', `Play header title should stay fully readable, got "${titleText}"`)
  assert(titleFits, 'Play header title should not ellipsize on a 390px iPhone viewport')
  assert(titleBox && titleBox.x >= 0 && titleBox.x + titleBox.width <= 390, 'Play header title should stay on screen')
  const progressText = await safariPage.getByTestId('star-progress').innerText()
  assert(progressText.includes('1,300') || progressText.includes('1300'), `Level 29 progress should use the mission score goal, got "${progressText}"`)
  assert(!progressText.includes('/ 150') && !progressText.includes('/150'), `Level 29 progress must not use the Classic 150 denominator, got "${progressText}"`)
  const rotateBoxSafari = await safariPage.getByTestId('rotate-button').boundingBox()
  const canvasBoxSafari = await safariPage.locator('canvas').boundingBox()
  const trayBottom = await safariPage.evaluate(() => {
    const canvas = document.querySelector('canvas').getBoundingClientRect()
    const layout = window.__rrr.current.layout
    return canvas.top + ((layout.ty + layout.th) / layout.H) * canvas.height
  })
  assert(rotateBoxSafari && rotateBoxSafari.y >= 0 && rotateBoxSafari.y + rotateBoxSafari.height <= 664, `Rotate control clipped on 390x664: ${JSON.stringify(rotateBoxSafari)}`)
  assert(canvasBoxSafari && canvasBoxSafari.y + canvasBoxSafari.height <= 664, `Canvas/tray clipped on 390x664: ${JSON.stringify(canvasBoxSafari)}`)
  assert(trayBottom <= 664, `Piece tray clipped on 390x664, tray bottom ${trayBottom}`)
  const pageOverflow = await safariPage.evaluate(() => ({
    scrollH: document.documentElement.scrollHeight,
    innerH: window.innerHeight,
    bodyOverflow: getComputedStyle(document.body).overflow,
  }))
  assert(pageOverflow.scrollH <= pageOverflow.innerH + 1, `Play screen should not scroll on 390x664: ${JSON.stringify(pageOverflow)}`)
  assert(safariErrors.length === 0, `Safari viewport console/page errors: ${safariErrors.join(' | ')}`)
  await safariPage.close()

  const dismissPage = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const dismissErrors = []
  dismissPage.on('pageerror', (error) => dismissErrors.push(error.message))
  dismissPage.on('console', (msg) => {
    if (msg.type() === 'error') dismissErrors.push(msg.text())
  })
  await dismissPage.goto(base, { waitUntil: 'networkidle' })
  await dismissPage.evaluate(() => localStorage.clear())
  await dismissPage.reload({ waitUntil: 'networkidle' })
  await enterFromHome(dismissPage, 'Classic')
  await dismissPage.getByTestId('rotate-hint').waitFor()
  await dismissPage.getByRole('button', { name: 'Dismiss rotate hint' }).click()
  await dismissPage.getByTestId('rotate-hint').waitFor({ state: 'hidden' })
  assert(await dismissPage.evaluate(() => localStorage.getItem('rrr_rotate_hint_v1')) === '1', 'Dismissing the rotate tooltip should persist the seen flag')
  await dismissPage.reload({ waitUntil: 'networkidle' })
  await dismissPage.getByTestId('home-screen').waitFor()
  if (await dismissPage.getByRole('button', { name: 'Continue saved run' }).isVisible().catch(() => false)) {
    await dismissPage.getByRole('button', { name: 'Continue saved run' }).click()
  } else {
    await enterFromHome(dismissPage, 'Classic')
  }
  await dismissPage.getByTestId('home-screen').waitFor({ state: 'hidden' })
  assert(!(await dismissPage.getByTestId('rotate-hint').isVisible().catch(() => false)), 'Dismissed rotate tooltip should stay gone after reload')
  assert(dismissErrors.length === 0, `Dismiss-path console/page errors: ${dismissErrors.join(' | ')}`)
  await dismissPage.close()

  assert(pageErrors.length === 0, `Phone viewport console/page errors: ${pageErrors.join(' | ')}`)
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
