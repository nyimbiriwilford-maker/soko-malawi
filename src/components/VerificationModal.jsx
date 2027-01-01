/**
 * Entry point for verification (Profile and ShopPage).
 * Sellers with shops first choose what to verify: their profile or one of their shops.
 */
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import VerificationWizard from './VerificationWizard'

const STATUS = {
  draft: 'Not finished', payment_pending: 'Payment pending', payment_confirmed: 'Under review',
  submitted: 'Under review', under_review: 'Under review', pending: 'Under review',
  additional_info_required: 'Needs your action', rejected: 'Rejected', expired: 'Expired',
}

export default function VerificationModal(props) {
  const { user, onClose } = props
  const [data, setData] = useState(null)
  const [target, setTarget] = useState(props.initialTarget) // undefined = choosing, null = profile

  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    ;(async () => {
      const [shops, profile, requests] = await Promise.all([
        supabase.from('shops').select('id, name, logo_url, is_verified').eq('owner_id', user.id).order('created_at'),
        supabase.from('profiles').select('full_name, avatar_url, is_verified').eq('id', user.id).maybeSingle(),
        supabase.from('verification_requests').select('shop_id, status, created_at').eq('seller_id', user.id).order('created_at', { ascending: false }),
      ])
      if (cancelled) return
      if (!shops.data?.length && !props.initialTarget) setTarget(null)
      setData({ shops: shops.data || [], profile: profile.data || {}, requests: requests.data || [] })
    })()
    return () => { cancelled = true }
  }, [user?.id, props.initialTarget])

  if (target !== undefined) return <VerificationWizard {...props} target={target} />
  if (!data) return null

  const statusOf = (shopId) => STATUS[data.requests.find((r) => (r.shop_id || null) === shopId)?.status]
  const rows = [
    {
      key: 'profile', value: null, name: data.profile.full_name || 'My profile', image: data.profile.avatar_url,
      kind: 'Your profile', done: !!data.profile.is_verified, status: statusOf(null),
    },
    ...data.shops.map((s) => ({
      key: s.id, value: s, name: s.name, image: s.logo_url,
      kind: 'Shop', done: !!s.is_verified, status: statusOf(s.id),
    })),
  ]

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(10,20,14,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div role="dialog" aria-modal="true" aria-label="Choose what to verify" onClick={(e) => e.stopPropagation()}
        style={{ background: '#fff', borderRadius: 18, width: 'min(440px, 100%)', maxHeight: '90dvh', overflowY: 'auto', padding: 18, fontFamily: "'DM Sans', system-ui, sans-serif" }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 18, color: '#0f1410' }}>What do you want to verify?</h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{ border: 0, background: 'none', fontSize: 22, cursor: 'pointer', color: '#637068' }}>×</button>
        </div>
        <p style={{ margin: '4px 0 14px', fontSize: 13, color: '#637068' }}>Your profile and each shop are verified separately.</p>
        {rows.map((r) => (
          <button key={r.key} type="button" disabled={r.done} onClick={() => setTarget(r.value)}
            style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', textAlign: 'left', padding: 12, marginBottom: 8, borderRadius: 12, border: '1px solid #e1e8e3', background: r.done ? '#f4f7f5' : '#fff', cursor: r.done ? 'default' : 'pointer' }}>
            {r.image
              ? <img src={r.image} alt="" style={{ width: 42, height: 42, borderRadius: 10, objectFit: 'cover' }} />
              : <span style={{ width: 42, height: 42, borderRadius: 10, background: '#e6f4ec', color: '#1a7a4a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>{r.name[0]?.toUpperCase()}</span>}
            <span style={{ flex: 1, minWidth: 0 }}>
              <strong style={{ display: 'block', fontSize: 14, color: '#0f1410' }}>{r.name}</strong>
              <span style={{ fontSize: 12, color: '#637068' }}>{r.kind}{!r.done && r.status ? ` · ${r.status}` : ''}</span>
            </span>
            <span style={{ fontSize: 12, fontWeight: 800, color: '#1a7a4a' }}>{r.done ? '✓ Verified' : 'Verify →'}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
