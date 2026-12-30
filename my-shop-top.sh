python3 - <<'EOF' && npm run build
import re
p='src/pages/ShopPage.jsx'
s=open(p,encoding='utf-8',newline='').read()
R='.sp-root.sp-root '
css=[
 R+'.sp-feature-mini, '+R+'.sp-feature-ad, '+R+'.sp-feature-btn { display: none !important; }',
 '@media (min-width: 901px) {',
 R+'.sp-shophead-inner { padding: 16px 20px 16px 196px; align-items: center; box-shadow: none; }',
 R+'.sp-shop-info { display: flex; flex-wrap: wrap; align-items: center; column-gap: 14px; row-gap: 6px; }',
 R+'.sp-shop-name-row, '+R+'.sp-shop-tagline { flex: 0 0 100%; margin: 0; }',
 R+'.sp-shop-tags, '+R+'.sp-shop-meta { margin: 0; }',
 R+'.sp-shop-name { font-size: 24px; }',
 R+'.sp-shop-meta .meta-joined, '+R+'.sp-shop-meta > span:first-child:not(.star) { display: none; }',
 R+'.sp-shop-meta .meta-followers-inline::before { content: none; }',
 R+'.sp-owner-btn, '+R+'.sp-btn-msg, '+R+'.sp-btn-follow { min-height: 40px; height: 40px; padding: 0 16px; border-radius: 10px; font-size: 13.5px; }',
 R+'.sp-tabs { max-width: 1140px; width: calc(100% - 40px); margin: 12px auto 0; padding: 0 8px; background: #fff; border: 1px solid #E3E9E5; border-radius: 12px; }',
 R+'.sp-main { padding-top: 12px; }',
 R+'.sp-listings-toolbar { gap: 10px; margin-bottom: 14px; }',
 R+'.sp-shop-search { flex: 1 1 auto; position: relative; }',
 R+'.sp-shop-search input { width: 100%; height: 42px; padding: 0 14px 0 42px; box-sizing: border-box; background: #fff; border: 1px solid #E3E9E5; border-radius: 10px; }',
 R+'.sp-shop-search-icon { left: 14px; right: auto; }',
 R+'.sp-sort-select { height: 42px; border: 1px solid #E3E9E5; border-radius: 10px; background-color: #fff; }',
 '}']
if '/* shop-top */' in s: print('already done')
else:
    s,n=re.subn(r'(\.sp-img-ph \{ color: #9AA69F; \}[^\r\n]*)', lambda m:m.group(1)+' /* shop-top */ '+' '.join(css), s, count=1)
    assert n==1
    open(p,'w',encoding='utf-8',newline='').write(s); print('edited',p)
EOF
