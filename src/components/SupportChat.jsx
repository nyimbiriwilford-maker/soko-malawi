import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

export default function SupportChat({ userId, asAdmin = false, title = 'SokoMw Support', onBack }) {
  const [msgs, setMsgs] = useState([])
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef(null)

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.from('support_messages')
      .select('id, from_admin, body, created_at').eq('user_id', userId)
      .order('created_at', { ascending: false }).limit(200)
    if (e) setError('Could not load messages.')
    else { setMsgs(data.reverse()); setError('') }
  }, [userId])

  useEffect(() => {
    load()
    const t = setInterval(load, 5000)
    return () => clearInterval(t)
  }, [load])
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [msgs.length])

  async function send() {
    const body = text.trim()
    if (!body || busy) return
    setBusy(true)
    const { error: e } = await supabase.from('support_messages').insert({ user_id: userId, from_admin: asAdmin, body })
    setBusy(false)
    if (e) return setError('Message not sent. Try again.')
    setText('')
    load()
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '70dvh', background: '#fff', color: '#17211b' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', padding: 12, borderBottom: '1px solid #e3e8e4' }}>
        <button type="button" onClick={onBack}>Back</button><strong>{title}</strong>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {!msgs.length && !error && <p>{asAdmin ? 'No messages yet.' : 'Tell us how we can help. Our team will reply here.'}</p>}
        {msgs.map(m => (
          <div key={m.id} style={{ alignSelf: m.from_admin === asAdmin ? 'flex-end' : 'flex-start', maxWidth: '80%', padding: '8px 12px', borderRadius: 12, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', background: m.from_admin === asAdmin ? '#dcefe3' : '#f0f2f0' }}>
            {m.body}
            <div style={{ fontSize: 11, opacity: 0.6 }}>{new Date(m.created_at).toLocaleString()}</div>
          </div>
        ))}
        <div ref={end} />
      </div>
      {error && <p role="alert" style={{ padding: '0 12px', color: '#b00020' }}>{error}</p>}
      <div style={{ display: 'flex', gap: 8, padding: 12 }}>
        <textarea aria-label="Message" value={text} maxLength={2000} rows={2} onChange={e => setText(e.target.value)} style={{ flex: 1, fontSize: 16, padding: 8 }} />
        <button type="button" onClick={send} disabled={busy || !text.trim()}>Send</button>
      </div>
    </div>
  )
}
