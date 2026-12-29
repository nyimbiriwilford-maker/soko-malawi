import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { MALAWI_DISTRICTS } from '../src/constants/malawiDistricts.js'

const rows = readFileSync('/tmp/MW.txt', 'utf8').split('\n').filter(Boolean).map(l => l.split('\t'))
const cache = 'scripts/.areas-cache.json'
const out = existsSync(cache) ? JSON.parse(readFileSync(cache, 'utf8')) : {}
for (const d of MALAWI_DISTRICTS) {
  const adm = rows.filter(r => /^ADM[12]$/.test(r[7]) && r[1].replace(/ (District|City)$/i, '').toLowerCase() === d.toLowerCase())
  const places = rows.filter(r => r[6] === 'P' && adm.some(a => a[10] === r[10] && (a[7] === 'ADM1' || a[11] === r[11])))
  out[d] = [...new Set([...(out[d] || []), ...places.map(r => r[1])])].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  console.log(d, out[d].length, adm.length ? '' : '(district not matched)')
}
mkdirSync('public', { recursive: true })
writeFileSync('public/mw-areas.json', JSON.stringify(out))
