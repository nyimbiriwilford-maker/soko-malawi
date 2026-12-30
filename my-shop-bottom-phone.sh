python3 - <<'EOF' && npm run build
import re
p='src/pages/ShopPage.jsx'
s=open(p,encoding='utf-8',newline='').read()
R='.sp-root.sp-root '
css=['@media (max-width: 900px) {',
 R+'.sp-main { padding-bottom: 16px; row-gap: 0; }',
 R+'.sp-viewall { display: flex; align-items: center; gap: 6px; width: auto; height: 40px; margin: 16px auto 0; padding: 0 24px; border-radius: 999px; box-shadow: none; }',
 R+'.sp-similar-wrap { margin: 0; border: 0; box-shadow: none; background: transparent; }',
 R+'.sp-similar { margin: 0; padding-top: 0; }',
 R+'.sp-similar-head { margin: 0 0 12px; padding-top: 16px; border-top: 1px solid #E3E9E5; }',
 R+'.sp-similar-head h3 { font-size: 15px; margin: 0; }',
 R+'.sp-similar-head .sp-similar-all { font-size: 13px; white-space: nowrap; }',
 '}']
if '/* shop-bottom-phone */' in s: print('already done')
else:
    s,n=re.subn(r'(\.sp-img-ph \{ color: #9AA69F; \}[^\r\n]*)', lambda m:m.group(1)+' /* shop-bottom-phone */ '+' '.join(css), s, count=1)
    assert n==1
    open(p,'w',encoding='utf-8',newline='').write(s); print('edited',p)
EOF
