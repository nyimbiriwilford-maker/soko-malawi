// src/components/VouchSection.jsx
import { useState } from 'react'
import { useVouchData } from '../hooks/useVouchData'
import TrustBadge from './TrustBadge'
import VouchChainBanner from './VouchChainBanner'
import { submitVouch, withdrawVouch } from '../utils/vouchUtils'

function Avatar({ profile, size = 32 }) {
  const [err, setErr] = useState(false)
  const name = profile?.full_name || 'U'
  const initial = name[0].toUpperCase()
  const colors = ['#1a7a4a', '#0f766e', '#15803d', '#1d4ed8', '#7c3aed', '#b45309']
  const bg = colors[initial.charCodeAt(0) % colors.length]

  return (
    <div style={{
      width: size, height: size, borderRadius: '50%',
      background: bg, flexShrink: 0, overflow: 'hidden',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      border: '2px solid #fff', boxShadow: '0 1px 3px rgba(0,0,0,0.12)',
    }}>
      {profile?.avatar_url && !err
        ? (
          <img
            src={profile.avatar_url}
            alt=""
            onError={() => setErr(true)}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        )
        : <span style={{ fontSize: size * 0.38, fontWeight: 800, color: '#fff' }}>{initial}</span>}
    </div>
  )
}

/**
 * @param {object} props
 * @param {string} props.targetUserId
 * @param {string} [props.viewerUserId]
 * @param {boolean} [props.embedded] - hide outer chrome when nested in Trust panel
 */
export default function VouchSection({ targetUserId, viewerUserId, embedded = false }) {
  const {
    trustScore, dealCount, vouchesIn,
    vouchChain, vouchBudget,
    alreadyVouched, canVouch,
    loading, reload,
  } = useVouchData(targetUserId, viewerUserId)

  const [working, setWorking] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [expanded, setExpanded] = useState(false)
  const isOwnProfile = targetUserId === viewerUserId

  async function handleVouch() {
    setWorking(true)
    setFeedback('')
    const fn = alreadyVouched
      ? () => withdrawVouch(viewerUserId, targetUserId)
      : () => submitVouch(viewerUserId, targetUserId)
    const { error } = await fn()
    if (error) {
      setFeedback(error.message)
    } else {
      setFeedback(alreadyVouched ? 'Vouch withdrawn.' : 'Vouch sent — thank you for building trust.')
      reload()
      if (!alreadyVouched) {
        try {
          const { supabase } = await import('../lib/supabase')
          const { data: myProf } = await supabase
            .from('profiles').select('full_name, avatar_url').eq('id', viewerUserId).single()
          await supabase.from('notifications').insert({
            user_id: targetUserId, type: 'new_vouch',
            title: 'Someone vouched for you!',
            body: `${myProf?.full_name || 'Someone'} vouched for you — your reputation is growing.`,
            message: `${myProf?.full_name || 'Someone'} vouched for you`,
            data: {
              voucher_id: viewerUserId,
              voucher_name: myProf?.full_name || null,
              voucher_avatar: myProf?.avatar_url || null,
            },
            read: false,
          })
        } catch (_) { /* non-blocking */ }
      }
    }
    setWorking(false)
  }

  if (loading) {
    return (
      <div style={{ padding: embedded ? '8px 0' : '12px 14px', color: '#9ca3af', fontSize: 12, fontWeight: 500 }}>
        Loading community trust…
      </div>
    )
  }

  const count = vouchesIn.length
  const visibleVouches = expanded ? vouchesIn : vouchesIn.slice(0, 3)
  const leadNames = vouchesIn
    .slice(0, 2)
    .map((v) => v.profiles?.full_name?.split(' ')[0])
    .filter(Boolean)
  const socialLine = count === 0
    ? null
    : count === 1 && leadNames[0]
      ? `${leadNames[0]} trusts this member`
      : count === 2 && leadNames.length === 2
        ? `${leadNames[0]} and ${leadNames[1]} trust this member`
        : leadNames[0]
          ? `${leadNames[0]} and ${count - 1} others trust this member`
          : `${count} people trust this member`

  const shell = {
    margin: embedded ? 0 : '0 14px 16px',
    display: 'flex',
    flexDirection: 'column',
    gap: embedded ? 12 : 10,
  }

  return (
    <div style={shell}>
      {/* Compact tier badge — skip when parent panel already shows score */}
      {!embedded && (
        <TrustBadge trustScore={trustScore} dealCount={dealCount} />
      )}

      {!isOwnProfile && !alreadyVouched && vouchChain?.degree === 2 && (
        <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: '#0B6B3E' }}>Someone you vouched for also vouches for this seller.</p>
      )}
      {count === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: '#54625A' }}>No vouches yet.</p>
      ) : (
        <div style={{ border: '1px solid #E2E8E4', borderRadius: 14, padding: '12px 14px', display: 'grid', gap: 12 }}>
          <strong style={{ fontSize: 15 }}>{count === 1 ? '1 person vouches' : count + ' people vouch'} for this seller</strong>
          {visibleVouches.map((v) => (
            <div key={v.id} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Avatar profile={v.profiles} size={36} />
              <div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{v.profiles?.full_name || 'Community member'}</div>
                <div style={{ fontSize: 12, color: '#54625A' }}>
                  Vouched {new Date(v.created_at).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
                </div>
              </div>
            </div>
          ))}
          {count > 3 && (
            <button type="button" onClick={() => setExpanded((x) => !x)}
              style={{ minHeight: 44, border: 0, background: 'none', color: '#0B6B3E', fontWeight: 700, cursor: 'pointer' }}>
              {expanded ? 'Show fewer' : 'See all ' + count}
            </button>
          )}
        </div>
      )}
      <p style={{ margin: 0, fontSize: 12, color: '#54625A' }}>A vouch is a member's personal word, not a guarantee by SokoMW.</p>
      {/* Vouch CTA */}
      {!isOwnProfile && viewerUserId && (
        <div>
          {canVouch || alreadyVouched ? (
            <button
              type="button"
              onClick={handleVouch}
              disabled={working}
              style={{
                width: '100%',
                background: alreadyVouched ? '#fff' : '#0B6B3E',
                color: alreadyVouched ? '#DC2626' : '#fff',
                border: alreadyVouched ? '1.5px solid #FECACA' : 'none',
                borderRadius: 12,
                padding: '13px 14px',
                fontSize: 14,
                fontWeight: 700,
                cursor: working ? 'wait' : 'pointer',
                letterSpacing: '-0.01em',
                boxShadow: alreadyVouched ? 'none' : '0 1px 2px rgba(15,157,88,0.25)',
              }}
            >
              {working
                ? 'Working…'
                : alreadyVouched
                  ? 'Remove my vouch'
                  : 'Vouch for this seller'}
            </button>
          ) : (
            <div style={{
              background: '#F8FAFC',
              border: '1px solid #E5E7EB',
              borderRadius: 12,
              padding: '12px 14px',
              fontSize: 12.5,
              color: '#4B5563',
              textAlign: 'left',
              lineHeight: 1.5,
              fontWeight: 500,
            }}>
              <strong style={{ color: '#111827', fontWeight: 700 }}>Want to vouch?</strong>
              {' '}
              Complete a confirmed deal with this member first. That keeps vouches meaningful and protects buyers.
            </div>
          )}
          {feedback && (
            <div style={{
              marginTop: 8,
              fontSize: 12.5,
              fontWeight: 600,
              textAlign: 'center',
              color: feedback.toLowerCase().includes('withdraw') || feedback.toLowerCase().includes('error') || feedback.toLowerCase().includes('fail')
                ? (feedback.toLowerCase().includes('withdraw') && !feedback.toLowerCase().includes('error') ? '#6B7280' : '#DC2626')
                : '#0F9D58',
            }}>
              {feedback}
            </div>
          )}
          {canVouch && !alreadyVouched && vouchBudget != null && (
            <div style={{
              marginTop: 8,
              fontSize: 11,
              color: '#9CA3AF',
              textAlign: 'center',
              fontWeight: 500,
            }}>
              Your vouch strengthens their reputation with future buyers.
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const metricPill = {
  display: 'inline-flex',
  alignItems: 'center',
  fontSize: 11.5,
  fontWeight: 600,
  color: '#374151',
  background: '#ECFDF5',
  border: '1px solid #D1FAE5',
  borderRadius: 999,
  padding: '4px 10px',
}
