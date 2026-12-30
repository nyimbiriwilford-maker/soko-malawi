python3 - <<'EOF' && npm run build
p='src/pages/ShopPage.jsx'
s=open(p,encoding='utf-8',newline='').read()
css='''  /* shop-desktop */
  @media (min-width: 901px) {
    .sp-root .sp-stats, .sp-root .sp-sidebar, .sp-root .sp-tab-policies, .sp-root .sp-products-head,
    .sp-root .sp-view-toggle, .sp-root .sp-followers-count, .sp-root .sp-similar-followers,
    .sp-root .sp-listing-body .sp-listing-meta .dot, .sp-root .sp-listing-body .sp-listing-meta .dot + span { display: none !important; }
    .sp-root .sp-m-only { display: block; }
    .sp-root .sp-side-card.sp-m-only { margin-top: 12px; }
    .sp-root .sp-cover { height: clamp(210px, 22vw, 280px); border-radius: 18px 18px 0 0; box-shadow: none; }
    .sp-root .sp-cover:not(:has(img)) { background: repeating-radial-gradient(circle at 18% 130%, transparent 0 17px, rgba(255,255,255,.11) 18px 19px, transparent 20px 26px), repeating-radial-gradient(circle at 86% -40%, transparent 0 17px, rgba(255,214,120,.17) 18px 19px, transparent 20px 26px), radial-gradient(60% 120% at 88% 100%, rgba(244,183,64,.9), transparent 70%), linear-gradient(115deg, #06301F, #0B6B3E 55%, #12804C); }
    .sp-root .sp-shophead-inner { margin-top: 0; border-top: 0; border-radius: 0 0 18px 18px; padding: 18px 22px 18px 196px; min-height: 108px; flex-wrap: nowrap; }
    .sp-root .sp-logo-frame { top: -52px; width: 148px; height: 148px; border-radius: 22px; }
    .sp-root .sp-shop-info { flex: 1; min-width: 0; }
    .sp-root .sp-shophead-right { align-self: center; }
    .sp-root .sp-owner-bar { display: flex; flex-wrap: nowrap; gap: 8px; }
    .sp-root .sp-shop-meta .meta-followers-inline { display: inline !important; }
    .sp-root .sp-shop-meta .meta-followers-inline::before { content: '· '; }
    .sp-root .sp-tabs { position: sticky; top: calc(var(--sp-nav-offset) - 8px); z-index: 40; background: #F6F8F7; }
    .sp-root .sp-main { grid-template-columns: minmax(0, 1fr); padding-bottom: 32px; }
    .sp-root .sp-feature-mini { align-self: flex-end; margin-bottom: 10px; padding: 8px 14px; border: 1px solid #F4B740; border-radius: 10px; background: #FFF8E6; color: #6B4A00; font-family: inherit; font-weight: 700; cursor: pointer; }
    .sp-root .sp-listings-toolbar { flex-wrap: nowrap; }
    .sp-root .sp-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
    .sp-root .sp-listing-card { height: 100%; }
    .sp-root .sp-listing-title { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; min-height: 0; }
    .sp-root .sp-similar-grid { grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); }
  }
  @media (min-width: 1100px) { .sp-root .sp-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
'''
if '/* shop-desktop */' in s: print('already done')
else:
    i=s.index('.sp-img-ph { color: #9AA69F; }'); j=s.index('\n',i)+1
    open(p,'w',encoding='utf-8',newline='').write(s[:j]+css+s[j:]); print('edited',p)
EOF
