import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, Send } from 'lucide-react'
import { supabase } from '../lib/supabase'
import './SupportChat.css'
import SupportUserInfo from './admin/SupportUserInfo'

const TOPICS = ['I cannot sign in', 'Problem with a payment', 'Help with my listing or shop', 'Verification help', 'Report a scam or user', 'Something is not working']
const REPLIES = [
  'Hello, thank you for contacting SokoMw Support. How can I help?',
  'Please tell us what you were doing, what happened, and the name of the listing or shop.',
  'Please send the payment reference, amount and date. Never send your PIN or password.',
  'We are checking this and will reply here.',
  'Please close the app fully, open it again and try once more.',
  'Is there anything else we can help with?',
]

export default function SupportChat({ userId, asAdmin = false, title = 'SokoMw Support', onBack }) {
  const [msgs, setMsgs] = useState([])
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef(null)
  const [info, setInfo] = useState(false)
  const [quick, setQuick] = useState(false)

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

  const day = d => new Date(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })

  const view = (
    <div className={asAdmin ? 'sc' : 'sc sc-full'}>
      <div className="sc-head">
        <button type="button" className="sc-back" aria-label="Back" onClick={onBack}><ArrowLeft size={20} /></button>
        <span className="sc-av" aria-hidden="true">{asAdmin ? title.charAt(0).toUpperCase() : 'S'}</span>
        <div><strong>{title}</strong><small>{asAdmin ? 'Support conversation' : 'We reply here in this chat'}</small></div>
        {asAdmin && <button type="button" className="sc-info" aria-expanded={info} onClick={() => setInfo(!info)}>{info ? 'Back to chat' : 'User details'}</button>}
      </div>
      {info && <SupportUserInfo userId={userId} />}
      <div className="sc-body" hidden={info}>
        {!msgs.length && !error && <p className="sc-empty">{asAdmin ? 'No messages yet.' : 'Hello! Tell us how we can help.'}</p>}
        {msgs.map((m, n) => (
          <Fragment key={m.id}>
            {(!n || day(msgs[n - 1].created_at) !== day(m.created_at)) && <div className="sc-day">{day(m.created_at)}</div>}
            <div className={m.from_admin === asAdmin ? 'sc-msg mine' : 'sc-msg'}>
              {m.body}
              <time>{new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
            </div>
          </Fragment>
        ))}
        <div ref={end} />
      </div>
      {error && <p role="alert" className="sc-error">{error}</p>}
      {!info && (asAdmin ? quick : !msgs.length) && (
        <div className={asAdmin ? 'sc-chips sc-quick' : 'sc-chips'}>
          {(asAdmin ? REPLIES : TOPICS).map(c => (
            <button key={c} type="button" title={c} onClick={() => { setText(asAdmin ? c : c + ': '); setQuick(false) }}>{c}</button>
          ))}
        </div>
      )}
      <div className="sc-bar">
        {asAdmin && <button type="button" className="sc-toggle" aria-expanded={quick} onClick={() => { setQuick(!quick); setInfo(false) }}>Quick replies</button>}
        <textarea aria-label="Message" placeholder="Type a message" value={text} maxLength={2000} rows={1}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); send() }
          }} />
        <button type="button" className="sc-send" aria-label="Send" onClick={send} disabled={busy || !text.trim()}><Send size={18} /></button>
      </div>
    </div>
  )

  return asAdmin ? view : createPortal(view, document.body)
}
