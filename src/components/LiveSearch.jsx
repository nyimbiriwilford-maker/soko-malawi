import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

const KEY = 'soko_recent_searches'
const readRecent = () => { try { return JSON.parse(localStorage.getItem(KEY)) || [] } catch { return [] } }
const writeRecent = list => { try { localStorage.setItem(KEY, JSON.stringify(list)) } catch { /* private mode */ } }
const clean = t => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim()

// how many letter changes turn a into b
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}

// words and short phrases from what is really on the marketplace, most common first
function useTerms() {
  const [terms, setTerms] = useState([])
  useEffect(() => {
    Promise.all([
      supabase.from('listings').select('title').eq('status', 'published').order('created_at', { ascending: false }).limit(500),
      supabase.from('shops').select('name').eq('is_active', true).limit(200),
      supabase.from('services').select('name').eq('status', 'active').limit(200),
      supabase.from('buyer_requests').select('title').neq('status', 'fulfilled').or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).limit(200),
    ]).then(results => {
      const count = new Map()
      results.flatMap(r => r.data || []).forEach(row => {
        const full = clean(row.title || row.name)
        const words = full.split(' ').filter(w => w.length > 2)
        new Set([...words, full.split(' ').slice(0, 3).join(' ')]).forEach(t => t.length > 2 && count.set(t, (count.get(t) || 0) + 1))
      })
      setTerms([...count].sort((a, b) => b[1] - a[1]).map(([t]) => t))
    }).catch(() => {})
  }, [])
  return terms
}

function suggest(terms, query) {
  const q = clean(query)
  if (!q) return { list: [], fuzzy: false }
  const starts = terms.filter(t => t.startsWith(q) && t !== q)
  const inside = terms.filter(t => !t.startsWith(q) && t.includes(' ' + q))
  const list = [...starts, ...inside].slice(0, 6)
  if (list.length || q.length < 3 || terms.includes(q)) return { list, fuzzy: false }
  const max = q.length > 4 ? 2 : 1
  const near = terms.map(t => [t, distance(q, t)]).filter(x => x[1] <= max).sort((a, b) => a[1] - b[1])
  return { list: near.slice(0, 3).map(x => x[0]), fuzzy: true }
}

export default function LiveSearch({ liveQuery, setLiveQuery, liveResults, liveLoading, onClose, onCommit, navigate }) {
  const input = useRef(null)
  const terms = useTerms()
  const [recent, setRecent] = useState(readRecent)
  const [active, setActive] = useState(-1)
  const q = liveQuery.trim()
  const { list, fuzzy } = useMemo(() => suggest(terms, q), [terms, q])
  const words = q ? list : recent

  useEffect(() => {
    input.current?.focus()
    if (window.__sokoSearchInput__ !== undefined) {
      setLiveQuery(window.__sokoSearchInput__)
      window.__sokoSearchInput__ = undefined
    }
  }, [])

  const commit = value => {
    const v = value.trim()
    if (!v) return
    writeRecent([v, ...recent.filter(r => r.toLowerCase() !== v.toLowerCase())].slice(0, 6))
    onCommit(v)
  }

  const onKeyDown = e => {
    if (e.key === 'Escape') onClose()
    else if (e.key === 'Enter') commit(words[active] || liveQuery)
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && words.length) {
      e.preventDefault()
      setActive(i => e.key === 'ArrowDown' ? (i + 1) % words.length : (i <= 0 ? words.length : i) - 1)
    }
  }

  const bold = word => {
    const i = word.indexOf(clean(q))
    if (!q || i < 0) return word
    const end = i + clean(q).length
    return <>{word.slice(0, i)}<span>{word.slice(i, end)}</span><b>{word.slice(end)}</b></>
  }

  const r = liveResults
  const groups = [
    ['Listings', r.listings, l => ({ go: '/listing/' + l.id, title: l.title, sub: l.price != null ? `MK ${Number(l.price).toLocaleString()}` : '', img: l.images?.[0] })],
    ['Shops', r.shops, x => ({ go: '/shop/' + x.slug, title: x.name, sub: [x.category, x.city].filter(Boolean).join(', '), img: x.logo_url })],
    ['Services', r.services, x => ({ go: '/services/' + x.id, title: x.name, sub: [x.category, x.city].filter(Boolean).join(', ') })],
    ['People looking for', r.requests, x => ({ go: `/looking-for?request=${x.id}`, title: x.title, sub: x.budget ? `Budget MK ${Number(x.budget).toLocaleString()}` : 'Negotiable' })],
  ].filter(g => g[1]?.length)

  return (
    <div className="ls-shade" onClick={onClose}>
      <style>{CSS}</style>
      <div className="ls-panel" role="dialog" aria-label="Search" onClick={e => e.stopPropagation()}>
        <div className="ls-top">
          <div className="ls-field">
            <input ref={input} type="search" enterKeyHint="search" autoComplete="off" aria-label="Search SokoMw"
              placeholder="Search SokoMw" value={liveQuery} onKeyDown={onKeyDown}
              onChange={e => { setActive(-1); setLiveQuery(e.target.value) }} />
            {liveQuery && <button type="button" aria-label="Clear" onClick={() => { setLiveQuery(''); input.current.focus() }}>✕</button>}
          </div>
          <button type="button" className="ls-cancel" onClick={onClose}>Cancel</button>
        </div>

        {q && <button type="button" className="ls-all" onClick={() => commit(q)}>See all results for “{q}”</button>}
        <div className="ls-body">
          {!q && recent.length > 0 && (
            <div className="ls-head">Recent searches
              <button type="button" onClick={() => { setRecent([]); writeRecent([]) }}>Clear</button>
            </div>
          )}
          {fuzzy && list.length > 0 && <div className="ls-head">Did you mean</div>}
          {words.map((w, i) => (
            <button type="button" key={w} className={'ls-word' + (i === active ? ' on' : '')} onClick={() => commit(w)}>
              <i aria-hidden="true">{q ? '⌕' : '↺'}</i><span>{bold(w)}</span>
            </button>
          ))}

          {!q && terms.length > 0 && (
            <>
              <div className="ls-head">Popular on SokoMw</div>
              <div className="ls-chips">
                {terms.filter(t => !t.includes(' ')).slice(0, 8).map(t => <button type="button" key={t} onClick={() => commit(t)}>{t}</button>)}
              </div>
            </>
          )}

          {q && groups.map(([label, rows, map]) => (
            <section key={label}>
              <div className="ls-head">{label}</div>
              {rows.map(row => {
                const x = map(row)
                return (
                  <button type="button" key={row.id} className="ls-row" onClick={() => { commitRecentOnly(q); navigate(x.go) }}>
                    <span className="ls-img">{x.img ? <img src={x.img} alt="" /> : x.title?.[0]?.toUpperCase()}</span>
                    <span className="ls-text"><b>{x.title}</b><small>{x.sub}</small></span>
                  </button>
                )
              })}
            </section>
          ))}

          {q && liveLoading && <p>Searching…</p>}
          {q && !liveLoading && !groups.length && <p>Nothing matches “{q}” yet.</p>}
        </div>
      </div>
    </div>
  )

  function commitRecentOnly(v) {
    writeRecent([v, ...recent.filter(x => x.toLowerCase() !== v.toLowerCase())].slice(0, 6))
  }
}

const CSS = `
.ls-shade { position:fixed; inset:0; z-index:10002; background:rgba(0,0,0,.4); display:flex; justify-content:center; align-items:flex-start; }
.ls-panel, .ls-panel * { box-sizing:border-box; margin:0; padding:0; font-family:'Inter',system-ui,sans-serif; }
.ls-panel { width:100%; height:100dvh; background:#fff; color:#202124; display:flex; flex-direction:column; text-align:left; }
.ls-panel button { border:0; background:none; cursor:pointer; color:inherit; text-align:left; }
.ls-panel button:focus-visible { outline:2px solid #0F9D58; outline-offset:-2px; }
.ls-top { display:flex; gap:8px; align-items:center; padding:10px 12px; border-bottom:1px solid #e8eaed; }
.ls-field { flex:1; min-width:0; display:flex; align-items:center; background:#f1f3f4; border-radius:10px; padding:0 4px 0 14px; }
.ls-field:focus-within { box-shadow:0 0 0 2px #0F9D58; }
.ls-field input { flex:1; min-width:0; height:44px; border:0; outline:0; background:none; font-size:16px; }
.ls-field input::-webkit-search-cancel-button { display:none; }
.ls-field button { width:36px; height:36px; color:#5f6368; text-align:center; }
.ls-panel .ls-cancel { font-size:14px; font-weight:600; height:44px; padding:0 4px; }
.ls-body { flex:1; overflow-y:auto; padding:8px 0 24px; }
.ls-head { display:flex; justify-content:space-between; padding:12px 16px 4px; font-size:13px; font-weight:700; color:#5f6368; }
.ls-head button { color:#0a7a44; font-weight:600; }
.ls-panel .ls-word, .ls-panel .ls-row { width:100%; display:flex; align-items:center; gap:12px; padding:0 16px; min-height:44px; }
.ls-panel .ls-row { padding:8px 16px; }
.ls-panel .ls-word:hover, .ls-panel .ls-word.on, .ls-panel .ls-row:hover { background:#f1f8f4; }
.ls-word i { width:20px; font-style:normal; font-size:18px; color:#80868b; }
.ls-word span { font-size:15px; } .ls-word span b { font-weight:700; }
.ls-img { width:44px; height:44px; flex:none; border-radius:8px; overflow:hidden; background:#e8f5ee; color:#0a7a44; display:flex; align-items:center; justify-content:center; font-weight:700; }
.ls-img img { width:100%; height:100%; object-fit:cover; }
.ls-text { min-width:0; }
.ls-text b, .ls-text small { display:block; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
.ls-text b { font-size:14px; font-weight:600; } .ls-text small { font-size:12px; color:#5f6368; }
.ls-chips { display:flex; flex-wrap:wrap; gap:8px; padding:8px 16px; }
.ls-panel .ls-chips button { border:1px solid #dadce0; border-radius:8px; padding:8px 12px; font-size:14px; }
.ls-body p { padding:16px; color:#5f6368; font-size:14px; }
.ls-panel .ls-all { display:block; flex:none; width:calc(100% - 24px); margin:10px 12px 0; min-height:46px; border-radius:8px; background:#0F9D58; color:#fff; font-weight:700; text-align:center; }
@media (min-width:768px) {
  .ls-shade { padding-top:12px; }
  .ls-panel { width:640px; height:auto; max-height:80vh; border-radius:14px; overflow:hidden; box-shadow:0 16px 48px rgba(0,0,0,.2); }
}
`
