import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { fetchAdminProfilePrivate, PUBLIC_PROFILE_SELECT } from '../../lib/profilePrivacy'

export default function SupportUserInfo({ userId }) {
  const [info, setInfo] = useState(null)

  useEffect(() => {
    let live = true
    Promise.all([
      supabase.from('profiles').select(PUBLIC_PROFILE_SELECT).eq('id', userId).single(),
      fetchAdminProfilePrivate([userId]).catch(() => ({})),
      supabase.from('listings').select('*').eq('seller_id', userId).order('created_at', { ascending: false }).limit(5),
    ]).then(([p, priv, l]) => {
      if (live) setInfo({ p: { ...p.data, ...priv[userId] }, listings: l.data, failed: p.error || l.error })
    })
    return () => { live = false }
  }, [userId])

  if (!info) return <p className="su">Loading details…</p>
  const { p, listings, failed } = info
  const rows = [['Name', p.full_name], ['Account', p.account_type], ['Email', p.email], ['Phone', p.phone || p.whatsapp_number], ['City', p.city], ['District', p.district],
    ['Joined', p.created_at && new Date(p.created_at).toLocaleDateString()]]
  return (
    <div className="su">
      {failed && <p>Some details could not load.</p>}
      {rows.filter(r => r[1]).map(([k, v]) => <div key={k}><b>{k}:</b> {v}</div>)}
      <div><b>Recent listings:</b> {listings?.length ? '' : 'None'}</div>
      {listings?.map(l => <div key={l.id}>• {l.title} ({l.status})</div>)}
    </div>
  )
}
