python3 - <<'EOF' && npm run build
import re
p='src/pages/ShopPage.jsx'
s=open(p,encoding='utf-8',newline='').read()
R='.sp-root.sp-root '
css=['@media (min-width: 901px) {',
 'body:has(.sp-root) { background: #F6F8F7; padding-bottom: 0; }',
 '.sp-root.sp-root { background: #F6F8F7; padding-bottom: 0; }',
 '.sp-root.sp-root > div[aria-hidden] { display: none; }',
 R+'.sp-main { padding-bottom: 24px; }',
 R+'.sp-viewall { display: flex; align-items: center; gap: 6px; width: auto; height: 42px; margin: 20px auto 0; padding: 0 26px; border-radius: 999px; box-shadow: none; }',
 R+'.sp-similar-wrap { margin: 0; background: transparent; border: 0; box-shadow: none; }',
 R+'.sp-similar { max-width: 1180px; margin: 0 auto; padding: 0 20px 32px; box-sizing: border-box; }',
 R+'.sp-similar-head { border-top: 1px solid #E3E9E5; padding-top: 20px; margin-bottom: 12px; }',
 R+'.sp-similar-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }',
 R+'.sp-similar-card { align-items: center; gap: 12px; padding: 14px; border-radius: 14px; box-shadow: none; }',
 R+'.sp-similar-avatar { width: 56px; height: 56px; border-radius: 50%; flex-shrink: 0; }',
 R+'.sp-similar-bottom > span[style], '+R+'.sp-similar-followers { display: none !important; }',
 R+'.sp-similar-bottom { justify-content: flex-start; }',
 '}']
if '/* shop-bottom */' in s: print('already done')
else:
    s,n=re.subn(r'(\.sp-img-ph \{ color: #9AA69F; \}[^\r\n]*)', lambda m:m.group(1)+' /* shop-bottom */ '+' '.join(css), s, count=1)
    assert n==1
    open(p,'w',encoding='utf-8',newline='').write(s); print('edited',p)
EOF
