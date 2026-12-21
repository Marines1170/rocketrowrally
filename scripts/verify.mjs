import { readFileSync, existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const js = readFileSync(join(root, 'assets/app.js'), 'utf8')
const html = readFileSync(join(root, 'index.html'), 'utf8')
const failures = []

function assert(cond, message) {
  if (!cond) failures.push(message)
}

const syntax = spawnSync(process.execPath, ['--check', join(root, 'assets/app.js')], { encoding: 'utf8' })
assert(syntax.status === 0, `app.js failed syntax check: ${syntax.stderr}`)

assert(js.includes('children:`Continue`'), 'Continue button label is missing')
assert(js.includes('children:`Exit`'), 'Exit button label is missing')
assert(!js.includes('Next Level →'), 'Next Level label should be replaced with Continue')
assert(!js.includes('Back to Game'), 'Back to Game should be Continue on return screens')
assert(js.includes('aria-label:`Pause game`') || js.includes('"aria-label":`Pause game`'), 'Pause control is missing')
assert(js.includes('Welcome back!'), 'Resume screen is missing')
assert(js.includes('rrr_saved_runs_v1'), 'localStorage auto-save key is missing')
assert(js.includes('$4.99'), '$4.99 Pro unlock is missing')
assert(js.includes('https://delavidolabs.com'), 'Delavido Labs link is missing')
assert(js.includes('More from Delavido Labs'), 'More from Delavido Labs link is missing')
assert(js.includes('Rocket Row Rally'), 'Rocket Row Rally branding is missing')
assert(!/Grok Bot|Cursor/.test(js + html), 'Grok Bot / Cursor branding must not appear')
assert(js.includes('max:3.4+Math.random()*1.8'), 'Confetti hang time was not lengthened')
assert(js.includes('Tt(`row`,e,52)'), 'Line-clear confetti burst was not enlarged')
assert(js.includes('dt(2.2,.16)'), 'Mission applause was not lengthened')
assert(js.includes('ot=()=>o.current.sound?(at(),r.current):null'), 'Sound toggle gate is missing')
assert(js.includes('Charge `'), 'Narrow-screen charge label is missing')
assert(js.includes('↻ Rotate'), 'Rotate control is missing')
assert(js.includes('nearestValidPlacement'), 'Magnetic nearest-valid snap is missing')
assert(js.includes('i=1.25'), 'Snap radius 1.25 is missing')
assert(js.includes('(t-u)/110'), 'Drop pop-in is not in the 90-120ms range')
assert(js.includes('cacheCanvasBox'), 'Cached board rect during drag is missing')
assert(js.includes('getCoalescedEvents'), 'Coalesced pointer tracking is missing')
assert(js.includes('lift:e.touch?78:0'), 'Touch finger-lift offset is missing')
assert(html.includes('Rocket Row Rally'), 'Document title branding is missing')
assert(existsSync(join(root, 'CNAME')), 'CNAME is missing')

if (failures.length) {
  console.error(failures.map((item) => `FAIL: ${item}`).join('\n'))
  process.exit(1)
}
console.log('Static verification passed')
