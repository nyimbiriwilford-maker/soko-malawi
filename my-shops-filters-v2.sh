python3 - <<'EOF' && npm run build
import re
p='src/pages/ShopsPage.jsx'
s=open(p,encoding='utf-8',newline='').read()
nl='\r\n' if '\r\n' in s else '\n'
s=s.replace('\r\n','\n')
if 'sps-field' in s: print('already done'); raise SystemExit
s=re.sub(r'  /\* shops-filters \*/\n.*?\n  \}\n','',s,flags=re.S)
a=s.index('<div className={`sps-drawer${mobileFilterOpen')
i=s.index('<div className="sps-section-title"', a)
j=s.index('<div className="sps-drawer-actions">', a)
body='''<div className="sps-fields">
            <label className="sps-field">
              <span>District</span>
              <select value={filterDistrict} onChange={e => { handleFilterDistrict(e.target.value); setPage(1) }}>
                {districtsWithShops.map(d => (
                  <option key={d} value={d}>{d}{d !== 'All Districts' && districtCounts[d] ? ` (${districtCounts[d]})` : ''}</option>
                ))}
              </select>
            </label>
            <label className="sps-field">
              <span>Category</span>
              <select value={filterCat} onChange={e => { handleFilterCat(e.target.value); setPage(1) }}>
                {categoriesWithShops.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </label>
            <label className="sps-field">
              <span>Shop type</span>
              <select value={shopType} onChange={e => handleShopType(e.target.value)}>
                {SHOP_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </label>
            <label className="sps-field">
              <span>Sort by</span>
              <select value={sortBy} onChange={e => { setSortBy(e.target.value); setPage(1) }}>
                {SORT_OPTIONS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </label>
          </div>

          '''
s=s[:i]+body+s[j:]
b=s.index('<div className="sps-drawer-actions">', a)
e=s.index('</div>', b)
seg=s[b:e].replace('Clear all','Reset').replace('Show results',"Show {totalCount} {totalCount === 1 ? 'shop' : 'shops'}")
seg=seg.replace('clearFilters(); setMobileFilterOpen(false)','clearFilters()')
s=s[:b]+seg+s[e:]
R='.sps-root.sps-root '
P=R+'.sps-drawer '
css=['  /* shops-filters */','  @media (max-width: 900px) {',
 'body:has(.sps-drawer.open) #bottom-nav, body:has(.sps-drawer.open) .sokobot-launcher { display: none !important; }',
 R+'.sps-drawer { z-index: 10000; }',
 P+'.sps-drawer-panel { max-height: 85dvh; overflow-y: auto; padding: 8px 16px calc(14px + env(safe-area-inset-bottom, 0px)); border-radius: 22px 22px 0 0; background: #fff; box-sizing: border-box; }',
 P+'.sps-drawer-head { display: flex; align-items: center; justify-content: space-between; margin: 0 0 12px; padding: 0; border: 0; }',
 P+'.sps-drawer-head h3 { font-size: 18px; margin: 0; }',
 P+'.sps-drawer-close { width: 34px; height: 34px; min-height: 0; padding: 0; border: 0; border-radius: 50%; background: #EEF2EF; }',
 P+'.sps-fields { border: 1px solid #E2E8E4; border-radius: 14px; overflow: hidden; }',
 P+'.sps-field { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 52px; padding: 0 6px 0 14px; border-bottom: 1px solid #EDF1EE; }',
 P+'.sps-field:last-child { border-bottom: 0; }',
 P+'.sps-field span { flex-shrink: 0; font-size: 14px; font-weight: 600; color: #101814; }',
 P+'.sps-field select { flex: 1; min-width: 0; height: 50px; padding: 0 8px; border: 0; background: transparent; color: #1A7A4A; font-family: inherit; font-size: 16px; font-weight: 600; text-align: right; text-align-last: right; }',
 P+'.sps-drawer-actions { display: flex; gap: 10px; margin: 14px 0 0; padding: 0; border: 0; }',
 P+'.sps-drawer-actions button { height: 48px; min-height: 0; border-radius: 12px; }',
 P+'.sps-drawer-clear { flex: 1; border: 1px solid #E2E8E4; background: #fff; }',
 P+'.sps-drawer-apply { flex: 2; border: 0; background: #1A7A4A; color: #fff; }',
 '  }','']
m=re.search(r'\.sps-results-count \{ font-size: 12\.5px !important; \}\n  \}\n',s)
assert m
s=s[:m.end()]+'\n'.join(css)+s[m.end():]
open(p,'w',encoding='utf-8',newline='').write(s.replace('\n',nl)); print('edited',p)
EOF
