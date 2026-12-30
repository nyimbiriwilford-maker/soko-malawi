python3 - <<'EOF' && npm run build
import re
p='src/pages/ShopsPage.jsx'
s=open(p,encoding='utf-8',newline='').read()
nl='\r\n' if '\r\n' in s else '\n'
s=s.replace('\r\n','\n')
if 'function ShopRow' in s: print('already done'); raise SystemExit
comp='''// Phone shop card: identity, one action, and a preview of what the shop sells
function ShopRow({ shop, isOwner, following, onFollow, onOpen }) {
  const [items, setItems] = useState(null)
  useEffect(() => {
    let alive = true
    const match = shop.owner_id ? `shop_id.eq.${shop.id},seller_id.eq.${shop.owner_id}` : `shop_id.eq.${shop.id}`
    supabase.from('listings')
      .select('id, title, price, price_type, images, flash_sale_price, flash_sale_expires_at')
      .or(match).in('status', ['published', 'active'])
      .order('created_at', { ascending: false }).limit(3)
      .then(({ data }) => { if (alive) setItems(data || []) })
    return () => { alive = false }
  }, [shop.id, shop.owner_id])

  const price = i => {
    if (i.price_type === 'free' || i.price === 0) return 'Free'
    const flash = Number(i.flash_sale_price) > 0 && (!i.flash_sale_expires_at || new Date(i.flash_sale_expires_at) > new Date())
    const v = flash ? i.flash_sale_price : i.price
    return v == null ? '' : `MK ${Number(v).toLocaleString()}`
  }
  const followers = shop.follower_count || 0

  return (
    <article className="sr" onClick={onOpen}>
      <div className="sr-top">
        <div className="sr-logo">{shop.logo_url ? <img src={shop.logo_url} alt="" /> : initials(shop.name)}</div>
        <div className="sr-info">
          <div className="sr-name"><span>{shop.name}</span>{shop.is_verified && <Icon.Check />}</div>
          <div className="sr-sub">{shop.category || 'General'} · {shop.district || shop.city || 'Malawi'}</div>
          <div className="sr-sub">
            {shop.rating > 0 && <><b>★ {shop.rating}</b> · </>}
            {followers} {followers === 1 ? 'follower' : 'followers'}
          </div>
        </div>
        <button type="button" className={`sr-btn${following ? ' on' : ''}`} onClick={isOwner ? undefined : onFollow}>
          {isOwner ? 'Manage' : following ? 'Following' : 'Follow'}
        </button>
      </div>
      {(items === null || items.length > 0) && (
        <div className="sr-items">
          {(items || [0, 1, 2]).map(i => (
            <div key={i.id ?? i} className="sr-item">
              {i.images?.[0] && <img src={i.images[0]} alt={i.title} loading="lazy" />}
              {i.id && <span>{price(i)}</span>}
            </div>
          ))}
        </div>
      )}
    </article>
  )
}

'''
i=s.index('function initials(name)')
s=s[:i]+comp+s[i:]
old='{shops.map(shop => (\n                <div key={shop.id} className="sps-shop-card"'
assert s.count(old)==1, 'card list not found'
s=s.replace(old,'''{shops.map(shop => window.matchMedia('(max-width: 900px)').matches ? (
                <ShopRow key={shop.id} shop={shop} isOwner={shop.owner_id === currentUserId} following={!!followingMap[shop.id]}
                  onFollow={e => handleFollow(e, shop)} onOpen={() => navigate(`/shop/${shop.slug}`)} />
              ) : (
                <div key={shop.id} className="sps-shop-card"''')
css='''  /* shop-row */
  .sr { background: #fff; border: 1px solid #E5EAE7; border-radius: 16px; padding: 12px; cursor: pointer; min-width: 0; }
  .sr-top { display: flex; align-items: center; gap: 10px; }
  .sr-logo { width: 52px; height: 52px; flex: 0 0 52px; border-radius: 14px; overflow: hidden; background: #E6F4EC; color: #0D4A2C; display: flex; align-items: center; justify-content: center; font-weight: 800; }
  .sr-logo img, .sr-item img { width: 100%; height: 100%; object-fit: cover; }
  .sr-info { flex: 1; min-width: 0; }
  .sr-name { display: flex; align-items: center; gap: 4px; font-size: 15px; font-weight: 800; color: #101814; }
  .sr-name span, .sr-sub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sr-name svg { flex-shrink: 0; width: 15px; height: 15px; }
  .sr-sub { font-size: 12px; color: #68756E; margin-top: 2px; }
  .sr-sub b { color: #8A5A00; }
  .sr-btn { flex-shrink: 0; height: 32px; padding: 0 12px; border-radius: 999px; border: 0; background: #1A7A4A; color: #fff; font-family: inherit; font-size: 12px; font-weight: 700; cursor: pointer; }
  .sr-btn.on { background: #EDF1EE; color: #101814; }
  .sr-items { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin-top: 10px; }
  .sr-item { position: relative; aspect-ratio: 1; border-radius: 10px; overflow: hidden; background: #EEF2EF; }
  .sr-item span { position: absolute; left: 0; right: 0; bottom: 0; padding: 14px 6px 5px; background: linear-gradient(transparent, rgba(0,0,0,.72)); color: #fff; font-size: 11px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
'''
m=re.search(r'\.sps-results-count \{ font-size: 12\.5px !important; \}\n  \}\n',s)
assert m
s=s[:m.end()]+css+s[m.end():]
open(p,'w',encoding='utf-8',newline='').write(s.replace('\n',nl)); print('edited',p)
EOF
