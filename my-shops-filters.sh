python3 - <<'EOF' && npm run build
import re
p='src/pages/ShopsPage.jsx'
s=open(p,encoding='utf-8',newline='').read()
R='.sps-root.sps-root '
P=R+'.sps-drawer '
css=['  /* shops-filters */','  @media (max-width: 900px) {',
 'body:has(.sps-drawer.open) #bottom-nav, body:has(.sps-drawer.open) .sokobot-launcher { display: none !important; }',
 R+'.sps-drawer { z-index: 10000; }',
 P+'.sps-drawer-panel { display: flex; flex-direction: row; flex-wrap: wrap; align-content: flex-start; gap: 8px; max-height: 85dvh; overflow-y: auto; padding: 8px 16px 0; box-sizing: border-box; border-radius: 22px 22px 0 0; background: #fff; }',
 P+'.sps-drawer-handle { flex: 0 0 36px; height: 4px; margin: 0 calc(50% - 18px); }',
 P+'.sps-drawer-head { flex: 0 0 100%; display: flex; align-items: center; justify-content: space-between; margin: 0; padding: 0; border: 0; }',
 P+'.sps-drawer-head h3 { font-size: 17px; margin: 0; }',
 P+'.sps-drawer-close { width: 34px; height: 34px; min-height: 0; padding: 0; border: 0; border-radius: 50%; background: #EEF2EF; }',
 P+'.sps-section-title { flex: 0 0 100%; margin: 10px 0 0; padding: 0; font-size: 13px; font-weight: 700; text-transform: none; letter-spacing: 0; color: #101814; }',
 P+'.sps-filter-item { width: auto; min-height: 36px; margin: 0; padding: 0 14px; display: inline-flex; align-items: center; border: 1px solid #E2E8E4; border-radius: 999px; background: #fff; font-size: 13px; font-weight: 600; color: #46534C; }',
 P+'.sps-filter-item.active { background: #EAF5EF; border-color: #1A7A4A; color: #0D4A2C; }',
 P+'.fi-icon, '+P+'.fi-dot { display: none; }',
 P+'.sps-drawer-actions { flex: 0 0 100%; position: sticky; bottom: 0; display: flex; gap: 10px; margin: 10px 0 0; padding: 12px 0 calc(12px + env(safe-area-inset-bottom, 0px)); background: #fff; border-top: 1px solid #EDF1EE; }',
 P+'.sps-drawer-actions button { height: 46px; border-radius: 999px; }',
 P+'.sps-drawer-clear { flex: 1; border: 1px solid #E2E8E4; background: #fff; }',
 P+'.sps-drawer-apply { flex: 2; border: 0; background: #1A7A4A; color: #fff; }',
 '  }','']
if 'shops-filters */' in s: print('already done')
else:
    nl='\r\n' if '\r\n' in s else '\n'
    m=re.search(r'\.sps-results-count \{ font-size: 12\.5px !important; \}\r?\n  \}\r?\n',s)
    assert m
    s=s[:m.end()]+nl.join(css)+s[m.end():]
    open(p,'w',encoding='utf-8',newline='').write(s); print('edited',p)
EOF
