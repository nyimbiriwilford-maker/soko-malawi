import { useEffect, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'

const ICONS = {
  home: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V9.5Z" />
    </svg>
  ),
  chat: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    </svg>
  ),
  plus: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  ),
  bell: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  ),
}

/**
 * Desktop-only vertical icon rail — the same five destinations as the
 * mobile BottomNav (Home / Chats / Post / Alerts / Profile), so landing on
 * /chats at a desktop width never strands the person with no way out.
 * Hidden below 900px via the .soko-navrail media query — BottomNav covers
 * mobile already.
 */
export default function NavRail() {
  const navigate = useNavigate()
  const location = useLocation()
  const [profile, setProfile] = useState(null)
  const [unreadCount, setUnreadCount] = useState(0)
  const isChats = location.pathname.startsWith('/chats') || location.pathname.startsWith('/chat/')
  const initial = (profile?.full_name || 'U')[0]?.toUpperCase() || 'U'

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return
      supabase.from('profiles').select('full_name,avatar_url').eq('id', user.id).single()
        .then(({ data }) => setProfile(data))
    })
  }, [])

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
        .channel(`rail_unread_${user.id}`)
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

  return (
    <div className="soko-navrail" style={S.rail}>
      <style>{`
        .soko-navrail button:focus-visible {
          outline: 2px solid #17734a;
          outline-offset: -2px;
        }
        .soko-navrail .soko-nav-item:not(.is-active):hover {
          background: #f2f4f3;
        }
        .soko-navrail .soko-nav-item.is-active::before {
          content: '';
          position: absolute;
          left: 0;
          top: 8px;
          bottom: 8px;
          width: 3px;
          border-radius: 0 3px 3px 0;
          background: #17734a;
        }
      `}</style>
      <button
        className={`soko-nav-item${location.pathname === '/' ? ' is-active' : ''}`}
        style={{ ...S.navItem, ...(location.pathname === '/' ? S.activeNavItem : {}) }}
        onClick={() => navigate('/')}
        title="Home"
        aria-label="Home"
        aria-current={location.pathname === '/' ? 'page' : undefined}
      >
        <span style={S.icon}>{ICONS.home}</span>
        <span>Home</span>
      </button>

      <button
        className={`soko-nav-item${isChats ? ' is-active' : ''}`}
        style={{ ...S.navItem, ...(isChats ? S.activeNavItem : {}) }}
        onClick={() => navigate('/chats')}
        title="Chats"
        aria-label={unreadCount > 0 ? `Chats, ${unreadCount} unread messages` : 'Chats'}
        aria-current={isChats ? 'page' : undefined}
      >
        <span style={{ ...S.icon, position: 'relative' }}>
          {ICONS.chat}
          {unreadCount > 0 && (
            <span aria-hidden="true" style={S.badge}>
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </span>
        <span>Chats</span>
      </button>

      <button
        className={`soko-nav-item${location.pathname.startsWith('/post') ? ' is-active' : ''}`}
        style={{ ...S.navItem, ...S.postItem, ...(location.pathname.startsWith('/post') ? S.activeNavItem : {}) }}
        onClick={() => navigate('/post')}
        title="Post a listing"
        aria-label="Post"
        aria-current={location.pathname.startsWith('/post') ? 'page' : undefined}
      >
        <span style={S.postBtn}>{ICONS.plus}</span>
        <span>Post</span>
      </button>

      <button
        className={`soko-nav-item${location.pathname === '/notifications' ? ' is-active' : ''}`}
        style={{ ...S.navItem, ...(location.pathname === '/notifications' ? S.activeNavItem : {}) }}
        onClick={() => navigate('/notifications')}
        title="Alerts"
        aria-label="Alerts"
        aria-current={location.pathname === '/notifications' ? 'page' : undefined}
      >
        <span style={S.icon}>{ICONS.bell}</span>
        <span>Alerts</span>
      </button>

      <button
        className={`soko-nav-item${location.pathname === '/profile' || location.pathname === '/profile/' ? ' is-active' : ''}`}
        style={{
          ...S.navItem,
          ...S.profileNavItem,
          ...(location.pathname === '/profile' || location.pathname === '/profile/' ? S.activeNavItem : {}),
        }}
        onClick={() => navigate('/profile')}
        title="Profile"
        aria-label="Profile"
        aria-current={location.pathname === '/profile' || location.pathname === '/profile/' ? 'page' : undefined}
      >
        <span
          style={{
            ...S.profileAvatar,
            ...(location.pathname === '/profile' || location.pathname === '/profile/' ? S.profileAvatarActive : {}),
          }}
        >
          {profile?.avatar_url
            ? <img src={profile.avatar_url} alt="" style={S.profileImg} />
            : <span style={S.profileInitial}>{initial}</span>}
        </span>
        <span>Profile</span>
      </button>
    </div>
  )
}

const S = {
  rail: {
    width: '76px', flexShrink: 0, height: '100%', background: '#fff', borderRight: '1px solid #e8ecea',
    display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '14px 0 12px', gap: '8px',
    fontFamily: 'system-ui, sans-serif', boxSizing: 'border-box', color: '#6b7a70',
  },
  navItem: {
    position: 'relative', width: '100%', minHeight: '64px', padding: '8px 2px', border: 'none',
    borderRadius: '12px', background: 'transparent', color: '#6b7a70', display: 'flex',
    flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '4px',
    cursor: 'pointer', fontFamily: 'inherit', fontSize: '11px', fontWeight: 600, lineHeight: 1,
    boxSizing: 'border-box', transition: 'background 0.15s, color 0.15s',
  },
  activeNavItem: { background: '#e7f4ec', color: '#17734a' },
  icon: { width: '22px', height: '22px', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute', top: '-4px', right: '-7px', minWidth: '16px', height: '16px',
    padding: '0 3px', borderRadius: '999px', background: '#ef4444', color: '#fff',
    fontSize: '10px', fontWeight: 700, lineHeight: 1, display: 'flex', alignItems: 'center',
    justifyContent: 'center', boxSizing: 'border-box', border: '1.5px solid #fff',
  },
  postItem: { minHeight: '78px' },
  postBtn: {
    width: '46px', height: '46px', borderRadius: '14px', background: '#17734a',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    boxShadow: '0 4px 10px rgba(23,115,74,0.2)',
  },
  profileNavItem: { marginTop: 'auto' },
  profileAvatar: {
    width: '38px', height: '38px', borderRadius: '50%', border: '2px solid transparent',
    overflow: 'hidden', background: '#f2f4f3', display: 'flex', alignItems: 'center', justifyContent: 'center',
    boxSizing: 'border-box',
  },
  profileAvatarActive: { borderColor: '#17734a' },
  profileImg: { width: '100%', height: '100%', objectFit: 'cover' },
  profileInitial: { color: '#6b7a70', fontSize: '14px', fontWeight: '800' },
}