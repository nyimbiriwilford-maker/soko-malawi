import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import SupportChat from '../SupportChat'
import '../SupportChat.css'

export default function AdminSupport() {
  const [threads, setThreads] = useState(null)
  const [open, setOpen] = useState(null)
  const [query, setQuery] = useState('')

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase.from('support_messages')
        .select('user_id, from_admin, body, created_at').order('created_at', { ascending: false }).limit(500)
      if (error) return setThreads([])
      const latest = [...new Map([...data].reverse().map(m => [m.user_id, m])).values()]
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
      const { data: people } = await supabase.from('profiles').select('id, username, full_name').in('id', latest.map(m => m.user_id))
      setThreads(latest.map(m => {
        const p = people?.find(x => x.id === m.user_id)
        return { ...m, name: p?.full_name || p?.username || 'User' }
      }))
    }
    load()
    const t = setInterval(load, 10000)
    return () => clearInterval(t)
  }, [open])

  const shown = (threads || []).filter(t => t.name.toLowerCase().includes(query.toLowerCase()))

  return (
    <div className={open ? 'sa open' : 'sa'}>
      <div className="sa-list">
        <input type="search" aria-label="Search by name" placeholder="Search by name" value={query} onChange={e => setQuery(e.target.value)} />
        <div className="sa-scroll">
          {!threads && <p className="sa-none">Loading…</p>}
          {threads && !shown.length && <p className="sa-none">No conversations found.</p>}
          {shown.map(t => (
            <button key={t.user_id} type="button" className={open?.user_id === t.user_id ? 'sa-row on' : 'sa-row'} onClick={() => setOpen(t)}>
              <span className="sc-av" aria-hidden="true">{t.name.charAt(0).toUpperCase()}</span>
              <span className="sa-text"><strong>{t.name}</strong><span>{t.from_admin ? 'You: ' : ''}{t.body}</span></span>
              <span className="sa-meta">
                {new Date(t.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                {!t.from_admin && <i className="sa-dot" role="img" aria-label="Waiting for reply" />}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="sa-main">
        {open
          ? <SupportChat key={open.user_id} userId={open.user_id} title={open.name} asAdmin onBack={() => setOpen(null)} />
          : <p className="sc-empty">Choose a conversation to reply.</p>}
      </div>
    </div>
  )
}
