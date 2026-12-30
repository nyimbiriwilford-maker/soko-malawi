const fs = require('fs')
const W = 'src/components/VerificationWizard.jsx', L = 'src/lib/verification.js'
let s = fs.readFileSync(W, 'utf8'), l = fs.readFileSync(L, 'utf8')
if (s.includes('applyAgain')) { console.log('Already done'); process.exit() }
const swap = (src, a, b) => {
  if (!a.test(src)) { console.log('No change: could not find', a.source); process.exit(1) }
  return src.replace(a, b)
}

// A rejection alone is not proof of payment
l = swap(l, /(const pastPaymentStage = \[[^\]]*?)\s*VERIFICATION_STATUSES\.REJECTED,/, (m, a) => a)

s = swap(s, /\n  function continueAdditionalInfo\(\) \{/, (m) => `
  async function applyAgain() {
    setBoot(true)
    setError('')
    try {
      const { data: reopened, error: e } = await supabase.rpc('reapply_verification', { p_request_id: request.id })
      if (e) throw e
      // Not paid: start a new application, which asks for payment
      if (!reopened) {
        await ensureVerificationDraft({ userId: user.id, typeCode, typeId: selectedType?.id, settings, wizardStep: 'welcome' })
      }
      setReloadKey((k) => k + 1)
    } catch (e) {
      setError(e?.message || 'Could not start a new application.')
      setBoot(false)
    }
  }

  async function sendReport() {
    const id = await reportVerificationAnomaly({
      category: 'seller_report', message: reportText.trim(), requestId: request?.id, sellerId: user.id,
    })
    setReportState(id ? 'sent' : 'failed')
  }
` + m)

s = swap(s, /\n  const \[issues, setIssues\] = useState\(\[\]\)/, (m) => `
  const [reloadKey, setReloadKey] = useState(0)
  const [reportState, setReportState] = useState('')
  const [reportText, setReportText] = useState('')` + m)

s = swap(s, /\[user\?\.id, refreshDocs, refreshPayments, refreshTimeline\]\)/, '[user?.id, reloadKey, refreshDocs, refreshPayments, refreshTimeline])')
s = swap(s, /\n  ensureVerificationDraft,/, '\n  ensureVerificationDraft,\n  reportVerificationAnomaly,')

s = swap(s, /\n[ \t]*<h4 className="vw-h"[^>]*>Activity<\/h4>/, (m) => `
                      <div className="vw-report">
                        {reportState === 'sent' ? (
                          <p className="vw-fine" role="status">Report sent. Our team will check it.</p>
                        ) : reportState ? (
                          <>
                            <textarea className="vw-input" rows={3} maxLength={500} value={reportText}
                              aria-label="Describe the problem" placeholder="What is wrong?"
                              onChange={(e) => setReportText(e.target.value)} />
                            {reportState === 'failed' && <p className="vw-fine" role="alert">Could not send. Try again in a minute.</p>}
                            <button type="button" className="vw-btn-secondary" disabled={!reportText.trim()} onClick={sendReport}>Send report</button>
                          </>
                        ) : (
                          <button type="button" className="vw-linkish" onClick={() => setReportState('open')}>Report a problem</button>
                        )}
                      </div>` + m)

s = swap(s, /\{step === 'status' && \(\s*<>/, (m) => m + `
                  {request?.status === 'rejected' && (
                    <button type="button" className="vw-btn-primary" onClick={applyAgain}>Apply again</button>
                  )}`)

const i = s.indexOf('const vwCss = `') + 15, j = s.indexOf('`', i)
s = s.slice(0, j) + `
  .vw-report { display: grid; gap: 8px; justify-items: start; margin-top: 8px; }
  .vw-report textarea { width: 100%; box-sizing: border-box; }
` + s.slice(j)

fs.writeFileSync(W, s)
fs.writeFileSync(L, l)
console.log('Done')
