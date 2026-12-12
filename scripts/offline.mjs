import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== 'sw.js')
  .map((f) => join(f.parentPath, f.name).slice(4).replaceAll('\\', '/'))
  .sort()
const hash = createHash('sha256')
for (const file of files) hash.update(file).update(readFileSync(join('dist', file)))
const source = readFileSync('scripts/sw-template.js', 'utf8')
const key = hash.update(source).digest('hex').slice(0, 14)
writeFileSync('dist/sw.js', source.replace('__VERSION__', key).replace('__ASSETS__', JSON.stringify(files)))
