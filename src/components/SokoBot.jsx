import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  ArrowUp,
  MessageCircle,
  Package,
  Search,
  Store,
  Wrench,
  X,
} from 'lucide-react'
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

function resultIconFor(to = '') {
  if (to.startsWith('/listing/')) return Package
  if (to.startsWith('/shop/')) return Store
  if (to.startsWith('/services/')) return Wrench
  if (to.startsWith('/looking-for?request=')) return Search
  return null
}

function ResultFallbackIcon({ to, size }) {
  const iconSize = Math.round(size * 0.42)
  if (to.startsWith('/listing/')) return <Package size={iconSize} strokeWidth={1.8} />
  if (to.startsWith('/shop/')) return <Store size={iconSize} strokeWidth={1.8} />
  if (to.startsWith('/services/')) return <Wrench size={iconSize} strokeWidth={1.8} />
  if (to.startsWith('/looking-for?request=')) return <Search size={iconSize} strokeWidth={1.8} />
  return null
}

function ResultThumbnail({ to, image, size = 64 }) {
  const [failedSrc, setFailedSrc] = useState(null)
  if (!resultIconFor(to)) return null

  if (image && failedSrc !== image) {
    return (
      <img
        src={image}
        alt=""
        loading="lazy"
        onError={() => setFailedSrc(image)}
        className="sokobot-result-image"
        style={{ width: size, height: size }}
      />
    )
  }

  return (
    <span
      aria-hidden="true"
      className="sokobot-result-placeholder"
      style={{ width: size, height: size }}
    >
      <ResultFallbackIcon to={to} size={size} />
    </span>
  )
}

function answerDetails(answer, label) {
  const line = answer.split('\n').find((value) => value.trimStart().startsWith('- ') && value.includes(label))
  if (!line) return { price: '', place: '' }
  const tail = line.slice(line.indexOf(label) + label.length).replace(/^[:,\s]+/, '')
  const priceMatch = tail.match(/\b(?:budget\s+MWK\s+[\d,]+|MWK\s+[\d,]+|rate\s+[^,]+)/i)
  const place = tail
    .replace(priceMatch?.[0] || '', '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' · ')
  return { price: priceMatch?.[0] || '', place }
}

function ResultRow({ to, image, label, price = '', place = '', onNavigate }) {
  return (
    <Link to={to} onClick={onNavigate} className="sokobot-result-row">
      <ResultThumbnail to={to} image={image} />
      <span className="sokobot-result-copy">
        <span className="sokobot-result-title">{label}</span>
        {price && <span className="sokobot-result-price">{price}</span>}
        {place && <span className="sokobot-result-place">{place}</span>}
      </span>
    </Link>
  )
}

function CityBar({ entry, max }) {
  const width = max > 0 ? Math.max(4, Math.round((entry.median / max) * 100)) : 4
  return (
    <div title={`${entry.city}: ${formatMoney(entry.median)} from ${entry.count} post${entry.count === 1 ? '' : 's'}`} className="sokobot-city-bar">
      <span className="sokobot-city-name">{entry.city}</span>
      <div className="sokobot-city-track">
        <div className="sokobot-city-fill" style={{ width: `${width}%` }} />
      </div>
      <span className="sokobot-city-value">{formatShort(entry.median)} · {entry.count}</span>
    </div>
  )
}

function PriceCard({ report, onNavigate }) {
  if (!report?.sections?.length) return null
  return (
    <div className="sokobot-price-report">
      <div className="sokobot-price-heading">Price check: {report.item}</div>
      <div className="sokobot-price-caption">
        {report.postsUsed} post{report.postsUsed === 1 ? '' : 's'} used
        {report.outliersExcluded > 0 ? ` · ${report.outliersExcluded} outlier${report.outliersExcluded === 1 ? '' : 's'} excluded` : ''}
      </div>
      <div className="sokobot-price-table-wrap">
        <table className="sokobot-price-table">
          <thead>
            <tr>
              <th>Type</th>
              <th>Used</th>
              <th>Low</th>
              <th>Typical</th>
              <th>High</th>
            </tr>
          </thead>
          <tbody>
            {report.sections.map((section) => (
              <tr key={section.key}>
                <td>{section.label}</td>
                <td>{section.count}</td>
                <td>{section.low == null ? '—' : formatShort(section.low)}</td>
                <td>{section.median == null ? '—' : formatShort(section.median)}</td>
                <td>{section.high == null ? '—' : formatShort(section.high)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="sokobot-price-note">All figures in MWK.</div>
      {report.sections.map((section) => (
        <div key={section.key} className="sokobot-price-section">
          <div className="sokobot-price-section-heading">{section.label}</div>
          {section.outliersExcluded > 0 && (
            <div className="sokobot-outlier-note">
              {section.outliersExcluded} outlier{section.outliersExcluded === 1 ? '' : 's'} excluded
              {section.outlierValues?.length > 0 ? ` (${section.outlierValues.map(formatShort).join(', ')})` : ''}
            </div>
          )}
          {section.median == null ? (
            <div className="sokobot-insufficient-note">
              Not enough data for a typical price ({section.count} post{section.count === 1 ? '' : 's'}).
            </div>
          ) : section.typicalByCity.length > 0 && (
            <div className="sokobot-city-list">
              <div className="sokobot-city-list-label">Typical price by city (MWK · posts)</div>
              {section.typicalByCity.map((entry) => (
                <CityBar key={entry.city} entry={entry} max={Math.max(...section.typicalByCity.map((item) => item.median))} />
              ))}
            </div>
          )}
          {section.items?.length > 0 && (
            <div className="sokobot-result-list sokobot-price-items">
              {section.items.map((item) => (
                <ResultRow key={item.to} to={item.to} image={item.image} label={item.label} price={formatMoney(item.price)} place={item.city} onNavigate={onNavigate} />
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
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const [compactLauncher, setCompactLauncher] = useState(false)
  const [launcherVisible, setLauncherVisible] = useState(true)
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [text, setText] = useState('')
  const [chat, setChat] = useState([])
  const [busy, setBusy] = useState(false)
  const [preferred, setPreferred] = useState(null)
  const hasSentMessage = chat.some(m => m.me)

  useEffect(() => {
    let active = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsAuthenticated(Boolean(session?.user))
    })
    supabase.auth.getSession()
      .then(({ data }) => {
        if (active) setIsAuthenticated(Boolean(data.session?.user))
      })
      .catch(() => {
        if (active) setIsAuthenticated(false)
      })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => setCompactLauncher(true), 4000)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    let lastScrollY = window.scrollY
    let scrollStopTimer

    function handleScroll() {
      const currentScrollY = window.scrollY
      if (Math.abs(currentScrollY - lastScrollY) < 6) return
      if (currentScrollY > lastScrollY) setLauncherVisible(false)
      if (currentScrollY < lastScrollY) setLauncherVisible(true)
      lastScrollY = currentScrollY

      window.clearTimeout(scrollStopTimer)
      scrollStopTimer = window.setTimeout(() => setLauncherVisible(true), 700)
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', handleScroll)
      window.clearTimeout(scrollStopTimer)
    }
  }, [])

  const isAuthRoute = ['/login', '/reset-password', '/onboarding'].includes(location.pathname)
  const isChatRoute = location.pathname === '/chats' || location.pathname.startsWith('/chat/')
  // The posting flow has its own bottom action bar
  const isPostRoute = location.pathname === '/post' || location.pathname.startsWith('/post/')
  if (!isAuthenticated || isAuthRoute || isChatRoute || isPostRoute) return null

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
    <>
      <style>{`
        .sokobot-shell {
          --sokobot-green: #1a7a4a;
          --sokobot-green-dark: #0d4a2c;
          --sokobot-green-soft: #e6f7ed;
          --sokobot-surface: #f4f8f5;
          --sokobot-line: #dce8df;
          --sokobot-muted: #68766d;
          --sokobot-orange: #ff7a1a;
          position: fixed;
          right: 24px;
          bottom: 24px;
          z-index: 9999;
          font-family: 'DM Sans', sans-serif;
          color: #17231b;
        }
        .sokobot-shell *, .sokobot-shell *::before, .sokobot-shell *::after { box-sizing: border-box; }
        .sokobot-shell button, .sokobot-shell input { font: inherit; }
        .sokobot-shell button:focus-visible, .sokobot-shell a:focus-visible, .sokobot-shell input:focus-visible {
          outline: 3px solid var(--sokobot-orange);
          outline-offset: 3px;
        }
        .sokobot-panel {
          position: fixed;
          right: 24px;
          bottom: 98px;
          display: flex;
          flex-direction: column;
          width: min(400px, calc(100vw - 32px));
          height: min(680px, calc(100dvh - 122px));
          min-height: 420px;
          z-index: 1001;
          overflow: hidden;
          border-radius: 20px;
          background: #fff;
          box-shadow: 0 16px 48px rgba(18, 48, 30, .19);
          animation: sokobot-open 170ms ease-out both;
        }
        .sokobot-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          min-height: 82px;
          padding: 14px 16px;
          border-bottom: 1px solid var(--sokobot-line);
          background: #fff;
          color: #17231b;
        }
        .sokobot-identity { display: flex; align-items: center; min-width: 0; }
        .sokobot-heading { display: flex; flex-direction: column; min-width: 0; line-height: 1.3; }
        .sokobot-heading strong { color: #17231b; font-size: 17px; font-weight: 700; }
        .sokobot-heading span { margin-top: 3px; color: var(--sokobot-muted); font-size: 12px; }
        .sokobot-header-actions { display: flex; flex: 0 0 auto; gap: 4px; }
        .sokobot-new-chat, .sokobot-close {
          display: grid;
          width: 44px;
          height: 44px;
          place-items: center;
          border: 1px solid transparent;
          border-radius: 10px;
          background: #fff;
          color: var(--sokobot-green);
          cursor: pointer;
        }
        .sokobot-new-chat { width: auto; min-width: 82px; padding: 0 10px; font-size: 13px; font-weight: 700; }
        .sokobot-new-chat:hover:not(:disabled), .sokobot-close:hover { background: var(--sokobot-surface); }
        .sokobot-new-chat:disabled { cursor: default; opacity: .45; }
        .sokobot-messages {
          display: flex;
          flex: 1;
          flex-direction: column;
          gap: 16px;
          min-height: 0;
          overflow-y: auto;
          padding: 20px 18px 16px;
          background: #fff;
          overscroll-behavior: contain;
          scrollbar-color: #c7d7cb transparent;
          scrollbar-width: thin;
        }
        .sokobot-welcome { color: #17231b; font-size: 18px; font-weight: 700; line-height: 1.4; }
        .sokobot-suggestions { display: flex; flex-direction: column; width: 100%; }
        .sokobot-suggestion {
          display: flex;
          width: 100%;
          min-height: 44px;
          align-items: center;
          padding: 10px 2px;
          border: 0;
          border-bottom: 1px solid var(--sokobot-line);
          border-radius: 0;
          background: transparent;
          color: #26352b;
          font-size: 15px;
          line-height: 1.3;
          text-align: left;
          cursor: pointer;
        }
        .sokobot-suggestion:hover:not(:disabled) { color: var(--sokobot-green); }
        .sokobot-suggestion:disabled { cursor: default; opacity: .55; }
        .sokobot-message-line { display: flex; width: 100%; flex-direction: column; align-items: flex-start; gap: 8px; }
        .sokobot-message-line.is-user { align-items: flex-end; }
        .sokobot-user-bubble, .sokobot-bot-copy {
          max-width: 90%;
          padding: 11px 14px;
          border-radius: 16px;
          font-size: 15px;
          line-height: 1.5;
          overflow-wrap: anywhere;
          white-space: pre-wrap;
        }
        .sokobot-user-bubble { border-bottom-right-radius: 5px; background: var(--sokobot-green); color: #fff; }
        .sokobot-bot-copy { border-bottom-left-radius: 5px; background: #f0f5f1; color: #26352b; }
        .sokobot-result-list { display: flex; width: 100%; flex-direction: column; }
        .sokobot-result-row {
          display: flex;
          min-height: 80px;
          align-items: center;
          gap: 12px;
          padding: 8px 2px;
          border-bottom: 1px solid var(--sokobot-line);
          color: inherit;
          text-decoration: none;
          transition: background 130ms ease;
        }
        .sokobot-result-row:first-child { border-top: 1px solid var(--sokobot-line); }
        .sokobot-result-row:hover { background: #f8fbf9; }
        .sokobot-result-image, .sokobot-result-placeholder {
          display: grid;
          flex: 0 0 auto;
          place-items: center;
          border-radius: 12px;
          object-fit: cover;
        }
        .sokobot-result-placeholder { border: 1px solid #d4e6da; background: #edf6f0; color: var(--sokobot-green); }
        .sokobot-result-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 2px; }
        .sokobot-result-title {
          display: -webkit-box;
          overflow: hidden;
          color: #243329;
          font-size: 14px;
          font-weight: 600;
          line-height: 1.35;
          overflow-wrap: anywhere;
          -webkit-box-orient: vertical;
          -webkit-line-clamp: 2;
        }
        .sokobot-result-price { color: var(--sokobot-green); font-size: 14px; font-weight: 700; line-height: 1.3; }
        .sokobot-result-place { overflow: hidden; color: var(--sokobot-muted); font-size: 12px; line-height: 1.3; text-overflow: ellipsis; white-space: nowrap; }
        .sokobot-action-link {
          display: inline-flex;
          min-height: 44px;
          align-items: center;
          margin-top: 4px;
          padding: 8px 2px;
          color: var(--sokobot-green);
          font-size: 14px;
          font-weight: 700;
          text-decoration: none;
        }
        .sokobot-action-link:hover { color: var(--sokobot-green-dark); text-decoration: underline; }
        .sokobot-price-report { width: 100%; margin-top: 4px; padding: 14px; border: 1px solid var(--sokobot-line); border-radius: 14px; background: #fbfdfb; color: #26352b; white-space: normal; }
        .sokobot-price-heading { font-size: 14px; font-weight: 700; }
        .sokobot-price-caption, .sokobot-price-note { color: var(--sokobot-muted); font-size: 11px; }
        .sokobot-price-caption { margin-top: 3px; }
        .sokobot-price-table-wrap { width: 100%; margin-top: 9px; overflow-x: auto; }
        .sokobot-price-table { width: 100%; border-collapse: collapse; font-size: 11px; }
        .sokobot-price-table th, .sokobot-price-table td { padding: 6px 4px; border-bottom: 1px solid #e8eee9; text-align: right; white-space: nowrap; }
        .sokobot-price-table th { color: var(--sokobot-muted); font-size: 10px; font-weight: 600; }
        .sokobot-price-table th:first-child, .sokobot-price-table td:first-child { text-align: left; }
        .sokobot-price-table td:first-child { font-weight: 600; }
        .sokobot-price-note { margin-top: 6px; }
        .sokobot-price-section { margin-top: 14px; }
        .sokobot-price-section-heading { font-size: 12px; font-weight: 700; }
        .sokobot-outlier-note, .sokobot-insufficient-note { margin-top: 5px; color: #7a5b22; font-size: 11px; line-height: 1.45; }
        .sokobot-insufficient-note { padding: 7px 9px; border-radius: 8px; background: #fff8eb; }
        .sokobot-city-list { margin-top: 8px; }
        .sokobot-city-list-label { margin-bottom: 4px; color: var(--sokobot-muted); font-size: 10px; }
        .sokobot-city-bar { display: flex; align-items: center; gap: 7px; margin-top: 5px; }
        .sokobot-city-name, .sokobot-city-value { flex: 0 0 58px; overflow: hidden; color: #56645a; font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
        .sokobot-city-track { height: 7px; flex: 1; overflow: hidden; border-radius: 99px; background: #e7efe9; }
        .sokobot-city-fill { height: 100%; border-radius: inherit; background: var(--sokobot-green); }
        .sokobot-city-value { text-align: right; }
        .sokobot-price-items { margin-top: 8px; }
        .sokobot-typing { display: flex; min-height: 38px; align-items: center; gap: 5px; padding: 0 13px; border-radius: 16px; border-bottom-left-radius: 5px; background: #f0f5f1; }
        .sokobot-typing span { width: 6px; height: 6px; border-radius: 50%; background: #678574; animation: sokobot-dot 900ms ease-in-out infinite; }
        .sokobot-typing span:nth-child(2) { animation-delay: 120ms; }
        .sokobot-typing span:nth-child(3) { animation-delay: 240ms; }
        .sokobot-composer-wrap { padding: 12px 16px max(14px, env(safe-area-inset-bottom)); border-top: 1px solid #edf2ee; background: #fff; }
        .sokobot-composer { display: flex; min-height: 56px; align-items: center; gap: 8px; padding: 5px 6px 5px 17px; border: 1px solid #d9e5dc; border-radius: 999px; background: #f8faf8; }
        .sokobot-composer:focus-within { border-color: var(--sokobot-green); box-shadow: 0 0 0 3px rgba(26,122,74,.12); }
        .sokobot-shell .sokobot-input,
        .sokobot-shell .sokobot-input:focus,
        .sokobot-shell .sokobot-input:focus-visible {
          width: 100%;
          min-width: 0;
          height: 44px;
          border: 0 !important;
          outline: none !important;
          box-shadow: none !important;
          background: transparent;
          color: #17231b;
          font-size: 15px;
        }
        .sokobot-input::placeholder { color: #78867c; opacity: 1; }
        .sokobot-send {
          display: inline-flex;
          min-width: 72px;
          height: 44px;
          align-items: center;
          justify-content: center;
          padding: 0 16px;
          border: 0;
          border-radius: 999px;
          background: var(--sokobot-green);
          color: #fff;
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
        }
        .sokobot-send:hover:not(:disabled) { background: var(--sokobot-green-dark); }
        .sokobot-send:disabled { background: #d7e2da; color: #7d8b81; cursor: default; }
        .sokobot-launcher {
          display: inline-flex;
          width: 166px;
          min-width: 166px;
          height: 44px;
          align-items: center;
          justify-content: flex-start;
          gap: 8px;
          padding: 0 12px;
          border: 2px solid var(--sokobot-green);
          border-radius: 999px;
          background: #fff;
          box-shadow: 0 3px 12px rgba(13,74,44,.18);
          color: var(--sokobot-green);
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
          overflow: hidden;
          transition: width .28s ease, min-width .28s ease, padding .28s ease, background-color .28s ease, border-color .28s ease, box-shadow .28s ease, opacity .2s ease, transform .2s ease;
          animation: sokobot-fade .2s ease;
          -webkit-tap-highlight-color: transparent;
        }
        .sokobot-launcher:hover { background: #fff; }
        .sokobot-launcher.is-hidden { opacity: 0; transform: translateY(12px) scale(.9); visibility: hidden; transition: opacity .2s ease, transform .2s ease, visibility 0s .2s; }
        .sokobot-launcher:active, .sokobot-send:active:not(:disabled), .sokobot-close:active, .sokobot-suggestion:active:not(:disabled) { transform: scale(.94); }
        .sokobot-send, .sokobot-close, .sokobot-suggestion { transition: transform .12s ease, background-color .15s ease; }
        .sokobot-panel.is-closing { animation: sokobot-close .16s ease-in forwards; pointer-events: none; }
        @keyframes sokobot-fade { from { opacity: 0; } }
        @keyframes sokobot-close { to { opacity: 0; transform: translateY(8px) scale(.985); } }
        .sokobot-launcher-label { max-width: 100px; flex: 0 0 auto; overflow: hidden; opacity: 1; white-space: nowrap; transition: opacity 100ms ease, max-width 300ms ease 80ms; }
        .sokobot-launcher-icon { display: block; width: 22px; height: 22px; flex: 0 0 auto; overflow: hidden; opacity: 1; fill: #fff; stroke: var(--sokobot-green); filter: drop-shadow(0 1px 2px rgba(13,74,44,.18)); }
        .sokobot-launcher.is-compact { width: 44px; min-width: 44px; height: 44px; padding: 0; border-color: transparent; border-radius: 50%; background: transparent; box-shadow: none; }
        .sokobot-launcher.is-compact:hover { background: transparent; }
        .sokobot-launcher.is-compact .sokobot-launcher-label { max-width: 0; opacity: 0; }
        .sokobot-launcher.is-compact .sokobot-launcher-icon { width: 34px; height: 34px; transition: width .28s ease, height .28s ease; }
        @keyframes sokobot-open { from { opacity: 0; transform: translateY(8px) scale(.985); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes sokobot-dot { 0%, 60%, 100% { opacity: .4; transform: translateY(0); } 30% { opacity: 1; transform: translateY(-4px); } }
        @keyframes sokobot-icon-bounce { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.14); } }
        @media (max-width: 560px) {
          .sokobot-shell { right: 14px; bottom: calc(var(--bottom-nav-h, 60px) + env(safe-area-inset-bottom, 0px) + 12px); }
          .sokobot-panel { inset: 0; width: 100%; height: 100dvh; min-height: 0; max-height: none; border-radius: 0; }
          .sokobot-header { min-height: 72px; padding: 10px 12px; }
          .sokobot-messages { padding: 16px 14px 12px; }
          .sokobot-composer-wrap { padding: 10px 12px max(12px, env(safe-area-inset-bottom)); }
          .sokobot-result-row { gap: 10px; }
        }
        @media (min-width: 561px) and (max-width: 768px) {
          .sokobot-shell { right: 16px; bottom: calc(var(--bottom-nav-h, 60px) + env(safe-area-inset-bottom, 0px) + 12px); }
          .sokobot-panel { inset: 0; width: 100%; height: 100dvh; min-height: 0; max-height: none; border-radius: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .sokobot-shell *, .sokobot-shell *::before, .sokobot-shell *::after { scroll-behavior: auto !important; animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; }
          .sokobot-shell .sokobot-launcher { width: 44px; min-width: 44px; height: 44px; padding: 0; border-color: transparent; border-radius: 50%; background: transparent; box-shadow: none; transition: none !important; }
          .sokobot-shell .sokobot-launcher-label { display: none; }
          .sokobot-shell .sokobot-launcher-icon { width: 34px; height: 34px; opacity: 1; animation: none !important; transition: none !important; }
        }
        .sokobot-shell .sokobot-launcher, .sokobot-shell .sokobot-launcher.is-compact {
          height: 52px; border: 0; border-radius: 999px; color: #fff;
          background: linear-gradient(135deg, #22925a, #0f5c36);
          box-shadow: 0 8px 22px rgba(13,74,44,.28), inset 0 0 0 1px rgba(255,255,255,.16);
        }
        .sokobot-shell .sokobot-launcher { width: 168px; min-width: 168px; padding: 0 0 0 13px; justify-content: flex-start; gap: 9px; }
        .sokobot-shell .sokobot-launcher.is-compact { width: 52px; min-width: 52px; gap: 0; }
        .sokobot-shell .sokobot-launcher-icon, .sokobot-shell .sokobot-launcher.is-compact .sokobot-launcher-icon { position: relative; display: grid; place-items: center; width: 26px; height: 26px; overflow: visible; fill: none; stroke: currentColor; filter: none; }
        .sokobot-avatar { width: 42px; height: 42px; margin-right: 11px; display: grid; place-items: center; border-radius: 50%; background: #1a7a4a; color: #fff; }
        .sokobot-shell .sokobot-send { min-width: 44px; width: 44px; flex: 0 0 44px; padding: 0; }
        .sokobot-shell .sokobot-suggestions { flex-direction: row; flex-wrap: wrap; gap: 8px; }
        .sokobot-shell .sokobot-suggestion { width: auto; min-height: 40px; padding: 8px 14px; border: 1px solid #d4e6da; border-radius: 999px; background: #f7fbf8; font-size: 14px; }
        .sokobot-shell .sokobot-suggestion:hover:not(:disabled) { border-color: #1a7a4a; background: #e6f7ed; }
        /* launcher size and motion */
        .sokobot-shell .sokobot-launcher, .sokobot-shell .sokobot-launcher.is-compact {
          height: 48px; border: 2px solid #ff9d1f; transform-origin: right center;
          transition: width .3s cubic-bezier(.22,1,.36,1), min-width .3s cubic-bezier(.22,1,.36,1), opacity .25s ease, transform .4s cubic-bezier(.34,1.45,.64,1), visibility 0s;
        }
        .sokobot-shell .sokobot-launcher { width: 158px; min-width: 158px; padding: 0 0 0 10px; }
        .sokobot-shell .sokobot-launcher.is-compact { width: 48px; min-width: 48px; }
        .sokobot-shell .sokobot-launcher-icon, .sokobot-shell .sokobot-launcher.is-compact .sokobot-launcher-icon { width: 24px; height: 24px; }
        .sokobot-shell .sokobot-launcher-icon svg { width: 22px; height: 22px; }
        .sokobot-shell .sokobot-launcher.is-hidden {
          opacity: 0; visibility: hidden; transform: translateX(calc(100% + 24px)) scale(.6);
          transition: opacity .2s ease, transform .25s cubic-bezier(.4,0,1,1), visibility 0s .25s;
        }
        .sokobot-shell .sokobot-launcher:active { transform: scale(.92); }
        @media (max-width: 768px) {
          .sokobot-shell .sokobot-launcher, .sokobot-shell .sokobot-launcher.is-compact { height: 44px; }
          .sokobot-shell .sokobot-launcher { width: 150px; min-width: 150px; padding-left: 9px; }
          .sokobot-shell .sokobot-launcher.is-compact { width: 44px; min-width: 44px; padding-left: 9px; }
          .sokobot-shell .sokobot-launcher-icon svg { width: 20px; height: 20px; }
        }
      `}</style>
      <div className="sokobot-shell">
      {open && (
        <section
          className={`sokobot-panel${closing ? ' is-closing' : ''}`}
          aria-label="SokoBot chat"
          onAnimationEnd={e => { if (closing && e.target === e.currentTarget) { setOpen(false); setClosing(false) } }}
        >
          <header className="sokobot-header">
            <div className="sokobot-identity">
              <span className="sokobot-avatar" aria-hidden="true"><MessageCircle size={22} strokeWidth={2} /></span>
              <span className="sokobot-heading">
                <strong>SokoBot</strong>
                <span>English or Chichewa</span>
              </span>
            </div>
            <div className="sokobot-header-actions">
              <button
                className="sokobot-new-chat"
                type="button"
                title="New chat"
                aria-label="Start a new chat"
                disabled={busy}
                onClick={() => { setChat([]); setText(''); setPreferred(null) }}
              >
                New chat
              </button>
              <button
                className="sokobot-close"
                type="button"
                title="Close chat"
                aria-label="Close SokoBot"
                onClick={() => setClosing(true)}
              >
                <X size={22} strokeWidth={2} />
              </button>
            </div>
          </header>
          <div className="sokobot-messages" aria-live="polite">
            {!hasSentMessage && (
              <>
                <div className="sokobot-welcome">What are you looking for?</div>
                <div className="sokobot-suggestions">
                  {SUGGESTIONS.map(suggestion => (
                    <button
                      key={suggestion}
                      type="button"
                      disabled={busy}
                      onClick={() => sendMessage(suggestion)}
                      className="sokobot-suggestion"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </>
            )}
            {chat.map((m, i) => {
              const priceItemTos = new Set((m.price?.sections || []).flatMap(section => (section.items || []).map(item => item.to)))
              const extraLinks = (m.links || []).filter(link => !priceItemTos.has(link.to))
              const resultLinks = extraLinks.filter(link => resultIconFor(link.to))
              const actionLinks = extraLinks.filter(link => !resultIconFor(link.to))
              const visibleText = resultLinks.length
                ? m.text.split('\n').filter(line => !line.trimStart().startsWith('- ')).join('\n').trim()
                : m.text
              return (
                <div key={i} className={`sokobot-message-line${m.me ? ' is-user' : ''}`}>
                  {m.me ? (
                    <div className="sokobot-user-bubble">{m.text}</div>
                  ) : (
                    <>
                      {visibleText && <div className="sokobot-bot-copy">{visibleText}</div>}
                      <PriceCard report={m.price} onNavigate={() => setOpen(false)} />
                      {resultLinks.length > 0 && (
                        <div className="sokobot-result-list">
                          {resultLinks.map((link, j) => {
                            const details = answerDetails(m.text, link.label)
                            return <ResultRow key={link.to || j} {...link} {...details} onNavigate={() => setOpen(false)} />
                          })}
                        </div>
                      )}
                      {actionLinks.map((link, j) => (
                        <Link key={link.to || j} to={link.to} onClick={() => setOpen(false)} className="sokobot-action-link">{link.label}</Link>
                      ))}
                    </>
                  )}
                </div>
              )
            })}
            {busy && (
              <div className="sokobot-message-line" role="status" aria-label="SokoBot is typing">
                <div className="sokobot-typing"><span /><span /><span /></div>
              </div>
            )}
          </div>
          <div className="sokobot-composer-wrap">
            <form onSubmit={send} className="sokobot-composer">
              <input
                value={text}
                onChange={e => setText(e.target.value)}
                maxLength={1000}
                placeholder="Funsani / Ask..."
                aria-label="Ask SokoBot"
                className="sokobot-input"
              />
              <button type="submit" disabled={busy || !text.trim()} className="sokobot-send" title="Send message">
                <ArrowUp size={20} strokeWidth={2.6} aria-label="Send" />
              </button>
            </form>
          </div>
        </section>
      )}
      {!open && <button
        type="button"
        onClick={() => { setClosing(false); setOpen(true) }}
        className={`sokobot-launcher${compactLauncher ? ' is-compact' : ''}${launcherVisible ? '' : ' is-hidden'}`}
        aria-label="Ask SokoBot"
        title="Open SokoBot"
      >
        <span className="sokobot-launcher-label">Ask SokoBot</span>
        <span className="sokobot-launcher-icon" aria-hidden="true">
          <MessageCircle size={26} strokeWidth={2} />
        </span>
      </button>}
      </div>
    </>
  )
}
