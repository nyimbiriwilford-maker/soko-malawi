import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'

function formatMoney(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return '—'
  return `MWK ${Math.round(number).toLocaleString('en-US')}`
}

function formatShort(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return '—'
  if (number >= 1000000) return `${(number / 1000000).toFixed(number >= 10000000 ? 0 : 1).replace(/\.0$/, '')}M`
  if (number >= 1000) return `${(number / 1000).toFixed(number >= 100000 ? 0 : 1).replace(/\.0$/, '')}k`
  return String(Math.round(number))
}

function CityBar({ entry, max }) {
  const width = max > 0 ? Math.max(4, Math.round((entry.median / max) * 100)) : 4
  return (
    <div title={`${entry.city}: ${formatMoney(entry.median)} from ${entry.count} post${entry.count === 1 ? '' : 's'}`} style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 3 }}>
      <span style={{ width: 58, flexShrink: 0, fontSize: 9.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry.city}</span>
      <div style={{ flex: 1, height: 9, background: '#e8f1eb', borderRadius: 5, overflow: 'hidden' }}>
        <div style={{ width: `${width}%`, height: '100%', background: '#15803d', borderRadius: 5 }} />
      </div>
      <span style={{ width: 58, flexShrink: 0, textAlign: 'right', fontSize: 9, whiteSpace: 'nowrap' }}>{formatShort(entry.median)} · {entry.count}</span>
    </div>
  )
}

function PriceCard({ report, onNavigate }) {
  if (!report?.sections?.length) return null
  const cell = { padding: '2px 2px', whiteSpace: 'nowrap' }
  return (
    <div style={{ marginTop: 8, padding: 7, borderRadius: 8, background: '#fff', border: '1px solid #d9e2dc', fontSize: 10.5, color: '#111', whiteSpace: 'normal' }}>
      <div style={{ fontWeight: 700, fontSize: 11.5, marginBottom: 3 }}>Price check: {report.item}</div>
      <div style={{ fontSize: 10, color: '#555', marginBottom: 4 }}>
        {report.postsUsed} post{report.postsUsed === 1 ? '' : 's'} used
        {report.outliersExcluded > 0 ? ` · ${report.outliersExcluded} outlier${report.outliersExcluded === 1 ? '' : 's'} excluded` : ''}
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 9.5 }}>
          <thead>
            <tr style={{ color: '#555', borderBottom: '1px solid #e1e7e3' }}>
              <th style={{ ...cell, textAlign: 'left' }}>Type</th>
              <th style={{ ...cell, textAlign: 'right' }}>Used</th>
              <th style={{ ...cell, textAlign: 'right' }}>Low</th>
              <th style={{ ...cell, textAlign: 'right' }}>Typical</th>
              <th style={{ ...cell, textAlign: 'right' }}>High</th>
            </tr>
          </thead>
          <tbody>
            {report.sections.map((section) => (
              <tr key={section.key} style={{ borderBottom: '1px solid #f0f3f1' }}>
                <td style={{ ...cell, fontWeight: 600 }}>{section.label}</td>
                <td style={{ ...cell, textAlign: 'right' }}>{section.count}</td>
                <td style={{ ...cell, textAlign: 'right' }}>{section.low == null ? '—' : formatShort(section.low)}</td>
                <td style={{ ...cell, textAlign: 'right' }}>{section.median == null ? '—' : formatShort(section.median)}</td>
                <td style={{ ...cell, textAlign: 'right' }}>{section.high == null ? '—' : formatShort(section.high)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 9, color: '#666', marginTop: 2 }}>All figures in MWK.</div>
      {report.sections.map((section) => (
        <div key={section.key} style={{ marginTop: 7 }}>
          <div style={{ fontWeight: 700, fontSize: 10.5 }}>{section.label}</div>
          {section.outliersExcluded > 0 && (
            <div style={{ fontSize: 9.5, color: '#8a5a00', marginTop: 2 }}>
              {section.outliersExcluded} outlier{section.outliersExcluded === 1 ? '' : 's'} excluded
              {section.outlierValues?.length > 0 ? ` (${section.outlierValues.map(formatShort).join(', ')})` : ''}
            </div>
          )}
          {section.median == null ? (
            <div style={{ fontSize: 9.5, color: '#8a5a00', background: '#fff7e6', borderRadius: 6, padding: 4, marginTop: 3 }}>
              Not enough data for a typical price ({section.count} post{section.count === 1 ? '' : 's'}).
            </div>
          ) : section.typicalByCity.length > 0 && (
            <div style={{ marginTop: 3 }}>
              <div style={{ fontSize: 9, color: '#555', marginBottom: 1 }}>Typical price by city (MWK · posts)</div>
              {section.typicalByCity.map((entry) => (
                <CityBar key={entry.city} entry={entry} max={Math.max(...section.typicalByCity.map((item) => item.median))} />
              ))}
            </div>
          )}
          {section.median == null && section.items?.length > 0 && (
            <div style={{ marginTop: 4, display: 'flex', flexDirection: 'column', gap: 3 }}>
              {section.items.map((item) => (
                <Link key={item.to} to={item.to} onClick={onNavigate} style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#15803d', fontWeight: 600, textDecoration: 'none' }}>
                  {item.image && <img src={item.image} alt="" loading="lazy" style={{ width: 34, height: 34, objectFit: 'cover', borderRadius: 6, flexShrink: 0 }} />}
                  <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 10 }}>{item.label}</span>
                  <span style={{ fontSize: 9.5, whiteSpace: 'nowrap', color: '#111' }}>{formatMoney(item.price)}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

const SUGGESTIONS = [
  'I need a car',
  'I need a plumber',
  'Ndikufuna foni',
  'How much are cars?',
  'How do I sell something?',
]

export default function SokoBot() {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [chat, setChat] = useState([])
  const [busy, setBusy] = useState(false)
  const [preferred, setPreferred] = useState(null)
  const hasSentMessage = chat.some(m => m.me)

  async function sendMessage(rawMessage) {
    const message = rawMessage.trim()
    if (!message || busy) return
    setText('')
    setBusy(true)
    setChat(c => [...c, { me: true, text: message }])
    const { data, error } = await supabase.functions.invoke('bright-responder', {
      body: {
        message,
        history: chat.filter(m => m.me).slice(-4).map(m => m.text),
        preferred,
      },
    })
    if (data && Object.prototype.hasOwnProperty.call(data, 'preferred')) {
      setPreferred(data.preferred || null)
    }
    const answer = error
      ? (error.context?.status === 401 ? 'Please sign in to use SokoBot.' : 'SokoBot is unavailable, try later.')
      : data?.answer || 'No answer, please try again.'
    setChat(c => [...c, { me: false, text: answer, links: data?.links || [], price: data?.price || null }])
    setBusy(false)
  }

  function send(e) {
    e.preventDefault()
    sendMessage(text)
  }

  return (
    <div style={{ position: 'fixed', right: 16, bottom: 90, zIndex: 9999 }}>
      {open && (
        <div style={{ width: 300, maxWidth: '85vw', background: '#fff', color: '#111', border: '1px solid #ddd', borderRadius: 14, boxShadow: '0 8px 24px rgba(0,0,0,.18)', marginBottom: 10, padding: 12 }}>
          <strong>SokoBot</strong>
          <div style={{ height: 260, overflowY: 'auto', margin: '10px 0', fontSize: 14 }}>
            {!hasSentMessage && (
              <div style={{ marginBottom: 8 }}>
                <div style={{ fontSize: 13, color: '#444', marginBottom: 7 }}>Muli bwanji! What do you need?</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {SUGGESTIONS.map(suggestion => (
                    <button
                      key={suggestion}
                      type="button"
                      disabled={busy}
                      onClick={() => sendMessage(suggestion)}
                      style={{
                        padding: '6px 10px',
                        border: '1px solid #b7d8c4',
                        borderRadius: 14,
                        background: '#f4fbf6',
                        color: '#146c3b',
                        fontSize: 12,
                        lineHeight: 1.25,
                        cursor: busy ? 'default' : 'pointer',
                        fontFamily: 'inherit',
                        opacity: busy ? 0.55 : 1,
                        maxWidth: '100%',
                        whiteSpace: 'normal',
                        textAlign: 'left',
                      }}
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {chat.map((m, i) => {
              const priceItemTos = new Set((m.price?.sections || []).filter(section => section.median == null).flatMap(section => (section.items || []).map(item => item.to)))
              const extraLinks = (m.links || []).filter(link => !priceItemTos.has(link.to))
              return (
                <div key={i} style={{ textAlign: m.me ? 'right' : 'left', marginBottom: 8 }}>
                  <div style={{ display: 'inline-block', maxWidth: '100%', textAlign: 'left', background: m.me ? '#dcf5e3' : '#f1f1f1', borderRadius: 10, padding: '6px 10px', overflowWrap: 'anywhere' }}>
                    <span style={{ whiteSpace: 'pre-wrap' }}>{m.text}</span>
                    <PriceCard report={m.price} onNavigate={() => setOpen(false)} />
                    {extraLinks.map((l, j) => (
                      <Link key={j} to={l.to} onClick={() => setOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, color: '#15803d', fontWeight: 600 }}>{l.image && <img src={l.image} alt="" loading="lazy" style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 8, flexShrink: 0 }} />}<span>{l.label}</span></Link>
                    ))}
                  </div>
                </div>
              )
            })}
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
