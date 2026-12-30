python3 - <<'EOF' && npm run build
import re
p='src/pages/ShopsPage.jsx'
s=open(p,encoding='utf-8',newline='').read()
R='.sps-root.sps-root '
css=['  /* shops-phone */','  @media (max-width: 900px) {',
 R+'.sps-title-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }',
 R+'.sps-title-row h1 { font-size: 22px; margin: 0; }',
 R+'.sps-title-row p, '+R+'.sps-view-toggle { display: none; }',
 R+'.sps-open-shop-label { display: none !important; }',
 R+'.sps-open-shop-short { display: inline !important; }',
 R+'.sps-open-shop-short::after { content: " shop"; }',
 R+'.sps-open-shop-btn { flex: 0 0 auto; width: auto; min-height: 0; height: 36px; gap: 5px; padding: 0 14px; border-radius: 999px; background: #1A7A4A; font-size: 13px; white-space: nowrap; box-shadow: none; }',
 R+'.sps-filter-bar { display: flex; flex-wrap: nowrap; gap: 8px; margin-bottom: 8px; }',
 R+'.sps-filter-search-wrap { flex: 1; min-width: 0; max-width: none; }',
 R+'.sps-filter-search-wrap input { width: 100%; height: 44px; box-sizing: border-box; border-radius: 12px; }',
 R+'.sps-mobile-filter-btn { position: relative; flex: 0 0 44px; width: 44px; height: 44px; padding: 0; gap: 0; justify-content: center; border-radius: 12px; font-size: 0; }',
 R+'.sps-mobile-filter-btn .sps-filter-badge { position: absolute; top: -5px; right: -5px; font-size: 10px; }',
 R+'.sps-chip { min-height: 0; height: 34px; padding: 0 12px; font-size: 12.5px; }',
 R+'.sps-grid { grid-template-columns: minmax(0, 1fr); gap: 12px; }',
 R+'.sps-shop-card { border-radius: 16px; box-shadow: none; transform: none; }',
 R+'.sps-card-cover { height: 96px; border-radius: 16px 16px 0 0; }',
 R+'.sps-card-logo { width: 60px; height: 60px; bottom: -24px; left: 12px; border-radius: 16px; border-width: 3px; box-shadow: none; }',
 R+'.sps-card-logo img { border-radius: 13px; }',
 R+'.sps-card-body { position: relative; display: block; padding: 34px 12px 12px; }',
 R+'.sps-card-name { font-size: 16px; }',
 R+'.sps-card-name-row { margin: 0 0 2px; }',
 R+'.sps-card-category { display: inline; font-size: 12.5px; }',
 R+'.sps-card-location { display: inline-flex; align-items: center; gap: 3px; margin: 0; font-size: 12.5px; vertical-align: bottom; }',
 R+'.sps-card-category::after { content: " · "; }',
 R+'.sps-card-stats { margin: 4px 0 0; font-size: 12px; }',
 R+'.sps-card-body > .sps-follow-btn { position: absolute; top: 8px; right: 10px; width: auto; min-height: 0; height: 34px; padding: 0 16px; font-size: 12.5px; border-radius: 999px; }',
 R+'.sps-card-body > .sps-follow-btn:not(.following) { border-color: #1A7A4A !important; color: #1A7A4A !important; background: #fff !important; }',
 '  }','']
nl='\r\n' if '\r\n' in s else '\n'
s=re.sub(r'  /\* shops-phone \*/\r?\n  @media[^\r\n]*\r?\n(?:\.sps-root[^\r\n]*\r?\n|\s+\.sps-root[^\r\n]*\r?\n)*  \}\r?\n','',s)
m=re.search(r'\.sps-results-count \{ font-size: 12\.5px !important; \}\r?\n  \}\r?\n',s)
assert m
s=s[:m.end()]+nl.join(css)+s[m.end():]
s=s.replace('{shop.rating && (','{shop.rating > 0 && (')
open(p,'w',encoding='utf-8',newline='').write(s); print('edited',p)
EOF
