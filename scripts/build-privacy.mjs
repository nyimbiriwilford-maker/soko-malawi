import { writeFileSync } from 'node:fs'
import { PRIVACY_SECTIONS, LEGAL } from '../src/constants/legal.js'
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const body = PRIVACY_SECTIONS.map(s => `<h2>${esc(s.title)}</h2><p>${esc(s.body).replace(/\n/g, '<br>')}</p>`).join('\n')
writeFileSync('public/privacy.html', `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Privacy Policy | SokoMw</title>
<style>body{font:16px/1.65 system-ui,sans-serif;max-width:68ch;margin:0 auto;padding:24px;color:#17211b;background:#fff}h2{font-size:1.15rem;margin-top:2em}</style></head>
<body><a href="/">SokoMw home</a><h1>SokoMw Privacy Policy</h1><p>Effective ${LEGAL.effectiveDate}</p>
${body}
</body></html>
`)
