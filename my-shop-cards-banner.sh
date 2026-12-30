python3 - <<'EOF' && npm run build
p='src/pages/ShopPage.jsx'
s=open(p,encoding='utf-8',newline='').read()
css='''  /* shop-cards-banner */
  .sp-root .sp-listing-card { border-radius: 14px; box-shadow: none; height: 100%; }
  .sp-root .sp-listing-body { padding: 10px; gap: 4px; flex: 0 0 auto; }
  .sp-root .sp-listing-title { min-height: 0; font-size: 13.5px; font-weight: 600; }
  .sp-root .sp-listing-price { margin-top: 0; font-size: 15px; font-weight: 800; }
  .sp-root .sp-listing-body .sp-listing-meta { display: flex; flex-wrap: nowrap; overflow: hidden; white-space: nowrap; font-size: 11.5px; }
  .sp-root .sp-verify-banner-inner { flex-wrap: nowrap !important; padding: 8px 12px !important; gap: 10px !important; }
  .sp-root .sp-verify-banner-inner > div:nth-child(2) { min-width: 0 !important; }
  .sp-root .sp-verify-banner-inner > div:nth-child(2) > div:first-child { margin: 0 !important; }
  .sp-root .sp-verify-banner-inner > div:nth-child(2) > div:first-child > span + span,
  .sp-root .sp-verify-banner-inner > div:nth-child(2) > div + div,
  .sp-root .sp-verify-benefits { display: none !important; }
  @media (max-width: 600px) { .sp-root .sp-verify-banner-wrap { padding: 0 10px !important; } .sp-root .sp-verify-banner-inner > div:first-child { display: none !important; } }
'''
if '/* shop-cards-banner */' in s:
    print('already done')
else:
    def swap(old, new):
        global s
        assert s.count(old)==1, 'not found once: '+old
        s=s.replace(old,new)
    swap("{isOwner && !shop.is_verified && (\n        <div className=\"sp-verify-banner-wrap\"".replace('\n','\r\n' if '\r\n' in s else '\n'),
         "{isOwner && !shop.is_verified && !localStorage.getItem('sp-verify-off') && (\n        <div className=\"sp-verify-banner-wrap\"".replace('\n','\r\n' if '\r\n' in s else '\n'))
    swap("onClick={e => e.currentTarget.closest('div[style]').parentElement.style.display = 'none'}",
         "onClick={e => { localStorage.setItem('sp-verify-off', '1'); e.currentTarget.closest('.sp-verify-banner-wrap').style.display = 'none' }}")
    i=s.index('/* shop-desktop */'); i=s.rfind('\n',0,i)+1
    j=s.index('@media (min-width: 1100px) { .sp-root .sp-grid', i); j=s.index('\n',j)+1
    s=s[:j]+css+s[j:]
    open(p,'w',encoding='utf-8',newline='').write(s); print('edited',p)
EOF
