const fs = require('fs'), f = 'src/components/VerificationWizard.jsx'
let s = fs.readFileSync(f, 'utf8')
if (s.includes('vw-track')) { console.log('Already done'); process.exit() }
const swap = (a, b) => {
  if (!a.test(s)) { console.log('No change: could not find', a.source); process.exit(1) }
  s = s.replace(a, b)
}
const waiting = 'paymentCheck.awaiting && !needsMoreInfo'
const docsDone = '(!requireDocs || missingDocs.length === 0)'

// Nothing left to do: hide the button. Documents missing: go straight to them
swap(/&& !\(paymentConfirmed && !needsMoreInfo &&/, (m) => '&& !(' + waiting + ' && ' + docsDone + ') ' + m)
swap(/onClick=\{continueAdditionalInfo\}/, "onClick={" + waiting + " ? () => setStep('documents') : continueAdditionalInfo}")
swap(/\{needsMoreInfo \? 'Upload documents' : \(paymentConfirmed \?[^}]*\}/,
  "{needsMoreInfo || paymentCheck.awaiting ? 'Upload documents' : 'Continue application'}")

// While payment is being checked, the documents step ends here
swap(/(\{step === 'documents' && \(\s*<button[\s\S]*?)onClick=\{nextStep\}/,
  (m, a) => a + "onClick={" + waiting + " ? () => setStep('status') : nextStep}")
swap(/: 'Continue →'\}/, ": " + waiting + " ? 'Done' : 'Continue →'}")

swap(/\n[ \t]*<div className="vw-report">/, (m) => `
                      {!['rejected', 'approved'].includes(request.status) && (
                        <ol className="vw-track" aria-label="Progress">
                          {[
                            ['Documents', ${docsDone}, ${docsDone} ? 'Received' : 'Missing'],
                            ['Payment', paymentConfirmed, paymentConfirmed ? 'Confirmed' : paymentCheck.awaiting ? 'Being checked' : 'Not paid'],
                            ['Review', false, request.status === 'under_review' ? 'In progress' : 'Not started'],
                          ].map(([name, done, note]) => (
                            <li key={name} className={done ? 'is-done' : ''}>
                              <i aria-hidden="true">{done ? '✓' : ''}</i><strong>{name}</strong><span>{note}</span>
                            </li>
                          ))}
                        </ol>
                      )}` + m)

swap(/<h4 className="vw-h"[^>]*>Activity<\/h4>/, '<details className="vw-activity">\n                      <summary>Activity</summary>')
swap(/(<summary>Activity<\/summary>[\s\S]*?<\/ol>)/, '$1\n                      </details>')

const i = s.indexOf('const vwCss = `') + 15, j = s.indexOf('`', i)
s = s.slice(0, j) + `
  /* progress */
  .vw-track { list-style: none; margin: 12px 0; padding: 4px 14px; border: 1px solid #e6ebe8; border-radius: 16px; }
  .vw-track li { display: flex; align-items: center; gap: 10px; padding: 12px 0; font-size: 0.88rem; }
  .vw-track li + li { border-top: 1px solid #edf0ee; }
  .vw-track i { width: 22px; height: 22px; border-radius: 50%; border: 2px solid #cfdcd4; display: grid; place-items: center; font-style: normal; font-size: 0.75rem; }
  .vw-track li.is-done i { background: #0F9D58; border-color: #0F9D58; color: #fff; }
  .vw-track strong { flex: 1; }
  .vw-track span { color: #637068; font-size: 0.78rem; }
  .vw-activity { margin-top: 14px; border-top: 1px solid #edf0ee; }
  .vw-activity summary { padding: 14px 0; font-weight: 700; cursor: pointer; }
  .vw-timeline li:not(:last-child)::after { left: 5px; top: 28px; }
  .vw-footer-right > button { flex: 1 1 100%; }
` + s.slice(j)
fs.writeFileSync(f, s)
console.log('Done')
