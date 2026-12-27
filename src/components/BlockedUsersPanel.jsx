import { useEffect, useState } from 'react'
import { ArrowLeft, RefreshCw } from 'lucide-react'
import ChatDialog from './ChatDialog'
import SafeAvatar from './SafeAvatar'
import { supabase } from '../lib/supabase'

function formatBlockedDate(value) {
  if (!value) return 'Date unavailable'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Date unavailable'
  return `Blocked ${date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })}`
}

export default function BlockedUsersPanel({ currentUser, onBack, onUnblocked }) {
  const [blockedUsers, setBlockedUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [confirmUser, setConfirmUser] = useState(null)
  const [unblockingId, setUnblockingId] = useState(null)
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    let cancelled = false

    async function loadBlockedUsers() {
      if (!currentUser?.id) {
        setBlockedUsers([])
        setError('Your session could not be verified. Please sign in again.')
        setLoading(false)
        return
      }

      setLoading(true)
      setError('')
      try {
        const { data: blocks, error: blockError } = await supabase
          .from('user_blocks')
          .select('id, blocked_id, created_at')
          .eq('blocker_id', currentUser.id)
          .order('created_at', { ascending: false })
        if (blockError) throw blockError

        const ids = (blocks || []).map(block => block.blocked_id)
        let profilesById = {}
        if (ids.length) {
          const { data: profiles, error: profileError } = await supabase
            .from('profiles')
            .select('id, full_name, avatar_url')
            .in('id', ids)
          if (profileError) throw profileError
          profilesById = Object.fromEntries((profiles || []).map(profile => [profile.id, profile]))
        }

        if (!cancelled) {
          setBlockedUsers((blocks || []).map(block => ({
            ...block,
            profile: profilesById[block.blocked_id] || null,
          })))
        }
      } catch (loadError) {
        console.error('[chat-list] could not load blocked users:', loadError)
        if (!cancelled) setError('Could not load blocked users. Please try again.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadBlockedUsers()
    return () => { cancelled = true }
  }, [currentUser?.id, reloadKey])

  useEffect(() => {
    const onKeyDown = event => {
      if (event.key === 'Escape' && !confirmUser && !unblockingId) onBack()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [confirmUser, onBack, unblockingId])

  async function unblockUser(block) {
    if (!block?.blocked_id || unblockingId) return

    setUnblockingId(block.id)
    setActionError('')
    try {
      const { error: unblockError } = await supabase.rpc('unblock_user', {
        p_blocked_id: block.blocked_id,
      })
      if (unblockError) throw unblockError

      setBlockedUsers(previous => previous.filter(user => user.id !== block.id))
      try {
        await onUnblocked(block.blocked_id)
      } catch (refreshError) {
        console.error('[chat-list] user unblocked but chats could not refresh:', refreshError)
        setActionError('User unblocked, but chats could not be refreshed. Return to chats and try again.')
      }
    } catch (unblockError) {
      console.error('[chat-list] could not unblock user:', unblockError)
      setActionError('Could not unblock this user. Please try again.')
    } finally {
      setUnblockingId(null)
    }
  }

  return (
    <section className="bup-panel" aria-label="Blocked users">
      <style>{CSS}</style>
      <header className="bup-header">
        <button
          type="button"
          className="bup-back"
          aria-label="Back to chats"
          onClick={onBack}
        >
          <ArrowLeft size={20} strokeWidth={1.9} />
        </button>
        <h1>Blocked users</h1>
      </header>

      <div className="bup-content">
        {actionError && <div className="bup-action-error" role="alert">{actionError}</div>}

        {loading ? (
          <div className="bup-state" role="status">Loading blocked users…</div>
        ) : error ? (
          <div className="bup-state bup-error" role="alert">
            <p>{error}</p>
            <button type="button" className="bup-retry" onClick={() => setReloadKey(key => key + 1)}>
              <RefreshCw size={16} strokeWidth={1.75} />
              Try again
            </button>
          </div>
        ) : blockedUsers.length === 0 ? (
          <div className="bup-state">You haven’t blocked anyone.</div>
        ) : (
          <div className="bup-list">
            {blockedUsers.map(block => {
              const name = block.profile?.full_name || 'User'
              return (
                <div className="bup-row" key={block.id}>
                  <SafeAvatar
                    url={block.profile?.avatar_url}
                    name={name}
                    size={46}
                    radius="50%"
                  />
                  <div className="bup-user">
                    <div className="bup-name">{name}</div>
                    <div className="bup-date">{formatBlockedDate(block.created_at)}</div>
                  </div>
                  <button
                    type="button"
                    className="bup-unblock"
                    disabled={!!unblockingId}
                    onClick={() => setConfirmUser(block)}
                  >
                    {unblockingId === block.id ? 'Unblocking…' : 'Unblock'}
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {confirmUser && (
        <ChatDialog
          dialog={{
            title: `Unblock ${confirmUser.profile?.full_name || 'this user'}?`,
            text: 'They will be able to contact you again.',
            action: 'Unblock',
            run: () => unblockUser(confirmUser),
          }}
          onClose={() => setConfirmUser(null)}
        />
      )}
    </section>
  )
}

const CSS = `
.bup-panel{display:flex;flex-direction:column;width:100%;height:100%;min-height:0;background:#fff;color:#0f1410;font-family:system-ui,-apple-system,sans-serif}
.bup-header{display:flex;align-items:center;gap:12px;min-height:60px;padding:10px 16px;border-bottom:1px solid #edf0ee;box-sizing:border-box}
.bup-header h1{margin:0;font-size:18px;font-weight:750;letter-spacing:-.01em}
.bup-back{display:flex;align-items:center;justify-content:center;width:36px;height:36px;flex-shrink:0;border:0;border-radius:10px;background:transparent;color:#27332b;cursor:pointer}
.bup-back:hover{background:#f1f5f3}
.bup-content{flex:1;min-height:0;overflow-y:auto}
.bup-state{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;min-height:180px;padding:24px;text-align:center;color:#758078;font-size:14px}
.bup-state p{margin:0}
.bup-error{color:#ad3539}
.bup-retry{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:38px;padding:0 14px;border:1px solid #dce5df;border-radius:10px;background:#fff;color:#26342c;font:inherit;font-size:13px;font-weight:600;cursor:pointer}
.bup-retry:hover{background:#f5f8f6}
.bup-list{padding:4px 0}
.bup-row{display:flex;align-items:center;gap:12px;min-height:74px;padding:12px 16px;border-bottom:1px solid #f0f2f1;box-sizing:border-box}
.bup-user{flex:1;min-width:0}
.bup-name{overflow:hidden;color:#17211a;font-size:14px;font-weight:650;text-overflow:ellipsis;white-space:nowrap}
.bup-date{margin-top:4px;color:#78847c;font-size:12px}
.bup-unblock{flex-shrink:0;min-width:76px;height:36px;padding:0 12px;border:1px solid #d8e8dd;border-radius:10px;background:#f0f7f2;color:#176b43;font:inherit;font-size:13px;font-weight:650;cursor:pointer}
.bup-unblock:hover{background:#e6f2e9}
.bup-unblock:disabled{opacity:.55;cursor:default}
.bup-action-error{margin:12px 16px 0;padding:10px 12px;border:1px solid #f0c8c9;border-radius:10px;background:#fff5f5;color:#a63136;font-size:13px;line-height:1.4}
`
