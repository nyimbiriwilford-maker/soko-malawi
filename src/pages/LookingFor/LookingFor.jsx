import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { MapPin, Plus, Search, SlidersHorizontal } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { makeOffer } from '../../lib/makeOffer'
import SokoNav from '../../components/SokoNav'
import RequestComposerModal from '../../components/LookingFor/RequestComposerModal'
import LookingForRequestCard, { LOOKING_FOR_CARD_CSS } from '../../components/LookingFor/LookingForRequestCard'
import { areasOf } from '../../components/LookingFor/areas'
import { FilterFields, FilterSheet, RequestSheet } from '../../components/LookingFor/Sheets'
import { useRequests } from '../../components/LookingFor/useRequests'
import { CATEGORIES } from '../../constants/lookingFor'
import { getGPSLocation, sortRequestsByViewerLocation, withDistanceToBuyer } from '../../utils/lookingFor'
import '../../styles/lookingFor.css'

const SAVED_KEY = 'soko_saved_requests'
const NO_FILTERS = { district: 'All Districts', min: '', max: '', urgency: '', sort: 'recent' }

function readSaved() {
  try { return new Set(JSON.parse(localStorage.getItem(SAVED_KEY) || '[]')) } catch { return new Set() }
}

export default function LookingFor() {
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()

  const [user, setUser] = useState(null)
  const [place, setPlace] = useState(null)
  const [locating, setLocating] = useState(false)
  const [tab, setTab] = useState('all')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [filters, setFilters] = useState(NO_FILTERS)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [saved, setSaved] = useState(readSaved)
  const [openId, setOpenId] = useState(null)
  const [composer, setComposer] = useState(null) // { title } when open
  const [message, setMessage] = useState('')

  const { requests, offered, loading, error, load, trackView, fulfil, remove } = useRequests(user?.id)

  const locate = useCallback(async () => {
    setLocating(true)
    const gps = await getGPSLocation()
    if (gps) setPlace(gps)
    setLocating(false)
    return gps
  }, [])

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data: { user: authUser } }) => {
      if (!authUser) return
      const { data } = await supabase.from('profiles').select('full_name,avatar_url,city').eq('id', authUser.id).maybeSingle()
      setUser({ ...authUser, ...data })
      if (location.state?.openComposer) setComposer({ title: location.state.prefillTitle || '' })
      const gps = await locate()
      if (!gps && data?.city) setPlace({ district: data.city, city: data.city, label: data.city })
    })
  }, [locate]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 3000)
    return () => clearTimeout(timer)
  }, [message])

  // ?request=<id> opens a request (links from Home and shares)
  const linkedId = params.get('request')
  const activeId = openId || linkedId

  const all = useMemo(() => {
    const marked = requests.map((r) => ({ ...r, user_has_offered: offered.has(r.id) }))
    return withDistanceToBuyer(sortRequestsByViewerLocation(marked, place, filters.sort), place)
  }, [requests, offered, place, filters.sort])

  const active = all.find((r) => r.id === activeId)

  useEffect(() => {
    if (active) trackView(active)
  }, [active?.id, trackView]) // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => {
    const words = search.trim().toLowerCase()
    return all.filter((r) => {
      if (tab === 'mine' && r.user_id !== user?.id) return false
      if (tab === 'saved' && !saved.has(r.id)) return false
      if (category !== 'All' && r.category !== category) return false
      if (words && !`${r.title} ${r.description || ''}`.toLowerCase().includes(words)) return false
      if (filters.urgency && r.urgency !== filters.urgency) return false
      if (filters.min && (r.budget || 0) < Number(filters.min)) return false
      if (filters.max && (r.budget || 0) > Number(filters.max)) return false
      if (filters.district !== 'All Districts' &&
        !areasOf(r).some((a) => a.toLowerCase().includes(filters.district.toLowerCase()))) return false
      return true
    })
  }, [all, tab, saved, category, search, filters, user])

  const categories = ['All', ...CATEGORIES.filter((c) => c !== 'All' && requests.some((r) => r.category === c))]
  const filterCount = Object.keys(NO_FILTERS).filter((k) => filters[k] !== NO_FILTERS[k]).length
  const hasActiveFilters = Boolean(search.trim() || category !== 'All' || tab !== 'all' || filterCount > 0)
  const placeName = place?.district || place?.city || place?.label

  const post = () => (user ? setComposer({ title: '' }) : navigate('/login'))

  const closeRequest = useCallback(() => {
    setOpenId(null)
    if (linkedId) setParams({}, { replace: true })
  }, [linkedId, setParams])

  const toggleSave = (id) => {
    const next = new Set(saved)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSaved(next)
    try { localStorage.setItem(SAVED_KEY, JSON.stringify([...next])) } catch { /* storage full or blocked */ }
  }

  const offer = async (req) => {
    await trackView(req)
    makeOffer(req, { user, navigate })
  }

  const confirmFulfil = async (req) => {
    if (!window.confirm(`Mark “${req.title}” as fulfilled? It will leave the list.`)) return
    const ok = await fulfil(req.id)
    if (ok) closeRequest()
    setMessage(ok ? 'Marked as fulfilled' : 'Could not update the request')
  }

  const confirmDelete = async (req) => {
    if (!window.confirm(`Delete “${req.title}”? This cannot be undone.`)) return
    const ok = await remove(req.id)
    if (ok) closeRequest()
    setMessage(ok ? 'Request deleted' : 'Could not delete the request')
  }

  const actions = (req) => ({
    isOwn: !!user && req.user_id === user.id,
    saved: saved.has(req.id),
    onOffer: offer,
    onSave: toggleSave,
    onFulfil: confirmFulfil,
  })

  return (
    <div className="lf">
      <style>{LOOKING_FOR_CARD_CSS}</style>
      <SokoNav
        user={user}
        navigate={navigate}
        activePillar="lookingfor"
        ctaLabel="Post request"
        onCta={post}
        activeDistrict={filters.district}
        onDistrictChange={(district) => setFilters((f) => ({ ...f, district }))}
      />

      <main className="lf-wrap">
        <div className="lf-head">
          <h1>Looking For</h1>
          <button type="button" className="lf-btn lf-btn-primary" onClick={post}>
            <Plus size={17} />
            <span className="lf-head-post-full">Post a request</span>
            <span className="lf-head-post-short">Post</span>
          </button>
        </div>

        <aside className="lf-side" aria-label="Filters">
          <button type="button" className="lf-btn lf-side-near" onClick={locate} disabled={locating}>
            <MapPin size={15} /> {locating ? 'Locating…' : placeName ? `Near ${placeName}` : 'Set location'}
          </button>
          <div className="lf-cats">
            {categories.map((c) => (
              <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}>
                <span>{c === 'All' ? 'All categories' : c}</span>
                <small>{c === 'All' ? requests.length : requests.filter((r) => r.category === c).length}</small>
              </button>
            ))}
          </div>
          <FilterFields filters={filters} onChange={setFilters} />
          {filterCount > 0 && (
            <button type="button" className="lf-btn lf-side-clear" onClick={() => setFilters(NO_FILTERS)}>Clear filters</button>
          )}
        </aside>

        <section className="lf-feed">
        <div className="lf-search">
          <label>
            <Search size={17} />
            <input type="search" placeholder="Search requests" aria-label="Search requests" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <button type="button" className="lf-btn lf-filter-btn" onClick={() => setFiltersOpen(true)}>
            <SlidersHorizontal size={16} /> Filter{filterCount > 0 && ` (${filterCount})`}
          </button>
        </div>

        {user && (
          <div className="lf-tabs" role="tablist">
            {[['all', 'All'], ['mine', 'Mine'], ['saved', 'Saved']].map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>
            ))}
          </div>
        )}

        <div className="lf-chips lf-scroll">
          <button type="button" className="lf-near" onClick={locate} disabled={locating}>
            <MapPin size={14} /> {locating ? 'Locating…' : placeName ? `Near ${placeName}` : 'Set location'}
          </button>
          {categories.map((c) => (
            <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}>{c}</button>
          ))}
        </div>

        {loading ? (
          <div className="lf-list" aria-busy="true" aria-live="polite">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="lf-card lf-card--stacked lf-card--home lf-skel-card" aria-hidden="true">
                <div className="lf-card-top">
                  <div className="lf-skel lf-skel-media" />
                  <div className="lf-card-body">
                    <div className="lf-skel lf-skel-line" style={{ width: '85%', height: 16 }} />
                    <div className="lf-skel lf-skel-line" style={{ width: '60%', height: 16 }} />
                    <div className="lf-skel lf-skel-line" style={{ width: '45%', height: 20, marginTop: 8 }} />
                    <div className="lf-skel lf-skel-line" style={{ width: '65%', height: 13 }} />
                  </div>
                </div>
                <div className="lf-card-bottom">
                  <div className="lf-card-buyer">
                    <div className="lf-skel lf-skel-avatar" />
                    <div className="lf-skel lf-skel-line" style={{ width: 72, height: 14 }} />
                  </div>
                  <div className="lf-skel lf-skel-save" />
                  <div className="lf-skel lf-skel-btn" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="lf-empty">
            <span className="lf-empty-icon" aria-hidden="true"><Search size={22} /></span>
            <p className="lf-empty-title">Could not load requests</p>
            <small>Please check your connection and try again.</small>
            <button type="button" className="lf-btn" onClick={load}>Try again</button>
          </div>
        ) : list.length === 0 ? (
          <div className="lf-empty">
            <span className="lf-empty-icon" aria-hidden="true"><Search size={22} /></span>
            <p className="lf-empty-title">{hasActiveFilters ? 'No matching requests' : 'No requests yet'}</p>
            <small>{hasActiveFilters ? 'Try a different search, category or filter.' : 'Need something? Post a request and let sellers find you.'}</small>
            {hasActiveFilters ? (
              <button
                type="button"
                className="lf-btn"
                onClick={() => { setSearch(''); setCategory('All'); setTab('all'); setFilters(NO_FILTERS) }}
              >
                Clear filters
              </button>
            ) : (
              <button type="button" className="lf-btn lf-btn-primary" onClick={post}><Plus size={16} /> Post a request</button>
            )}
          </div>
        ) : (
          <div className="lf-list">
            {list.map((req) => (
              <LookingForRequestCard
                key={req.id}
                req={req}
                user={user}
                homeVariant
                saved={saved.has(req.id)}
                onSave={toggleSave}
                onViewDetails={(r) => setOpenId(r.id)}
                onOffer={offer}
              />
            ))}
          </div>
        )}
        </section>
      </main>

      {active && <RequestSheet key={active.id} req={active} onClose={closeRequest} onDelete={confirmDelete} {...actions(active)} />}
      {filtersOpen && <FilterSheet filters={filters} onChange={setFilters} onClear={() => setFilters(NO_FILTERS)} onClose={() => setFiltersOpen(false)} />}

      <RequestComposerModal
        open={!!composer}
        onClose={() => setComposer(null)}
        onPosted={load}
        prefillTitle={composer?.title || ''}
        prefillCategory=""
        user={user}
        fallbackCity={placeName || ''}
        onLocationDetected={() => {}}
      />

      {message && <div className="lf-snack" role="status">{message}</div>}
    </div>
  )
}
