import { useEffect, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Copy } from 'lucide-react'
import airtelLogo from '../assets/airtel-money.png'

const AGENT = { code: '1003769', name: 'Wilford Nyimbiri' }

const css = `
.ps{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;min-width:0}
.ps-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.ps-due{display:flex;justify-content:space-between;align-items:baseline;gap:10px;color:#637068;font-size:14px}
.ps-due strong{white-space:nowrap;font:800 20px 'Sora',sans-serif;color:#0f1410}
.ps-option{display:flex;align-items:center;gap:12px;width:100%;min-height:68px;padding:12px 14px;border:1px solid #d8e5dc;border-radius:12px;background:#fff;color:#0f1410;text-align:left;cursor:pointer}
.ps-option:hover{border-color:#1a7a4a}
.ps-option>span{flex:1;min-width:0;display:grid;gap:2px}
.ps-option small{color:#637068;font-size:12.5px}
.ps-brand{display:flex;align-items:center;gap:10px;font:700 15px 'DM Sans',sans-serif}
.ps-brand img{display:block;height:28px;width:auto;max-width:100%;object-fit:contain;border-radius:6px}
.ps-back{display:flex;align-items:center;gap:4px;justify-self:start;border:0;background:none;padding:4px 0;color:#1a7a4a;font:700 14px 'DM Sans',sans-serif;cursor:pointer}
.ps-ticket>div{min-width:0;overflow-wrap:anywhere}
.ps-ticket{container-type:inline-size;border-radius:12px;background:#10365c;color:#fff;padding:12px 14px;display:flex;justify-content:space-between;align-items:center;gap:10px}
.ps-code{display:block;white-space:nowrap;font:800 clamp(19px,7vw,26px) 'Sora',sans-serif;letter-spacing:.03em;line-height:1.2}
.ps-copy{display:flex;gap:6px;align-items:center;flex:none;border:0;border-radius:8px;padding:8px 12px;background:#fff;color:#10365c;font-weight:800;cursor:pointer}
.ps-copy svg{flex:none}
@container (max-width:250px){.ps-copy{padding:9px}.ps-copy span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}}
.ps-note{font-size:13px;color:#637068}
.ps-fields{display:grid;gap:8px}
.ps-fields label{display:grid;gap:4px;font-weight:700;font-size:13px}
.ps-fields input{width:100%;min-width:0;height:40px;font-size:16px;font-weight:400;padding:0 10px;border:1px solid #d8e5dc;border-radius:10px;background:#f4f8f5;color:#0f1410}
.ps-fields input::placeholder{font-size:14px;font-weight:400}
.ps-fields input:focus{outline:3px solid rgba(26,122,74,.3);border-color:#1a7a4a;background:#fff}
`

// Logo file: public/pay/paychangu.png. The name shows if it fails to load.
function Brand({ code }) {
  const [missing, setMissing] = useState(false)
  if (code === 'airtel_money') return <span className="ps-brand"><img src={airtelLogo} alt="" />Airtel Money</span>
  return (
    <span className="ps-brand">
      {missing ? 'PayChangu' : <img src="/pay/paychangu.png" alt="PayChangu" onError={() => setMissing(true)} />}
    </span>
  )
}

export default function PaymentStep({ methods, method, open, onOpen, onBack, feeLabel, name, onName, amount, onAmount, transId, onTransId }) {
  const [copied, setCopied] = useState('')
  const top = useRef(null)
  useEffect(() => { top.current?.scrollIntoView({ block: 'nearest' }) }, [open])
  const copy = async () => {
    try { await navigator.clipboard.writeText(AGENT.code); setCopied('Copied') }
    catch { setCopied('Copy failed') }
  }
  return (
    <div className="ps" ref={top}>
      <style>{css}</style>
      {open && (
        <button type="button" className="ps-back" onClick={onBack}>
          <ChevronLeft size={16} aria-hidden="true" />Payment methods
        </button>
      )}
      <div className="ps-due"><span>Verification fee</span><strong>{feeLabel}</strong></div>
      {!open ? (
        methods.map((m) => (
          <button key={m.code} type="button" className="ps-option" onClick={() => onOpen(m.code)}>
            <span>
              <Brand code={m.code} />
              <small>{m.code === 'airtel_money' ? 'Pay to agent code, admin confirms' : 'Secure online checkout'}</small>
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        ))
      ) : (
        <>
          <Brand key={method} code={method} />
          {method === 'airtel_money' ? (
            <>
              <div className="ps-ticket">
                <div><span className="ps-code">{AGENT.code}</span>{AGENT.name}</div>
                <button type="button" className="ps-copy" onClick={copy}>
                  {copied === 'Copied' ? <Check size={15} /> : <Copy size={15} />}<span>{copied || 'Copy'}</span>
                </button>
              </div>
              <p className="ps-note">Pay to this code, check the name, then enter your details.</p>
              <div className="ps-fields">
                <label>Your name<input value={name} onChange={(e) => onName(e.target.value)} autoComplete="name" /></label>
                <label>Amount deposited (MWK)<input value={amount} onChange={(e) => onAmount(e.target.value)} inputMode="numeric" /></label>
                <label>Transaction ID<input value={transId} onChange={(e) => onTransId(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="From your Airtel Money SMS" /></label>
              </div>
            </>
          ) : (
            <p className="ps-note">Tap Pay below to continue to PayChangu. Your request moves to review after payment.</p>
          )}
        </>
      )}
    </div>
  )
}
