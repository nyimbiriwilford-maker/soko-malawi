/**
 * Shared top navigation (Home + Looking For + other marketplace pages).
 * Desktop + mobile layout. Only the primary CTA differs per page.
 */
import { useState, useRef, useEffect } from 'react'
import { Image as ImageIcon, Wrench, Search, ChevronRight, Clock, Store, Package, Settings, LogOut } from 'lucide-react'
import { T } from '../constants/tokens'
import { MALAWI_DISTRICTS } from '../constants/malawiDistricts'
import { supabase } from '../lib/supabase'

const Icon = {
  search: (s = 18) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
      <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  ),
  bell: (s = 18) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  ),
  chat: (s = 18) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  ),
  plus: (s = 16) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
      <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  ),
  pin: (s = 13) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z" />
    </svg>
  ),
  x: (s = 14) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
      <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  ),
  shop: (s = 14) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" /><line x1="3" y1="6" x2="21" y2="6" /><path d="M16 10a4 4 0 0 1-8 0" />
    </svg>
  ),
  sliders: (s = 18) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <line x1="21" y1="4" x2="14" y2="4" /><line x1="10" y1="4" x2="3" y2="4" />
      <line x1="21" y1="12" x2="12" y2="12" /><line x1="8" y1="12" x2="3" y2="12" />
      <line x1="21" y1="20" x2="16" y2="20" /><line x1="12" y1="20" x2="3" y2="20" />
      <line x1="14" y1="2" x2="14" y2="6" /><line x1="8" y1="10" x2="8" y2="14" /><line x1="16" y1="18" x2="16" y2="22" />
    </svg>
  ),
}

const SOKO_PILLARS = [
  {
    key: 'marketplace', label: 'Marketplace', path: '/',
    icon: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3 12l9-9 9 9" /><path d="M5 10v10a1 1 0 0 0 1 1h3v-6h6v6h3a1 1 0 0 0 1-1V10" />
      </svg>
    ),
  },
  { key: 'shops', label: 'Shops', path: '/shops', icon: Icon.shop },
  {
    key: 'lookingfor', label: 'People Looking For', path: '/looking-for',
    icon: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
        <circle cx="12" cy="8" r="4" /><path d="M4 21v-1a8 8 0 0 1 16 0v1" />
      </svg>
    ),
    mobileIcon: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
        <circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.2" fill="currentColor" />
      </svg>
    ),
  },

  {
    key: 'services', label: 'Services', path: '/services',
    icon: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <line x1="4" y1="21" x2="4" y2="14" /><line x1="4" y1="10" x2="4" y2="3" />
        <line x1="12" y1="21" x2="12" y2="12" /><line x1="12" y1="8" x2="12" y2="3" />
        <line x1="20" y1="21" x2="20" y2="16" /><line x1="20" y1="12" x2="20" y2="3" />
        <line x1="1" y1="14" x2="7" y2="14" /><line x1="9" y1="8" x2="15" y2="8" /><line x1="17" y1="16" x2="23" y2="16" />
      </svg>
    ),
  },
  {
    key: 'verify', label: 'Verification', path: '/profile',
    icon: (s) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><polyline points="9 12 11 14 15 10" />
      </svg>
    ),
  },
]

function NavIconBtn({ icon, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, background: 'none', border: 'none', cursor: 'pointer', padding: '6px 10px', borderRadius: 12, color: T.gray800, fontSize: 10, fontWeight: 600, transition: 'background 0.15s', fontFamily: 'inherit' }}
      onMouseEnter={e => { e.currentTarget.style.background = T.gray100 }}
      onMouseLeave={e => { e.currentTarget.style.background = 'none' }}
    >
      {icon}<span>{label}</span>
    </button>
  )
}

function AccountMenu({ user, navigate, onClose }) {
  const ref = useRef(null)
  const [slug, setSlug] = useState(user?.shop_slug || null)
  const [name, setName] = useState(user?.full_name || user?.user_metadata?.full_name || '')

  // Some pages pass a basic user, so look up the name and shop when missing
  useEffect(() => {
    if (!user?.id) return
    if (!user.shop_slug) {
      supabase.from('shops').select('slug').eq('owner_id', user.id).maybeSingle()
        .then(({ data }) => { if (data?.slug) setSlug(data.slug) })
    }
    if (!user.full_name) {
      supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle()
        .then(({ data }) => { if (data?.full_name) setName(data.full_name) })
    }
  }, [user?.id])

  useEffect(() => {
    const onDown = (e) => { if (!ref.current?.parentElement.contains(e.target)) onClose() }
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  const go = (path) => { onClose(); navigate(path) }

  async function signOut() {
    onClose()
    if (!window.confirm('Sign out of SokoMw on this device?')) return
    await supabase.auth.signOut()
    window.location.assign('/login')
  }

  const items = [
    { label: slug ? 'My Shop' : 'Create My Shop', icon: Store, onClick: () => go(slug ? `/shop/${slug}` : '/shop-setup') },
    { label: 'My Listings', icon: Package, onClick: () => go('/profile?tab=selling') },
    { label: 'Settings', icon: Settings, onClick: () => go('/profile?tab=settings') },
  ]

  return (
    <div ref={ref} className="soko-menu" role="menu">
      <button type="button" role="menuitem" className="soko-menu-head" onClick={() => go('/profile')}>
        <span className="soko-menu-avatar">
          {user?.avatar_url
            ? <img src={user.avatar_url} alt="" />
            : (name || user?.email || 'S')[0].toUpperCase()}
        </span>
        <span className="soko-menu-who">
          <strong>{name || user?.email || 'My account'}</strong>
          <small>View profile</small>
        </span>
        <ChevronRight size={16} aria-hidden />
      </button>
      <hr />
      {items.map(({ label, icon: ItemIcon, onClick }) => (
        <button key={label} type="button" role="menuitem" className="soko-menu-item" onClick={onClick}>
          <ItemIcon size={18} strokeWidth={1.8} aria-hidden />{label}
        </button>
      ))}
      <hr />
      <button type="button" role="menuitem" className="soko-menu-item is-danger" onClick={signOut}>
        <LogOut size={18} strokeWidth={1.8} aria-hidden />Sign out
      </button>
    </div>
  )
}

/**
 * @param {object} props
 * @param {'marketplace'|'lookingfor'|string} [props.activePillar]
 * @param {string} [props.ctaLabel]  Desktop CTA label (default Sell Now)
 * @param {() => void} [props.onCta]  Desktop CTA click (default → /post)
 * @param {boolean} [props.hideCta]  Hide primary CTA entirely
 */
export default function SokoNav({
  user,
  notifCount = 0,
  search = '',
  setSearch,
  navigate,
  onImageFile,
  animKeywords = [],
  animIdx = 0,
  activeDistrict,
  onDistrictChange,
  onFocusChange,
  activePillar = 'marketplace',
  ctaLabel = 'Sell Now',
  onCta,
  hideCta = false,
  hidePillars = false,
}) {
  const [focused, setFocusedRaw] = useState(false)
  function setFocused(v) { setFocusedRaw(v); onFocusChange?.(v) }
  const [distOpen, setDistOpen] = useState(false)
  const [avatarOpen, setAvatarOpen] = useState(false)
  const [showPostMenu, setShowPostMenu] = useState(false)
  const [isGuest, setIsGuest] = useState(false)
  const [chatCount, setChatCount] = useState(0)
  const postRef = useRef(null)

  useEffect(() => {
    let channel
    let cancelled = false
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { if (!cancelled) setIsGuest(true); return } if (cancelled) return

      const fetchUnread = async () => {
        const { count } = await supabase
          .from('messages')
          .select('*', { count: 'exact', head: true })
          .eq('to_user', user.id)
          .eq('read', false)
        if (!cancelled) setChatCount(count || 0)
      }

      fetchUnread()

      channel = supabase
        .channel(`nav_chat_count_${user.id}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'messages',
            filter: `to_user=eq.${user.id}`,
          },
          fetchUnread,
        )
        .subscribe()
    })

    return () => {
      cancelled = true
      if (channel) supabase.removeChannel(channel)
    }
  }, [])

  useEffect(() => {
    if (!showPostMenu) return
    function onDown(e) {
      if (postRef.current && !postRef.current.contains(e.target)) setShowPostMenu(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [showPostMenu])

  const district = activeDistrict || 'All Districts'
  const fileRef = useRef(null)
  const inputRef = useRef(null)

  const districts = ['All Districts', ...MALAWI_DISTRICTS]
  const kw = animKeywords?.length > 0
    ? animKeywords[animIdx % animKeywords.length]
    : 'Samsung Galaxy A57'

  function handleKey(e) {
    if (e.key === 'Enter' && search.trim()) {
      navigate(`/search?q=${encodeURIComponent(search.trim())}`)
    }
  }

  function handleCta() {
    setShowPostMenu(m => !m)
  }

  const POST_ITEMS = [
    { label: 'Listing', desc: 'Sell a product or item', path: '/post', icon: <ImageIcon size={20} strokeWidth={1.85} /> },
    { label: 'Looking For', desc: 'Post what you need · get offers', path: '/looking-for', state: { openComposer: true }, icon: <Search size={20} strokeWidth={1.85} /> },
    { label: 'Service', desc: 'Offer your skills', path: '/services?tab=post', icon: <Wrench size={20} strokeWidth={1.85} /> },
  ]

 function changeDistrict(d) {
  onDistrictChange?.(d)
  setDistOpen(false)
}

  return (
    <>
    <nav className="soko-nav-glass">
      <style>{`
        .soko-nav-glass {
          position: sticky; top: 0; z-index: 100;
          backdrop-filter: blur(20px) saturate(1.8);
          -webkit-backdrop-filter: blur(20px) saturate(1.8);
          background: rgba(255,255,255,.92);
           border-bottom: 1px solid #eef0f2;
           box-shadow: none;
        }
        .soko-nav-mobile, .soko-search-row, .soko-chips { display: none; }
        .soko-dsearch {
          display: flex; align-items: center; width: 100%; max-width: 620px; height: 44px; padding: 0 5px 0 14px;
          background: #fff; border: 1px solid #dadce0; border-radius: 12px; transition: border-color .15s, box-shadow .15s;
        }
        .soko-dsearch:hover { border-color: #bdc1c6; }
        .soko-dsearch:focus-within { border-color: #0F9D58; box-shadow: 0 0 0 3px rgba(15,157,88,0.14); }
        .soko-dsearch-go {
          width: 34px; height: 34px; flex-shrink: 0; display: grid; place-items: center;
          background: #0F9D58; color: #fff; border: none; border-radius: 9px; cursor: pointer;
        }
        .soko-dsearch-go:hover { background: #0a7a44; }
        .soko-home-link {
          display: flex; align-items: center; gap: 6px; flex-shrink: 0; height: 38px; padding: 0 12px;
          background: none; border: none; border-radius: 10px; cursor: pointer;
          font-family: inherit; font-size: 13.5px; font-weight: 600; color: #374151;
        }
        .soko-home-link:hover { background: #f1f3f4; }
        .soko-inline-links { display: none; }
        .soko-inline-links button {
          background: none; border: none; height: 38px; padding: 0 12px; border-radius: 10px;
          font-family: inherit; font-size: 13.5px; font-weight: 600; color: #374151; white-space: nowrap; cursor: pointer;
        }
        .soko-inline-links button:hover { background: #f1f3f4; }
        .soko-inline-links button.is-active { background: #e8f5ee; color: #0a7a44; }
        @media (min-width: 1100px) {
          .soko-inline-links { display: flex; gap: 2px; flex-shrink: 0; }
          .soko-pillar-row { display: none !important; }
        }
        .soko-menu {
          position: absolute; top: calc(100% + 10px); right: 0; width: 272px; padding: 6px; z-index: 300;
          background: #fff; border: 1px solid #e8eaed; border-radius: 14px; box-shadow: 0 12px 32px rgba(15,23,42,0.14);
        }
        .soko-menu button {
          display: flex; align-items: center; gap: 12px; width: 100%; border: none; background: none;
          border-radius: 10px; cursor: pointer; text-align: left; font-family: inherit; color: #1f2937;
        }
        .soko-menu button:hover, .soko-menu button:focus-visible { background: #f1f3f4; }
        .soko-menu hr { border: none; border-top: 1px solid #eef0f2; margin: 6px 4px; }
        .soko-menu-head { padding: 10px; }
        .soko-menu-avatar {
          width: 40px; height: 40px; flex-shrink: 0; border-radius: 50%; overflow: hidden;
          display: grid; place-items: center; background: #0F9D58; color: #fff; font-weight: 700;
        }
        .soko-menu-avatar img { width: 100%; height: 100%; object-fit: cover; }
        .soko-menu-who { flex: 1; min-width: 0; display: flex; flex-direction: column; }
        .soko-menu-who strong { font-size: 14px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
        .soko-menu-who small { font-size: 12px; color: #6b7280; }
        .soko-menu-item { height: 40px; padding: 0 10px; font-size: 13.5px; font-weight: 500; }
        .soko-menu .soko-menu-item.is-danger { color: #d93025; }
        .soko-menu .soko-menu-item.is-danger:hover { background: #fdecea; }
        .soko-scroll { scrollbar-width: none; }
        .soko-scroll::-webkit-scrollbar { display: none; }
        .soko-quick-scroll { scrollbar-width: none; }
        .soko-quick-scroll::-webkit-scrollbar { display: none; }
        @keyframes sokoBadgeIn {
          from { transform: scale(0.4); opacity: 0; }
          to { transform: scale(1); opacity: 1; }
        }
        .soko-post-item { position: relative; }
        .soko-post-item.is-status { border: 1px solid rgba(15,157,88,0.14); border-radius: 10px; }
        @media (max-width: 768px) {
          .soko-nav-glass { top: 0 !important; background: #fff !important; box-shadow: none !important; }
          .soko-nav-mobile {
            display: flex !important;
            flex-direction: column;
            gap: 8px;
            padding: 10px 14px;
            box-sizing: border-box;
          }
          .soko-search-row { display: block; padding: 10px 14px 0; }
          .soko-search-pill {
            display: flex; align-items: center; gap: 10px; width: 100%; height: 44px; padding: 0 14px;
            background: #f1f3f4; border: none; border-radius: 12px; color: #5f6368;
            font-family: inherit; font-size: 14px; text-align: left; cursor: pointer;
          }
          .soko-search-pill span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
          .soko-chips { display: flex; gap: 8px; padding: 10px 14px 2px; overflow-x: auto; scrollbar-width: none; }
          .soko-chips button {
            display: flex; align-items: center; gap: 6px; flex-shrink: 0; height: 36px; padding: 0 8px; flex: 1 0 auto; justify-content: center;
            background: #fff; border: 1px solid #e8eaed; border-radius: 999px; color: #374151;
            font-family: inherit; font-size: 12.5px; font-weight: 600; cursor: pointer;
          }
          .soko-chips button.is-active { background: #e8f5ee; border-color: #0F9D58; color: #0a7a44; }
          .soko-nav-desktop { display: none !important; }
          .soko-pillar-row { display: none !important; }
        }
        @media (max-width: 360px) {
          .soko-nav-mobile { padding-left: 12px !important; padding-right: 12px !important; gap: 9px !important; }
          .soko-nav-mobile button[aria-label="Notifications"],
          .soko-nav-mobile button[aria-label="My Profile"] { width: 38px; height: 38px; }
        }
        @media (min-width: 769px) {
          .soko-nav-mobile { display: none !important; }
        }
      `}</style>

      {/* ════════════════════ DESKTOP LAYOUT ════════════════════ */}
      <div className="soko-nav-desktop" style={{
        maxWidth: 1400, margin: '0 auto', padding: '10px 20px',
        display: 'flex', alignItems: 'center', gap: 14, minHeight: 64,
      }}>

        {/* Brand */}
        <div onClick={() => navigate('/')} style={{ cursor: 'pointer', flexShrink: 0, userSelect: 'none' }}>
          <div style={{ fontFamily: T.fontDisplay, fontSize: 22, fontWeight: 800, color: T.green, letterSpacing: '-0.5px', lineHeight: 1.1 }}>
            <img src="/brand/logo.png" alt="SokoMW" style={{ height: 36, width: "auto", display: "block" }} />
          </div>
        </div>

        {window.location.pathname !== '/' && (
          <button type="button" className="soko-home-link" onClick={() => navigate('/')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M3 12l9-9 9 9" /><path d="M5 10v10h5v-6h4v6h5V10" />
            </svg>
            Home
          </button>
        )}

        {/* Section links (wide screens) */}
        {!hidePillars && (
          <div className="soko-inline-links">
            {SOKO_PILLARS.filter(p => ['shops', 'lookingfor', 'services'].includes(p.key)).map(p => (
              <button key={p.key} type="button" className={p.key === activePillar ? 'is-active' : ''} onClick={() => navigate(p.path)}>
                {p.key === 'lookingfor' ? 'Looking For' : p.label}
              </button>
            ))}
          </div>
        )}

        {/* Desktop Search */}
        <div style={{ flex: 1, display: 'flex', justifyContent: 'center', minWidth: 0 }}>
        <div className="soko-dsearch">
          <input ref={inputRef} value={search}
            onChange={e => { const val = e.target.value; setSearch?.(val); navigate(`/search?q=${encodeURIComponent(val)}&focus=1`) }}
            onFocus={() => { setFocused(true); navigate('/search?focus=1') }}
            onBlur={() => setFocused(false)}
            onKeyDown={handleKey}
            placeholder="Search products, shops, services…"
            style={{ flex: 1, border: 'none', background: 'transparent', fontSize: 13.5, color: T.gray900, outline: 'none', padding: 0, minWidth: 0, cursor: 'text', fontFamily: 'inherit' }}
          />
          {search && (
            <button type="button" onClick={() => setSearch?.('')}
              style={{ background: T.gray200, border: 'none', borderRadius: '50%', width: 18, height: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: T.gray600, flexShrink: 0, marginRight: 6 }}>
              {Icon.x(9)}
            </button>
          )}
          <button type="button" className="soko-dsearch-go" aria-label="Search" onClick={() => { if (search.trim()) navigate(`/search?q=${encodeURIComponent(search.trim())}`) }}>
            {Icon.search(16)}
          </button>
        </div>
        </div>

        {/* Desktop Action Icons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          {isGuest ? (
            <>
              <button type="button" onClick={() => navigate('/login')}
                style={{ height: 38, padding: '0 18px', fontSize: 13.5, fontWeight: 700, background: '#fff', color: T.green, border: `1.5px solid ${T.green}`, borderRadius: 50, cursor: 'pointer', fontFamily: 'inherit' }}>
                Log in
              </button>
              <button type="button" onClick={() => navigate('/login')}
                style={{ height: 38, padding: '0 18px', fontSize: 13.5, fontWeight: 700, background: '#0F9D58', color: '#fff', border: 'none', borderRadius: 50, cursor: 'pointer', fontFamily: 'inherit' }}>
                Sign up
              </button>
            </>
          ) : (
            <>
          <div style={{ position: 'relative' }}>
            <NavIconBtn icon={Icon.chat(18)} label="Chats" onClick={() => navigate('/chats')} />
            {chatCount > 0 && (
              <span style={{ position: 'absolute', top: 4, right: 6, background: T.red, color: '#fff', borderRadius: '50%', width: 17, height: 17, fontSize: 9, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid #fff' }}>
                {chatCount > 9 ? '9+' : chatCount}
              </span>
            )}
          </div>
          <div style={{ position: 'relative' }}>
            <NavIconBtn icon={Icon.bell(18)} label="Alerts" onClick={() => navigate('/notifications')} />
            {notifCount > 0 && (
              <span style={{ position: 'absolute', top: 4, right: 6, background: T.red, color: '#fff', borderRadius: '50%', width: 17, height: 17, fontSize: 9, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid #fff' }}>
                {notifCount > 9 ? '9+' : notifCount}
              </span>
            )}
          </div>
          {!hideCta && (
            <div ref={postRef} style={{ position: 'relative' }}>
              <button type="button" onClick={handleCta}
                style={{ height: 38, padding: '0 18px', fontSize: 13.5, fontWeight: 700, background: T.green, color: '#fff', border: 'none', borderRadius: 50, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', fontFamily: 'inherit', transition: 'opacity 0.15s', opacity: showPostMenu ? 0.85 : 1 }}>
                {Icon.plus(14)} Post Now
              </button>
              {showPostMenu && (
                <div style={{ position: 'absolute', top: 'calc(100% + 8px)', right: 0, background: T.white, borderRadius: 16, padding: '6px 0', boxShadow: T.shadowLg, minWidth: 240, border: `1px solid ${T.gray200}`, zIndex: 300, overflow: 'hidden' }}>
                  <div style={{ padding: '10px 16px 6px' }}>
                    <span style={{ fontSize: 10, fontWeight: 700, color: T.gray400, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Create</span>
                    <div style={{ fontSize: 14, fontWeight: 700, color: T.gray900, marginTop: 2 }}>What do you want to post?</div>
                  </div>
                  {POST_ITEMS.map((item, i) => (
                    <button key={i} type="button" role="menuitem"
                      className={`soko-post-item${item.status ? ' is-status' : ''}`}
                      onClick={() => { setShowPostMenu(false); navigate(item.path, item.state ? { state: item.state } : undefined) }}
                      style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', padding: '10px 16px', border: 'none', background: item.status ? 'linear-gradient(120deg, rgba(15,157,88,0.06), rgba(249,171,0,0.05))' : 'none', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit', transition: 'background 0.12s' }}
                      onMouseEnter={e => e.currentTarget.style.background = item.status ? 'linear-gradient(120deg, rgba(15,157,88,0.10), rgba(249,171,0,0.08))' : T.gray100}
                      onMouseLeave={e => e.currentTarget.style.background = item.status ? 'linear-gradient(120deg, rgba(15,157,88,0.06), rgba(249,171,0,0.05))' : 'none'}>
                      {item.status ? (
                        <span className="soko-status-ring" aria-hidden="true" style={{ width: 40, height: 40, borderRadius: '50%', padding: 2, background: 'linear-gradient(135deg, #0F9D58 0%, #22a05e 55%, #0a7a44 100%)', boxShadow: '0 2px 8px rgba(15,157,88,0.22)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                          <span style={{ width: '100%', height: '100%', borderRadius: '50%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0F9D58' }}>
                            {item.icon}
                          </span>
                        </span>
                      ) : (
                        <span style={{ width: 36, height: 36, borderRadius: 10, background: T.gray100, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: T.green }}>
                          {item.icon}
                        </span>
                      )}
                      <span style={{ flex: 1 }}>
                        <strong style={{ fontSize: 14, fontWeight: 600, color: item.status ? '#0a7a44' : T.gray900, display: 'block' }}>
                          {item.label}
                        </strong>
                        <span style={{ fontSize: 12, color: T.gray500, display: 'block', marginTop: 1 }}>{item.desc}</span>
                      </span>
                      <ChevronRight size={16} strokeWidth={2.2} style={{ color: item.status ? T.green : T.gray400, flexShrink: 0 }} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <div style={{ position: 'relative' }}>
            <button type="button" onClick={() => setAvatarOpen(o => !o)}
              style={{ width: 38, height: 38, borderRadius: '50%', background: user?.avatar_url ? 'transparent' : `linear-gradient(135deg, ${T.green}, ${T.greenD})`, border: `2px solid ${T.green}`, cursor: 'pointer', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 14, fontWeight: 700, flexShrink: 0, padding: 0 }}>
              {user?.avatar_url
                ? <img src={user.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                : (user?.email?.[0] || user?.full_name?.[0] || 'S').toUpperCase()}
            </button>
            {avatarOpen && <AccountMenu user={user} navigate={navigate} onClose={() => setAvatarOpen(false)} />}
          </div>
            </>
          )}
        </div>

      </div>
      {/* ════════════════════ END DESKTOP LAYOUT ════════════════════ */}

      {/* ════════════════════ MOBILE HEADER ════════════════════ */}
      <div className="soko-nav-mobile">

        {/* Row 1: Logo + Search icon + Notification Bell + Profile */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>

          {/* Logo */}
          <div onClick={() => navigate('/')} style={{ cursor: 'pointer', userSelect: 'none', display: 'flex', alignItems: 'center', height: 40 }}>
            <span style={{ fontFamily: T.fontDisplay, fontSize: 23, fontWeight: 800, color: T.green, letterSpacing: '-0.55px', lineHeight: 1, whiteSpace: 'nowrap' }}>
              <img src="/brand/logo.png" alt="SokoMW" style={{ height: 36, width: "auto", display: "block" }} />
            </span>
          </div>

          {/* Right side: Search + Notification Bell + Profile */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>


            {isGuest ? (
              <button type="button" onClick={() => navigate('/login')}
                style={{ height: 36, borderRadius: 50, padding: '0 14px', fontWeight: 700, fontSize: 13, background: '#0F9D58', color: '#fff', border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}>
                Log in
              </button>
            ) : (
              <>
            {/* Notification Bell */}
            <button
              type="button"
              onClick={() => navigate('/notifications')}
              aria-label="Notifications"
              style={{
                width: 40, height: 40, padding: 0,
                background: 'none', border: 'none',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer', color: '#334155', flexShrink: 0,
                position: 'relative',
                transition: 'transform 0.14s, color 0.14s',
                WebkitTapHighlightColor: 'transparent',
              }}>
              {Icon.bell(20)}
              {notifCount > 0 && (
                <span style={{
                  position: 'absolute', top: 4, right: 4,
                  background: T.red, color: '#fff',
                  borderRadius: '50%', minWidth: 17, height: 17,
                  fontSize: 9.5, fontWeight: 800,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  border: '2px solid #fff', padding: '0 3px',
                  lineHeight: 1,
                  boxShadow: '0 1px 4px rgba(234,67,53,0.35)',
                  animation: 'sokoBadgeIn 0.22s cubic-bezier(0.34,1.4,0.64,1) both',
                }}>
                  {notifCount > 9 ? '9+' : notifCount}
                </span>
              )}
            </button>

              </>
            )}

          </div>
        </div>


      </div>
      {/* ════════════════════ END MOBILE HEADER ════════════════════ */}

      {/* Desktop Pillar Navigation Row */}
      <div className="soko-pillar-row soko-nav-desktop" style={{ borderTop: `1px solid ${T.gray100}`, ...(hidePillars && { display: 'none' }) }}>
        <div style={{ maxWidth: 1400, margin: '0 auto', padding: '0 20px', display: 'flex', alignItems: 'center', gap: 0 }}>
          {SOKO_PILLARS.filter(p => p.key !== 'verify').map(p => {
            const isActive = p.key === activePillar
            return (
              <button key={p.key} type="button" onClick={() => navigate(p.path)}
                style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 6, padding: '10px 16px', background: 'none', border: 'none', borderBottom: isActive ? `2.5px solid ${T.green}` : '2.5px solid transparent', cursor: 'pointer', fontSize: 13.5, fontWeight: isActive ? 700 : 500, color: isActive ? T.green : T.gray800, whiteSpace: 'nowrap', fontFamily: 'inherit' }}>
                <span style={{ color: isActive ? T.green : T.gray600, display: 'flex' }}>{p.icon(15)}</span>
                {p.label}
              </button>
            )
          })}
        </div>
      </div>

    </nav>
    <div className="soko-search-row">
      <button type="button" className="soko-search-pill" aria-label="Search" onClick={() => navigate('/search?focus=1')}>
        {Icon.search(18)}
        <span>{search || 'Search products, shops, services…'}</span>
      </button>
    </div>
    {!hidePillars && window.location.pathname !== '/search' && (
      <div className="soko-chips">
        {SOKO_PILLARS.filter(p => ['shops', 'lookingfor', 'services'].includes(p.key)).map(p => (
          <button key={p.key} type="button" className={p.key === activePillar ? 'is-active' : ''} onClick={() => navigate(p.path)}>
            {p.icon(14)}
            {p.key === 'lookingfor' ? 'Looking For' : p.label}
          </button>
        ))}
      </div>
    )}
    </>
  )
}
