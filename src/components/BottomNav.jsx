import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { useNavigate, useLocation } from 'react-router-dom'
import {
  Home,
  Compass,
  Plus,
  MessageCircle,
  UserRound,
  Image as ImageIcon,
  Wrench,
  Search,
  ChevronRight,
  Clock,
} from 'lucide-react'

const ICON = { size: 22, strokeWidth: 1.75 }

/**
 * App-wide mobile bottom nav — professional glass bar + Lucide icons:
 * Home · Explore · Post · Chats · Profile
 */
export default function BottomNav() {
  const navigate = useNavigate()
  const location = useLocation()
  const [showPostMenu, setShowPostMenu] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)

  useEffect(() => {
    let channel
    let cancelled = false
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user || cancelled) return

      const fetchUnread = async () => {
        const { count } = await supabase
          .from('messages')
          .select('*', { count: 'exact', head: true })
          .eq('to_user', user.id)
          .eq('read', false)
        if (!cancelled) setUnreadCount(count || 0)
      }

      fetchUnread()

      channel = supabase
        .channel(`unread_badge_${user.id}`)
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

  const path = location.pathname
  const [scrollHidden, setScrollHidden] = useState(false)

  // Hide the bar on scroll down, show it on scroll up.
  useEffect(() => {
    setScrollHidden(false)
    const lastY = new WeakMap()
    const onScroll = (e) => {
      const el = e.target === document ? document.scrollingElement : e.target
      if (!el || el.closest?.('.sbn-post-menu')) return
      const max = el.scrollHeight - el.clientHeight
      const y = Math.min(Math.max(el.scrollTop, 0), max) // ignore iOS bounce
      const prev = lastY.get(el) ?? 0
      if (y < 60) setScrollHidden(false)
      else if (Math.abs(y - prev) < 8) return // ignore tiny moves
      else setScrollHidden(y > prev)
      lastY.set(el, y)
    }
    // capture: also catches pages that scroll inside their own container
    document.addEventListener('scroll', onScroll, { capture: true, passive: true })
    return () => document.removeEventListener('scroll', onScroll, { capture: true })
  }, [path])

  const isHome = path === '/'
  const isExplore = path.startsWith('/explore')
  const isChats = path.startsWith('/chats') || path.startsWith('/chat')
  const isProfileTab = path === '/profile' || path === '/profile/'

  return (
    <div className={`soko-bottom-nav soko-bottom-nav-mobile${showPostMenu ? ' is-menu-open' : ''}`} id="bottom-nav">
      {showPostMenu && (
        <>
          <button
            type="button"
            className="sbn-overlay"
            onClick={() => setShowPostMenu(false)}
            aria-label="Close create menu"
          />
          <div className="sbn-post-menu" role="menu" aria-label="Create">
            <div className="sbn-post-menu-head">
              <span className="sbn-post-menu-kicker">Create</span>
              <strong>What do you want to post?</strong>
            </div>

            <button
              type="button"
              role="menuitem"
              className="sbn-post-item"
              aria-label="Create listing"
              onClick={() => {
                setShowPostMenu(false)
                navigate('/post')
              }}
            >
              <span className="sbn-post-ic sbn-post-ic-listing" aria-hidden="true">
                <ImageIcon size={20} strokeWidth={1.85} />
              </span>
              <span className="sbn-post-copy">
                <strong>Listing</strong>
                <span>Sell a product or item</span>
              </span>
              <ChevronRight size={16} strokeWidth={2.2} className="sbn-post-chev" aria-hidden />
            </button>

            <button
              type="button"
              role="menuitem"
              className="sbn-post-item"
              aria-label="Create Looking For post"
              onClick={() => {
                setShowPostMenu(false)
                navigate('/looking-for', { state: { openComposer: true } })
              }}
            >
              <span className="sbn-post-ic sbn-post-ic-looking" aria-hidden="true">
                <Search size={20} strokeWidth={1.85} />
              </span>
              <span className="sbn-post-copy">
                <strong>Looking For</strong>
                <span>Post what you need · get offers</span>
              </span>
              <ChevronRight size={16} strokeWidth={2.2} className="sbn-post-chev" aria-hidden />
            </button>

            <button
              type="button"
              role="menuitem"
              className="sbn-post-item"
              aria-label="Create service post"
              onClick={() => {
                setShowPostMenu(false)
                navigate('/services?tab=post')
              }}
            >
              <span className="sbn-post-ic sbn-post-ic-service" aria-hidden="true">
                <Wrench size={20} strokeWidth={1.85} />
              </span>
              <span className="sbn-post-copy">
                <strong>Service</strong>
                <span>Offer your skills</span>
              </span>
              <ChevronRight size={16} strokeWidth={2.2} className="sbn-post-chev" aria-hidden />
            </button>

          </div>
        </>
      )}

      <nav className={`sbn-bar${scrollHidden && !showPostMenu ? ' is-scroll-hidden' : ''}`} aria-label="Main navigation">
        <div className="sbn-bar-inner">
          <NavItem
            active={isHome}
            label="Home"
            onClick={() => navigate('/')}
            icon={<Home {...ICON} />}
          />
          <NavItem
            active={isExplore}
            label="Explore"
            onClick={() => {
              const isMobile = window.innerWidth < 769
              navigate(isMobile ? '/explore' : '/search')
            }}
            icon={<Compass {...ICON} />}
          />

          <div className="sbn-fab-wrap">
            <button
              type="button"
              className={`sbn-fab${showPostMenu ? ' is-open' : ''}`}
              onClick={() => setShowPostMenu((m) => !m)}
              aria-label="Post"
              aria-expanded={showPostMenu}
            >
              <span className="sbn-fab-ring" aria-hidden="true" />
              <span className="sbn-fab-core" aria-hidden="true">
                <Plus size={24} strokeWidth={2.4} className="sbn-fab-plus" color="#fff" />
              </span>
            </button>
            <span className="sbn-fab-label">Post</span>
          </div>

          <NavItem
            active={isChats}
            label="Chats"
            onClick={() => navigate('/chats')}
            icon={<MessageCircle {...ICON} />}
            badge={unreadCount}
          />
          <NavItem
            active={isProfileTab}
            label="Profile"
            onClick={() => navigate('/profile')}
            icon={<UserRound {...ICON} />}
          />
        </div>
      </nav>

      <style>{premiumCss}</style>
    </div>
  )
}

function NavItem({ active, label, onClick, icon, badge = 0 }) {
  return (
    <button
      type="button"
      className={`sbn-item${active ? ' is-active' : ''}`}
      onClick={onClick}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
    >
      <span className="sbn-item-ic" aria-hidden="true">
        {icon}
      </span>
      <span className="sbn-item-label">{label}</span>
      {badge > 0 && (
        <span className="sbn-badge">{badge > 9 ? '9+' : badge}</span>
      )}
    </button>
  )
}

const premiumCss = `
  .soko-bottom-nav-mobile {
    --sbn-green: #17734a;
    --sbn-muted: #6b7a70;
    --sbn-ink: #111827;
    --sbn-line: rgba(15, 23, 42, 0.08);
    font-family: Inter, system-ui, -apple-system, sans-serif;
    -webkit-tap-highlight-color: transparent;
  }

  .soko-bottom-nav-mobile button:focus-visible {
    outline: 2px solid #17734a;
    outline-offset: -2px;
  }

  .sbn-bar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    margin: 0;
    z-index: 1000;
    background: #ffffff;
    box-sizing: border-box;
    height: calc(var(--bottom-nav-h, 68px) + env(safe-area-inset-bottom, 0px));
    padding-bottom: env(safe-area-inset-bottom, 0px);
    border-top: 1px solid #e8eaed;
    pointer-events: none;
    transition: opacity 0.25s ease, transform 0.25s ease;
  }

  .sbn-bar.is-scroll-hidden { transform: translateY(100%); }
  .sbn-bar.is-scroll-hidden .sbn-bar-inner { pointer-events: none; }

  .sbn-bar-inner {
    pointer-events: auto;
    width: 100%;
    max-width: 100%;
    margin: 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-around;
    gap: 0;
    padding: 4px;
    height: var(--bottom-nav-h, 68px);
    box-sizing: border-box;
    border-radius: 0;
    background: #ffffff;
    border: none;
    box-shadow: none;
    backdrop-filter: none;
    position: relative;
  }

  .sbn-bar-inner::before { display: none; }

  .sbn-item {
    flex: 1 1 0;
    min-width: 0;
    max-width: none;
    min-height: 44px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    border: none;
    background: transparent;
    cursor: pointer;
    padding: 4px 2px;
    border-radius: 12px;
    color: var(--sbn-muted);
    position: relative;
    transition: color 0.15s ease, transform 0.1s ease;
  }

  .sbn-item:active { transform: scale(0.96); }

  .sbn-item.is-active {
    color: var(--sbn-green);
    background: #e7f4ec;
  }

  .sbn-item:not(.is-active):hover { background: #f2f4f3; }

  .sbn-item-ic {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
  }

  .sbn-item.is-active .sbn-item-ic {
    color: var(--sbn-green);
  }

  .sbn-item-ic svg { display: block; }

  .sbn-item-label {
    font-size: 11px;
    font-weight: 500;
    letter-spacing: 0.01em;
    line-height: 1.1;
    white-space: nowrap;
  }

  .sbn-item.is-active .sbn-item-label {
    font-weight: 700;
    color: var(--sbn-green);
  }

  .sbn-badge {
    position: absolute;
    top: 2px;
    right: calc(50% - 14px);
    min-width: 15px;
    height: 15px;
    padding: 0 4px;
    border-radius: 999px;
    background: #ef4444;
    color: #fff;
    font-size: 9px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1.5px solid #fff;
  }

  .sbn-fab-wrap {
    flex: 1 1 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    margin: 0;
    z-index: 2;
  }

  .sbn-fab {
    position: relative;
    width: 46px;
    height: 46px;
    min-width: 44px;
    min-height: 44px;
    border: none;
    background: transparent;
    cursor: pointer;
    padding: 0;
    display: grid;
    place-items: center;
  }

  .sbn-fab-ring {
    display: none;
  }

  .sbn-fab-core {
    position: relative;
    width: 46px;
    height: 46px;
    border-radius: 14px;
    display: grid;
    place-items: center;
    background: var(--sbn-green);
    border: none;
    box-shadow: 0 4px 10px rgba(23, 115, 74, 0.2);
    transition: transform 0.2s ease, background 0.15s ease;
  }

  .sbn-fab:active .sbn-fab-core { transform: scale(0.95); }

  .sbn-fab.is-open .sbn-fab-core {
    background: #145c38;
  }

  .sbn-fab.is-open .sbn-fab-plus {
    transform: rotate(45deg);
  }

  .sbn-fab-plus {
    transition: transform 0.2s ease;
    display: block;
  }

  .sbn-fab-label {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.01em;
    color: var(--sbn-muted);
    line-height: 1;
  }

  .sbn-fab.is-open + .sbn-fab-label,
  .sbn-fab-wrap:has(.sbn-fab.is-open) .sbn-fab-label {
    color: var(--sbn-green);
  }

  .sbn-overlay {
    position: fixed;
    inset: 0;
    z-index: 98;
    border: none;
    padding: 0;
    margin: 0;
    background: rgba(15, 23, 42, 0.28);
    backdrop-filter: blur(2px);
    -webkit-backdrop-filter: blur(2px);
    cursor: pointer;
    animation: sbnFade 0.15s ease both;
  }

  .sbn-post-menu {
    position: fixed;
    /* Anchor to the bottom nav. The height is capped (vh first for older
       browsers, dvh where supported) so the popup always fits between the
       sticky top header (~110px) and the bottom nav — it can never be hidden
       under the header or go off-screen. */
    bottom: calc(84px + env(safe-area-inset-bottom, 0px));
    left: 50%;
    transform: translateX(-50%);
    width: min(340px, calc(100vw - 32px));
    max-width: calc(100vw - 24px);
    max-height: calc(100vh - 210px);
    max-height: calc(100dvh - 210px);
    min-height: 0;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
    overscroll-behavior: contain;
    z-index: 99;
    background: #fff;
    border-radius: 16px;
    padding: 6px 8px 10px;
    border: 1px solid var(--sbn-line);
    box-shadow: 0 12px 40px rgba(15, 23, 42, 0.12);
    animation: sbnSlide 0.2s ease both;
    scrollbar-width: thin;
  }
  .sbn-post-menu::-webkit-scrollbar { width: 4px; }
  .sbn-post-menu::-webkit-scrollbar-thumb { background: rgba(15, 23, 42, 0.18); border-radius: 99px; }

  /* Adaptive compaction on short screens — shrink option sizes so the whole
     popup stays visible and never gets hidden under the sticky top header. */
  .sbn-post-ic svg,
  .sbn-status-ring svg {
    width: 20px;
    height: 20px;
  }

  @media (max-height: 660px) {
    .sbn-post-menu {
      max-height: calc(100vh - 175px);
      max-height: calc(100dvh - 175px);
      bottom: calc(70px + env(safe-area-inset-bottom, 0px));
      padding: 4px 8px 6px;
    }
    .sbn-post-menu-head {
      padding: 8px 12px 4px;
    }
    .sbn-post-menu-head strong { font-size: 0.85rem; }
    .sbn-post-item {
      padding: 7px 12px;
      gap: 10px;
    }
    .sbn-post-ic,
    .sbn-status-ring {
      width: 34px;
      height: 34px;
    }
    .sbn-post-ic svg,
    .sbn-status-ring svg {
      width: 17px;
      height: 17px;
    }
    .sbn-post-copy strong { font-size: 0.82rem; }
    .sbn-post-copy span { font-size: 0.68rem; }
  }

  @media (max-height: 560px) {
    .sbn-post-menu {
      max-height: calc(100vh - 150px);
      max-height: calc(100dvh - 150px);
      bottom: calc(64px + env(safe-area-inset-bottom, 0px));
      border-radius: 14px;
    }
    .sbn-post-menu-head { padding: 6px 12px 2px; }
    .sbn-post-item {
      padding: 5px 12px;
      gap: 8px;
    }
    .sbn-post-ic,
    .sbn-status-ring {
      width: 30px;
      height: 30px;
    }
    .sbn-post-ic svg,
    .sbn-status-ring svg {
      width: 15px;
      height: 15px;
    }
    .sbn-post-copy strong { font-size: 0.78rem; }
    .sbn-post-copy span { font-size: 0.65rem; }
    .sbn-post-menu-kicker { font-size: 0.6rem; }
  }

  .sbn-post-menu-head {
    padding: 12px 12px 10px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .sbn-post-menu-kicker {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 0.65rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--sbn-muted);
  }

  .sbn-post-menu-head strong {
    font-size: 0.95rem;
    font-weight: 700;
    color: var(--sbn-ink);
    letter-spacing: -0.02em;
  }

  .sbn-post-item {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 11px 12px;
    border: none;
    background: transparent;
    border-radius: 12px;
    cursor: pointer;
    text-align: left;
    font: inherit;
    margin-bottom: 2px;
    color: inherit;
    transition: background 0.12s ease;
  }

  .sbn-post-item:last-child { margin-bottom: 0; }
  .sbn-post-item:hover { background: #f4f5f4; }
  .sbn-post-item:active { background: #eef0ee; }

  .sbn-post-item.sbn-post-item-status {
    background: linear-gradient(120deg, rgba(15,157,88,0.045), rgba(249,171,0,0.03));
    border: 1px solid rgba(15,157,88,0.14);
    position: relative;
  }
  .sbn-post-item.sbn-post-item-status:hover,
  .sbn-post-item.sbn-post-item-status:active {
    background: linear-gradient(120deg, rgba(15,157,88,0.075), rgba(249,171,0,0.05));
  }
  .sbn-post-item.sbn-post-item-status .sbn-post-chev { color: #0F9D58; }

  .sbn-status-ring {
    position: relative;
    width: 42px;
    height: 42px;
    flex-shrink: 0;
    border-radius: 50%;
    padding: 2px;
    background: linear-gradient(135deg, #0F9D58 0%, #22a05e 55%, #0a7a44 100%);
    box-shadow: 0 2px 8px rgba(15,157,88,0.22);
    display: grid;
    place-items: center;
    transition: box-shadow 0.2s ease;
  }
  .sbn-post-item.sbn-post-item-status:hover .sbn-status-ring {
    box-shadow: 0 2px 12px rgba(15,157,88,0.35);
  }
  .sbn-status-ring .sbn-post-ic {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    background: #fff;
    color: #0F9D58;
  }
  .sbn-post-item.sbn-post-item-status .sbn-post-copy strong {
    color: #0a7a44;
  }

  .sbn-post-ic {
    width: 40px;
    height: 40px;
    border-radius: 10px;
    display: grid;
    place-items: center;
    flex-shrink: 0;
    background: #f3f4f6;
    color: #374151;
  }

  .sbn-post-ic-listing,
  .sbn-post-ic-looking,
  .sbn-post-ic-service,
  .sbn-post-ic-status {
    background: #f3f4f6;
    color: #374151;
  }

  .sbn-post-copy {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .sbn-post-copy strong {
    font-size: 0.9rem;
    font-weight: 700;
    color: var(--sbn-ink);
  }

  .sbn-post-copy span {
    font-size: 0.72rem;
    color: var(--sbn-muted);
    font-weight: 500;
  }

  .sbn-post-chev {
    color: #d1d5db;
    flex-shrink: 0;
  }

  @keyframes sbnFade {
    from { opacity: 0; }
    to { opacity: 1; }
  }

  @keyframes sbnSlide {
    from { opacity: 0; transform: translateX(-50%) translateY(10px); }
    to { opacity: 1; transform: translateX(-50%) translateY(0); }
  }

  body.keyboard-open .soko-bottom-nav-mobile .sbn-bar {
    transform: translateY(115%);
    opacity: 0;
  }

  body.keyboard-open .soko-bottom-nav-mobile .sbn-bar,
  body.keyboard-open .soko-bottom-nav-mobile .sbn-bar-inner {
    pointer-events: none;
  }

  @media (min-width: 769px) {
    .soko-bottom-nav-mobile,
    .soko-bottom-nav.soko-bottom-nav-mobile,
    #bottom-nav.soko-bottom-nav-mobile { display: none !important; }
  }

  @media (max-width: 360px) {
    .sbn-item-label { font-size: 11px; }
    .sbn-fab { width: 46px; height: 46px; }
    .sbn-fab-core { width: 46px; height: 46px; }
  }
  /* Compact round Post button, fits inside the bar */
  .sbn-fab,
  .sbn-fab-wrap .sbn-fab { width: 44px; height: 36px; min-height: 36px; }
  .sbn-fab-wrap .sbn-fab-core {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    box-shadow: none;
  }

`
