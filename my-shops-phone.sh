python3 - <<'EOF' && npm run build
import re
p='src/pages/ShopsPage.jsx'
s=open(p,encoding='utf-8',newline='').read()
R='.sps-root.sps-root '
css=['  /* shops-phone */','  @media (max-width: 900px) {',
 R+'.sps-title-row { align-items: center; margin-bottom: 10px; }',
 R+'.sps-title-row h1 { font-size: 22px; margin: 0; }',
 R+'.sps-title-row p, '+R+'.sps-view-toggle, '+R+'.sps-open-shop-short { display: none; }',
 R+'.sps-open-shop-label { display: inline; }',
 R+'.sps-open-shop-btn { height: 38px; padding: 0 14px; border-radius: 999px; background: #1A7A4A; font-size: 13px; white-space: nowrap; }',
 R+'.sps-grid { grid-template-columns: minmax(0, 1fr); gap: 12px; }',
 R+'.sps-shop-card { border-radius: 16px; box-shadow: none; transform: none; }',
 R+'.sps-card-cover { height: 104px; border-radius: 16px 16px 0 0; }',
 R+'.sps-card-logo { width: 56px; height: 56px; bottom: -22px; left: 12px; border-width: 3px; box-shadow: none; }',
 R+'.sps-card-body { display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: 10px; padding: 28px 12px 12px; }',
 R+'.sps-card-body > div { grid-column: 1; margin: 0 0 3px; min-width: 0; }',
 R+'.sps-card-name { font-size: 15px; }',
 R+'.sps-card-category, '+R+'.sps-card-location, '+R+'.sps-card-stats { font-size: 12px; }',
 R+'.sps-card-body > .sps-follow-btn { grid-column: 2; grid-row: 1 / span 4; align-self: center; width: auto; min-width: 92px; min-height: 40px; padding: 0 16px; font-size: 13px; border-radius: 999px; }',
 '  }','']
if 'shops-phone */' in s: print('already done')
else:
    nl='\r\n' if '\r\n' in s else '\n'
    m=re.search(r'\.sps-results-count \{ font-size: 12\.5px !important; \}\r?\n  \}\r?\n',s)
    assert m
    s=s[:m.end()]+nl.join(css)+s[m.end():]
    s=s.replace('{shop.rating && (','{shop.rating > 0 && (')
    open(p,'w',encoding='utf-8',newline='').write(s); print('edited',p)
EOF
