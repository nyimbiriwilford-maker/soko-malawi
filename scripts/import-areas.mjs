// Builds public/mw-areas.json from OpenStreetMap. Run: node scripts/import-areas.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { MALAWI_DISTRICTS } from '../src/constants/malawiDistricts.js'

const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter']
const CACHE = 'scripts/.areas-cache.json' // finished districts, so a re-run continues where it stopped

async function overpass(query) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(SERVERS[attempt % SERVERS.length], {
        method: 'POST', headers: { 'User-Agent': 'SokoMW-area-import' },
        body: new URLSearchParams({ data: `[out:json][timeout:120];${query}` }), signal: AbortSignal.timeout(150000),
      })
      if (!res.ok) throw new Error(`Overpass ${res.status}`)
      return (await res.json()).elements
    } catch (err) {
      if (attempt === 8) throw err
      console.log('  retrying:', err.cause?.code || err.message)
      await new Promise(r => setTimeout(r, 10000))
    }
  }
}

const bounds = await overpass('area["ISO3166-1"="MW"]->.mw;rel(area.mw)["boundary"="administrative"];out tags;')
const out = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {}
const PLACES = '["place"~"^(city|town|suburb|quarter|neighbourhood|village|hamlet|locality)$"]["name"]'
for (const district of MALAWI_DISTRICTS) {
  if (out[district]?.length) continue
  const ids = bounds.filter(b => new RegExp(`^${district}( District| City)?$`, 'i').test(b.tags?.['name:en'] || b.tags?.name || '')).map(b => b.id)
  const names = new Set()
  const queries = ids.map(id => `rel(${id});map_to_area->.a;nwr(area.a)${PLACES};out tags;`)
  // Likoma is an island district without a matching boundary, so search around it
  if (!ids.length && district === 'Likoma') queries.push(`nwr(around:15000,-12.06,34.73)${PLACES};out tags;`)
  for (const q of queries) (await overpass(q)).forEach(p => names.add(p.tags.name.trim()))
  out[district] = [...names].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  writeFileSync(CACHE, JSON.stringify(out))
  console.log(district, out[district].length)
}
if (!Object.values(out).some(a => a.length)) throw new Error('Nothing downloaded; file not written')
writeFileSync('public/mw-areas.json', JSON.stringify(out))
