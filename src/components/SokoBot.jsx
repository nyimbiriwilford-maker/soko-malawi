import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'

export default function SokoBot() {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [chat, setChat] = useState([])
  const [busy, setBusy] = useState(false)

  async function send(e) {
    e.preventDefault()
    const message = text.trim()
    if (!message || busy) return
    setText('')
    setBusy(true)
    setChat(c => [...c, { me: true, text: message }])
    const { data, error } = await supabase.functions.invoke('bright-responder', { body: { message, history: chat.filter(m => m.me).slice(-4).map(m => m.text) } })
    const answer = error
      ? (error.context?.status === 401 ? 'Please sign in to use SokoBot.' : 'SokoBot is unavailable, try later.')
      : data.answer || 'No answer, please try again.'
    setChat(c => [...c, { me: false, text: answer, links: data?.links }])
    setBusy(false)
  }

  return (
    <div style={{ position: 'fixed', right: 16, bottom: 90, zIndex: 9999 }}>
      {open && (
        <div style={{ width: 300, maxWidth: '85vw', background: '#fff', color: '#111', border: '1px solid #ddd', borderRadius: 14, boxShadow: '0 8px 24px rgba(0,0,0,.18)', marginBottom: 10, padding: 12 }}>
          <strong>SokoBot</strong>
          <div style={{ height: 260, overflowY: 'auto', margin: '10px 0', fontSize: 14 }}>
            {chat.map((m, i) => (
              <div key={i} style={{ textAlign: m.me ? 'right' : 'left', marginBottom: 8 }}>
                <span style={{ display: 'inline-block', textAlign: 'left', whiteSpace: 'pre-wrap', background: m.me ? '#dcf5e3' : '#f1f1f1', borderRadius: 10, padding: '6px 10px' }}>
                  {m.text}
                  {m.links?.map((l, j) => (
                    <Link key={j} to={l.to} onClick={() => setOpen(false)} style={{ display: 'block', marginTop: 6, color: '#15803d', fontWeight: 600 }}>{l.label}</Link>
                  ))}
                </span>
              </div>
            ))}
            {busy && <div>Typing...</div>}
          </div>
          <form onSubmit={send} style={{ display: 'flex', gap: 6 }}>
            <input value={text} onChange={e => setText(e.target.value)} maxLength={1000} placeholder="Funsani / Ask..." style={{ flex: 1, minWidth: 0, padding: 8, border: '1px solid #ccc', borderRadius: 8, fontSize: 16 }} />
            <button disabled={busy} style={{ padding: '8px 12px', border: 0, borderRadius: 8, background: '#15803d', color: '#fff' }}>Send</button>
          </form>
        </div>
      )}
      <button onClick={() => setOpen(o => !o)} style={{ display: 'block', marginLeft: 'auto', padding: '12px 18px', border: 0, borderRadius: 30, background: '#15803d', color: '#fff', fontWeight: 600 }}>
        {open ? 'Close' : 'SokoBot'}
      </button>
    </div>
  )
}
