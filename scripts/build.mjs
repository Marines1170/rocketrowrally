import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'dist')

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })

for (const name of ['index.html', 'assets', 'manifest.webmanifest', 'robots.txt', 'sitemap.xml', 'CNAME', '.nojekyll']) {
  cpSync(join(root, name), join(out, name), { recursive: true })
}

const b64Dir = join(root, '_b64')
for (const file of readdirSync(b64Dir)) {
  if (!file.endsWith('.b64')) continue
  const dest = join(out, file.slice(0, -4))
  mkdirSync(dirname(dest), { recursive: true })
  writeFileSync(dest, Buffer.from(readFileSync(join(b64Dir, file), 'utf8'), 'base64'))
}

console.log('Built static site in dist/')
