import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { parseOfferMessage, formatOfferAmount } from '../../utils/offerMessage'

const FILTERS = ['open', 'resolved', 'dismissed', 'all']
const chip = on => ({
  padding: '6px 12px', borderRadius: 16, border: 'none', cursor: 'pointer',
  fontSize: 12, fontWeight: 700, textTransform: 'capitalize',
  background: on ? '#1a7a4a' : '#f0f5f2', color: on ? '#fff' : '#555',
})

function messageText(body) {
  if (!body) return ''
  const parsed = parseOfferMessage(body)
  return parsed.ok ? `Price offer: ${formatOfferAmount(parsed.offer)}` : body
}

export default function MessageReports({ onChange }) {
  const [rows, setRows] = useState([])
  const [filter, setFilter] = useState('open')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const { data, error: err } = await supabase
      .from('message_reports')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200)
    if (err) {
      setError(err.message)
      setLoading(false)
      return
    }
    const ids = [...new Set(data.flatMap(r => [r.reporter_id, r.reported_user]).filter(Boolean))]
    const names = {}
    if (ids.length) {
      const { data: profs } = await supabase.from('profiles').select('id, full_name').in('id', ids)
      for (const p of profs || []) names[p.id] = p.full_name
    }
    setRows(data.map(r => ({ ...r, reporterName: names[r.reporter_id], reportedName: names[r.reported_user] })))
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  async function setStatus(id, status) {
    const { data, error: err } = await supabase
      .from('message_reports').update({ status }).eq('id', id).select('id')
    if (err || !data?.length) {
      setError(err?.message || 'Could not update the report')
      return
    }
    setRows(rs => rs.map(r => r.id === id ? { ...r, status } : r))
    onChange?.()
  }

  const shown = rows.filter(r => filter === 'all' || r.status === filter)

  return (
    <div style={{ background: '#fff', border: '1px solid #e3ebe6', borderRadius: 14, padding: 16 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        {FILTERS.map(f => (
          <button key={f} type="button" style={chip(filter === f)} onClick={() => setFilter(f)}>{f}</button>
        ))}
        <button type="button" style={{ ...chip(false), marginLeft: 'auto' }} onClick={load}>Refresh</button>
      </div>

      {error && <p role="alert" style={{ color: '#c02626', fontSize: 13 }}>{error}</p>}
      {loading && <p style={{ fontSize: 13 }}>Loading…</p>}
      {!loading && !error && shown.length === 0 && <p style={{ fontSize: 13 }}>No {filter === 'all' ? '' : filter} message reports.</p>}

      {shown.map(r => (
        <div key={r.id} style={{ borderTop: '1px solid #eef2ef', padding: '12px 0', fontSize: 13 }}>
          <div style={{ fontWeight: 700 }}>{r.reason} · {r.reportedName || 'Unknown user'}</div>
          <div style={{ color: '#637068', fontSize: 12 }}>
            Reported by {r.reporterName || 'Unknown user'} · {new Date(r.created_at).toLocaleString()} · {r.status}
          </div>
          <div style={{ margin: '8px 0', padding: '8px 10px', background: '#f5f7f6', borderRadius: 8, overflowWrap: 'anywhere' }}>
            {messageText(r.message_body) || (r.media_url ? 'Attachment only' : 'No text saved')}
            {r.media_url && <> · <a href={r.media_url} target="_blank" rel="noreferrer">Open attachment</a></>}
          </div>
          {r.note && <div style={{ marginBottom: 8 }}>Note: {r.note}</div>}
          <div style={{ display: 'flex', gap: 8 }}>
            {r.status === 'open' ? (
              <>
                <button type="button" style={chip(true)} onClick={() => setStatus(r.id, 'resolved')}>Resolve</button>
                <button type="button" style={chip(false)} onClick={() => setStatus(r.id, 'dismissed')}>Dismiss</button>
              </>
            ) : (
              <button type="button" style={chip(false)} onClick={() => setStatus(r.id, 'open')}>Reopen</button>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
