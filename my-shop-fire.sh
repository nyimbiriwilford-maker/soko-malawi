python3 - <<'EOF' && npm run build
import re
p='src/pages/ShopPage.jsx'
s=open(p,encoding='utf-8',newline='').read()
svg="<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 36'><path fill='%23FF6A1A' d='M17 1c1 7 11 11 11 21 0 8-5.500 13-12 13S4 30 4 23c0-5 2.500-8.500 5-11 0 3 1.500 5 3.500 5.500C11 11 13 5 17 1z'/><path fill='%23FFC93C' d='M16.500 16c1 4.500 6.500 7 6.500 12 0 4-3 7-7 7s-7-3-7-6.500c0-3 1.500-5 3-6.500.3 2 1.300 3 2.500 3.200-.5-3.700.3-6.700 2-9.200z'/></svg>"
rule=' @media (min-width: 901px) { .sp-root .sp-badge-stack > .sp-flash-fire { width: 26px; height: 30px; font-size: 0; border-radius: 0; box-shadow: none; background: url("data:image/svg+xml,'+svg+'") center / contain no-repeat; filter: drop-shadow(0 1px 3px rgba(0,0,0,.35)); } }'
if 'FF6A1A' in s: print('already done')
else:
    s,n=re.subn(r'(\.sp-img-ph \{ color: #9AA69F; \}[^\r\n]*)', lambda m:m.group(1)+rule, s, count=1)
    assert n==1
    open(p,'w',encoding='utf-8',newline='').write(s); print('edited',p)
EOF
