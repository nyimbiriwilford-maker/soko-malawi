/** Shop verification progress for owners: used on the Profile (trust) and the shop page. */
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const STEPS = ['Apply', 'Payment', 'Review', 'Verified']

// step = current step index; tone = colour of that step and the pill
const STATES = {
  draft: { step: 0, tone: 'wait', label: 'Not finished', text: 'Your application is saved. Finish it to send it for review.', cta: 'Continue' },
  payment_pending: { step: 1, tone: 'wait', label: 'Payment pending', text: 'We are waiting for your payment to be confirmed. No need to pay twice.', cta: 'View' },
  payment_confirmed: { step: 2, tone: 'info', label: 'Under review', text: 'Payment received. Our team is checking your application.', cta: 'View' },
  submitted: { step: 2, tone: 'info', label: 'Under review', text: 'Application sent. Our team is checking it.', cta: 'View' },
  under_review: { step: 2, tone: 'info', label: 'Under review', text: 'Our team is checking your application.', cta: 'View' },
  pending: { step: 2, tone: 'info', label: 'Under review', text: 'Our team is checking your application.', cta: 'View' },
  additional_info_required: { step: 2, tone: 'warn', label: 'Action needed', text: 'We need more information to finish the review.', cta: 'Update application' },
  approved: { step: 4, tone: 'ok', label: 'Verified', text: 'The verified badge is showing on this shop.' },
  rejected: { step: 2, tone: 'bad', label: 'Not approved', text: 'Your application was not approved.', cta: 'Apply again' },
  expired: { step: 2, tone: 'bad', label: 'Expired', text: 'This application expired before it was completed.', cta: 'Apply again' },
}

const NOT_VERIFIED = { step: -1, tone: 'idle', label: 'Not verified', text: 'Verify this shop to add the badge and build buyer trust.', cta: 'Verify shop' }

const TONES = {
  idle: ['#637068', '#eef2ef'], wait: ['#b45309', '#fef3c7'], info: ['#1d4ed8', '#dbeafe'],
  warn: ['#c2410c', '#ffedd5'], ok: ['#1a7a4a', '#dcf3e6'], bad: ['#b91c1c', '#fee2e2'],
}

const date = (d) => (d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '')

/** The owner's shops and the newest verification request of each. */
export function useShopVerification(userId, refreshKey) {
  const [data, setData] = useState({ loading: true, shops: [], byShop: {} })

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    const load = async () => {
      const [shops, requests] = await Promise.all([
        supabase.from('shops').select('id, name, logo_url, is_verified').eq('owner_id', userId).order('created_at'),
        supabase.from('verification_requests').select('*').eq('seller_id', userId)
          .not('shop_id', 'is', null).neq('status', 'cancelled').order('created_at', { ascending: false }),
      ])
      if (cancelled) return
      const byShop = {}
      for (const r of requests.data || []) byShop[r.shop_id] ||= r
      setData({ loading: false, shops: shops.data || [], byShop })
    }
    void load()
    const onFocus = () => { void load() }
    window.addEventListener('focus', onFocus)
    return () => {
      cancelled = true
      window.removeEventListener('focus', onFocus)
    }
  }, [userId, refreshKey])

  return data
}

export function ShopVerificationCard({ shop, request, onOpen }) {
  // The badge on the shop is the truth: an approved request without it was removed later
  let state = shop.is_verified ? STATES.approved : STATES[request?.status] || NOT_VERIFIED
  if (!shop.is_verified && state === STATES.approved) state = NOT_VERIFIED
  const [color, soft] = TONES[state.tone]
  const note = request?.status === 'additional_info_required' ? request.additional_info_message
    : request?.status === 'rejected' ? request.rejection_reason : null
  const updated = request && date(request.updated_at || request.created_at)

  return (
    <div style={{ background: '#fff', border: '1px solid #e1e8e3', borderRadius: 16, padding: 16, fontFamily: "'DM Sans', system-ui, sans-serif", textAlign: 'left' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {shop.logo_url
          ? <img src={shop.logo_url} alt="" style={{ width: 40, height: 40, borderRadius: 10, objectFit: 'cover' }} />
          : <span style={{ width: 40, height: 40, borderRadius: 10, background: '#e6f4ec', color: '#1a7a4a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>{shop.name?.[0]?.toUpperCase()}</span>}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: '#0f1410', overflowWrap: 'anywhere' }}>{shop.name}</div>
          <div style={{ fontSize: 12, color: '#637068' }}>Shop verification{updated ? ` · Updated ${updated}` : ''}</div>
        </div>
        <span style={{ fontSize: 11, fontWeight: 800, color, background: soft, borderRadius: 999, padding: '4px 10px', whiteSpace: 'nowrap' }}>{state.label}</span>
      </div>

      {state.step >= 0 && (
        <ol aria-label="Verification progress" style={{ display: 'flex', listStyle: 'none', margin: '14px 0 0', padding: 0, gap: 6 }}>
          {STEPS.map((label, i) => {
            const done = i < state.step
            const current = i === state.step
            return (
              <li key={label} aria-current={current ? 'step' : undefined} style={{ flex: 1 }}>
                <div style={{ height: 5, borderRadius: 99, background: done ? '#1a7a4a' : current ? color : '#e6ebe8' }} />
                <div style={{ marginTop: 5, fontSize: 11, fontWeight: current ? 800 : 500, color: current ? color : done ? '#1a7a4a' : '#9aa59e' }}>
                  {done ? '✓ ' : ''}{label}
                </div>
              </li>
            )
          })}
        </ol>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 12 }}>
        <div style={{ flex: '1 1 220px', fontSize: 13, color: '#4b5563', lineHeight: 1.45 }}>
          {state.text}
          {note && <div style={{ marginTop: 6, background: soft, color, borderRadius: 10, padding: '8px 10px', fontWeight: 600 }}>{note}</div>}
        </div>
        {state.cta && onOpen && (
          <button type="button" onClick={() => onOpen(shop)}
            style={{ border: 0, borderRadius: 10, padding: '10px 16px', fontSize: 13, fontWeight: 800, fontFamily: 'inherit', cursor: 'pointer', color: '#fff', background: state.tone === 'warn' ? '#c2410c' : '#1a7a4a' }}>
            {state.cta}
          </button>
        )}
      </div>
    </div>
  )
}

export default function ShopVerificationList({ userId, onOpen, refreshKey }) {
  const { loading, shops, byShop } = useShopVerification(userId, refreshKey)
  if (loading || !shops.length) return null
  return (
    <section aria-label="Shop verification" style={{ display: 'grid', gap: 10, marginBottom: 14 }}>
      <h3 className="mp-tc-section-title" style={{ margin: 0 }}>Shop verification</h3>
      {shops.map((s) => <ShopVerificationCard key={s.id} shop={s} request={byShop[s.id]} onOpen={onOpen} />)}
    </section>
  )
}
