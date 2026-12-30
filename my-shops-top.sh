
python3 - <<'EOF' && npm run build
import re
p='src/pages/ShopsPage.jsx'
s=open(p,encoding='utf-8',newline='').read()
if 'sps-sub-phone' in s: print('already done'); raise SystemExit
old='<p>Discover trusted shops and verified businesses across Malawi.</p>'
assert s.count(old)==1
s=s.replace(old,'<p><span className="sps-sub-wide">Discover trusted shops and verified businesses across Malawi.</span><span className="sps-sub-phone">{totalCount.toLocaleString()} {totalCount === 1 ? \'shop\' : \'shops\'} across Malawi</span></p>')
R='.sps-root.sps-root.sps-root '
css=['  /* shops-top */','  .sps-sub-phone { display: none; }','  @media (max-width: 900px) {',
 R+'.sps-sub-wide, '+R+'.sps-results-row { display: none; }',
 R+'.sps-sub-phone { display: inline; }',
 R+'.sps-title-row { margin-bottom: 12px; }',
 R+'.sps-title-row h1 { font-size: 24px; letter-spacing: -.4px; line-height: 1.15; }',
 R+'.sps-title-row p { display: block; margin: 2px 0 0; font-size: 12.5px; color: #68756E; }',
 R+'.sps-open-shop-btn { height: 34px; padding: 0 12px; font-size: 12.5px; }',
 R+'.sps-filter-bar { position: relative; padding: 0; margin: 0 0 10px; }',
 R+'.sps-filter-search-wrap input { height: 46px; padding: 0 56px 0 40px; border: 1px solid #E2E8E4; border-radius: 999px; background: #fff; box-shadow: 0 2px 10px rgba(16,24,20,.05); font-size: 16px; }',
 R+'.sps-filter-search-icon { left: 14px; right: auto; }',
 R+'.sps-mobile-filter-btn { position: absolute; right: 5px; top: 5px; width: 36px; height: 36px; border: 0; border-radius: 50%; background: #EAF5EF; color: #1A7A4A; box-shadow: none; }',
 R+'.sps-chips { margin: 0 0 12px; padding: 0; }',
 R+'.sps-chips-scroll { gap: 6px; padding: 0; }',
 R+'.sps-chip { height: 32px; padding: 0 12px; gap: 5px; border: 1px solid #E2E8E4; border-radius: 999px; background: #fff; color: #46534C; font-size: 12.5px; box-shadow: none; }',
 R+'.sps-chip.active { background: #EAF5EF; border-color: #1A7A4A; color: #0D4A2C; }',
 '  }','']
nl='\r\n' if '\r\n' in s else '\n'
m=re.search(r'\.sps-results-count \{ font-size: 12\.5px !important; \}\r?\n  \}\r?\n',s)
assert m
s=s[:m.end()]+nl.join(css)+s[m.end():]
open(p,'w',encoding='utf-8',newline='').write(s); print('edited',p)
EOF
