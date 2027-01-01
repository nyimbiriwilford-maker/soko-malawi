import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import SupportChat from '../SupportChat'

export default function AdminSupport() {
  const [threads, setThreads] = useState(null)
  const [open, setOpen] = useState(null)

  useEffect(() => {
    if (open) return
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

  if (open) return <SupportChat userId={open.user_id} title={open.name} asAdmin onBack={() => setOpen(null)} />
  if (!threads) return <p>Loading…</p>
  if (!threads.length) return <p>No support messages yet.</p>
  return threads.map(t => (
    <button key={t.user_id} type="button" onClick={() => setOpen(t)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: 12, marginBottom: 8, background: '#fff', color: '#17211b', border: '1px solid #e3e8e4', borderRadius: 8 }}>
      <strong>{t.name}</strong> {!t.from_admin && <span style={{ color: '#b45309' }}>Waiting for reply</span>}
      <div style={{ overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{t.body}</div>
    </button>
  ))
}
