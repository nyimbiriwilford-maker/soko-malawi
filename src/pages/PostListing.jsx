import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { uploadToR2 } from '../lib/r2'
import { ArrowLeft, ArrowRight, Save, X } from 'lucide-react'
import { MALAWI_DISTRICTS } from '../constants/malawiDistricts'
import SokoNav from '../components/SokoNav'
import { FEATURED_PRICE_MWK, FEATURED_DURATION_DAYS } from '../constants/featuredPricing'
import { getListingType, buildAttributes, fieldErrors } from '../config/listingFields'
import { CategoryStep, PhotosStep, DetailsStep, PriceStep, ContactStep, ReviewStep } from '../components/post/steps'
import ListingPreview from '../components/post/ListingPreview'
import '../components/post/post.css'

const STEPS = ['What are you listing?', 'Add photos', 'Details', 'Price', 'Location and contact', 'Review']
const LIMITS = { images: 10, videos: 2, videoMb: 60 }
const FREE_FEATURE_LIMIT = 5
const FEATURING_ON = false // set to true to offer featuring while posting

const EMPTY_FORM = {
  category: '', subcategory: '', title: '', condition: '', description: '', attrs: {},
  priceType: 'fixed', price: '', priceTiers: [], availability: 'in_stock',
  hourly: '', daily: '', weekly: '', deposit: false,
  flashOn: false, flashPrice: '', flashHours: '', flashExpiresAt: null,
  fullName: '', contactMethods: ['chat'], callNumber: '', whatsappNumber: '', email: '',
  buyersLookingFor: true, dates: [],
}
const EMPTY_LOCATION = { city: '', district: '', area: '', lat: null, lng: null, detecting: false }

const str = (v) => (v == null ? '' : String(v))
const media = (urls) => (urls || []).map((url) => ({ url, file: null }))

function formFromRow(d) {
  const a = d.attributes || {}
  const flashLive = d.flash_sale_price != null && (!d.flash_sale_expires_at || new Date(d.flash_sale_expires_at) > new Date())
  return {
    ...EMPTY_FORM,
    category: d.category || '', subcategory: d.subcategory || '', title: d.title || '',
    condition: d.condition || '', description: d.description || '',
    attrs: { ...a },
    keyFeatures: d.key_features || '',
    priceType: d.price_type || 'fixed', price: str(d.price),
    priceTiers: (d.price_tiers || []).map((t) => ({ minQty: str(t.min_qty), price: str(t.price) })),
    availability: d.availability_status || 'in_stock',
    hourly: str(d.booking_hourly), daily: str(d.booking_daily), weekly: str(d.booking_weekly),
    deposit: !!d.booking_deposit_required,
    flashOn: flashLive, flashPrice: flashLive ? str(d.flash_sale_price) : '', flashExpiresAt: d.flash_sale_expires_at,
    fullName: d.seller_name || '',
    contactMethods: d.contact_methods?.length ? d.contact_methods : ['chat'],
    callNumber: d.call_number || d.phone || '', whatsappNumber: d.whatsapp_number || d.seller_whatsapp || '',
    email: d.seller_email || '',
    buyersLookingFor: d.buyers_looking_for ?? true,
    dates: d.availability_dates || [],
  }
}

export default function PostListing() {
  const navigate = useNavigate()
  const route = useLocation()
  const [searchParams] = useSearchParams()
  const { id: editId } = useParams()

  const [user, setUser] = useState(null)
  const [profileName, setProfileName] = useState('')
  const [shops, setShops] = useState([])
  const [shopId, setShopId] = useState(null)
  const [lockedShop, setLockedShop] = useState(null)

  const [form, setForm] = useState(EMPTY_FORM)
  const [location, setLocation] = useState(EMPTY_LOCATION)
  const [images, setImages] = useState([])
  const [videos, setVideos] = useState([])
  const [step, setStep] = useState(0)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState('')
  const [toast, setToast] = useState(null)
  const [typing, setTyping] = useState(false) // a text field is in use: get the dock out of the way

  const onFocus = (e) => {
    const el = e.target
    if (!el.matches('textarea, input:not([type=file]):not([type=checkbox]):not([type=radio])')) return
    setTyping(true)
    setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300) // after the keyboard opens
  }
  // Delay so the dock does not flash when moving between two fields
  const onBlur = () => setTimeout(() => setTyping(!!document.activeElement?.matches('.pl-page input:not([type=file]):not([type=checkbox]), .pl-page textarea')), 150)
  const reveal = (find) => setTimeout(() => find()?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120)
  const [loading, setLoading] = useState(!!editId)
  const [rowStatus, setRowStatus] = useState(null)
  const [pendingDraft, setPendingDraft] = useState(null)
  const [feature, setFeature] = useState(route.state?.preselectFeature === true || ['1', 'true'].includes(searchParams.get('feature')))
  const [usedFree, setUsedFree] = useState(FREE_FEATURE_LIMIT)
  const [freeEnabled, setFreeEnabled] = useState(true)

  const rowId = useRef(editId || null)
  const toastTimer = useRef(null)

  const isLive = !!rowStatus && rowStatus !== 'draft'
  const freeLeft = freeEnabled ? Math.max(0, FREE_FEATURE_LIMIT - usedFree) : 0
  const type = getListingType(form.category, form.subcategory)

  const say = (message, ok = false) => {
    clearTimeout(toastTimer.current)
    setToast({ message, ok })
    toastTimer.current = setTimeout(() => setToast(null), 4500)
  }

  const set = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }
  const setAttr = (key, value) => {
    setForm((f) => ({ ...f, attrs: { ...f.attrs, [key]: value } }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  /* ── loading ── */
  const loadRow = useCallback((d) => {
    rowId.current = d.id
    setRowStatus(d.status)
    const next = formFromRow(d)
    // "Key features" from the old form becomes editable custom details
    if (next.keyFeatures && !next.attrs.custom?.length) {
      next.attrs.custom = next.keyFeatures.split('\n').filter((l) => l.trim()).slice(0, 8)
        .map((l) => ({ label: 'Feature', value: l.replace(/^[-•]\s*/, '').slice(0, 100) }))
    }
    setForm(next)
    setImages(media(d.images))
    setVideos(media(d.videos))
    setLocation({ city: d.city || '', district: d.district || '', area: d.area || '', lat: d.latitude, lng: d.longitude, detecting: false })
    setShopId(d.shop_id || 'personal')
    setLockedShop(d.status !== 'draft' ? d.shop_id || null : null)
    if (d.promotion_type === 'featured') setFeature(true)
    setStep(d.category && d.subcategory ? 2 : 0)
  }, [])

  const detectLocation = useCallback((quiet = false) => {
    if (!navigator.geolocation) return
    setLocation((l) => ({ ...l, detecting: true }))
    const locate = (precise) => navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        const { latitude: lat, longitude: lng } = coords
        setLocation((l) => ({ ...l, lat, lng, accuracy: Math.round(coords.accuracy) }))
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&addressdetails=1&zoom=18&accept-language=en`)
          const a = (await res.json()).address || {}
          // In Malawi the district arrives in "state"; try it first
          const names = [a.state, a.county, a.state_district, a.city, a.town].filter(Boolean)
            .map((v) => v.replace(/ (District|City)$/i, '').trim().toLowerCase())
          const district = names.map((n) => MALAWI_DISTRICTS.find((d) => d.toLowerCase() === n)).find(Boolean)
          const area = (a.neighbourhood || a.suburb || a.quarter || a.residential || a.village || a.hamlet || a.town || '')
            .replace(/^Area\s*(\d+)/i, 'Area $1')
          // Replace both together so an old area is never paired with a new district
          if (district) setLocation((l) => ({ ...l, district: `${district} District`, area, city: '' }))
        } catch { /* seller chooses district and area */ }
        setLocation((l) => ({ ...l, detecting: false }))
      },
      (err) => {
        // No GPS fix in time: try once more using Wi-Fi and mobile network
        if (precise && err.code !== 1) return locate(false)
        setLocation((l) => ({ ...l, detecting: false }))
        if (quiet !== true) say(err.code === 1 ? 'Location is blocked. Allow it in your browser settings.' : 'Could not get your location. Turn on GPS or choose your district.')
      },
      { timeout: precise ? 10000 : 20000, enableHighAccuracy: precise, maximumAge: precise ? 0 : 60000 },
    )
    locate(true)
  }, [])

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUser(data.user))
    supabase.from('app_settings').select('value').eq('key', 'free_featured_enabled').maybeSingle()
      .then(({ data }) => setFreeEnabled(data ? data.value === true : true))
    if (!editId) detectLocation(true)
    return () => clearTimeout(toastTimer.current)
  }, [editId, detectLocation])

  useEffect(() => {
    if (!user) return
    supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle()
      .then(({ data }) => setProfileName(data?.full_name || ''))
    supabase.from('shops').select('id, name, phone, whatsapp').eq('owner_id', user.id)
      .then(({ data }) => {
        const list = data || []
        setShops(list)
        if (editId) return
        const fromNav = list.find((s) => s.id === route.state?.shopId)
        setShopId((current) => current || fromNav?.id || (list.length ? null : 'personal'))
      })
    supabase.from('listing_promotions').select('id', { count: 'exact', head: true })
      .eq('seller_id', user.id).eq('promotion_type', 'featured').eq('price_mwk', 0)
      .then(({ count }) => setUsedFree(count || 0))

    if (editId) {
      supabase.from('listings').select('*').eq('id', editId).single().then(({ data }) => {
        setLoading(false)
        if (!data) return say('Listing not found.')
        if (data.seller_id !== user.id) return navigate(`/listing/${editId}`, { replace: true })
        loadRow(data)
      })
    } else {
      supabase.from('listings').select('*').eq('seller_id', user.id).eq('status', 'draft')
        .order('created_at', { ascending: false }).limit(1).maybeSingle()
        .then(({ data }) => { if (data && !rowId.current) setPendingDraft(data) })
    }
  }, [user, editId, navigate, loadRow, route.state?.shopId])

  /* Fill name for a new listing once the shop or profile is known */
  useEffect(() => {
    if (!shopId || editId) return
    const shop = shops.find((s) => s.id === shopId)
    setForm((f) => ({
      ...f,
      fullName: shop?.name || profileName || f.fullName,
      callNumber: shop?.phone || f.callNumber,
      whatsappNumber: shop?.whatsapp || f.whatsappNumber,
    }))
  }, [shopId, shops, profileName, editId])

  const ownerName = shops.find((s) => s.id === shopId)?.name || profileName

  const chooseShop = (id) => {
    setShopId(id)
    setErrors({})
    const shop = shops.find((s) => s.id === id)
    setForm((f) => ({
      ...f,
      fullName: shop?.name || profileName,
      callNumber: shop?.phone || f.callNumber,
      whatsappNumber: shop?.whatsapp || f.whatsappNumber,
    }))
  }

  /* ── category ── */
  const chooseCategory = (category) => {
    if (category === form.category) return
    setForm((f) => ({ ...f, category, subcategory: '', condition: '', attrs: { custom: f.attrs.custom } }))
    setErrors({})
  }
  const chooseSubcategory = (subcategory) => {
    setForm((f) => ({ ...f, subcategory }))
    setErrors({})
    if (shopId && !subcategory.startsWith('Other')) goTo(1)
  }

  /* ── media ── */
  const addFiles = (fileList) => {
    const files = Array.from(fileList || [])
    const wrap = (file) => ({ file, url: URL.createObjectURL(file) })
    const pics = files.filter((f) => f.type.startsWith('image/'))
    const vids = files.filter((f) => f.type.startsWith('video/'))
    const okVids = vids.filter((f) => f.size <= LIMITS.videoMb * 1024 * 1024)
    if (okVids.length < vids.length) say(`Videos over ${LIMITS.videoMb}MB were skipped.`)
    if (images.length + pics.length > LIMITS.images) say(`Only ${LIMITS.images} photos are allowed.`)
    setImages((l) => [...l, ...pics.map(wrap)].slice(0, LIMITS.images))
    setVideos((l) => [...l, ...okVids.map(wrap)].slice(0, LIMITS.videos))
    setErrors((e) => ({ ...e, images: undefined }))
  }

  const uploadAll = async (items, folder, id) => {
    const urls = []
    for (let i = 0; i < items.length; i++) {
      const { file, url } = items[i]
      if (!file) { urls.push(url); continue }
      setBusy(`Uploading ${i + 1} of ${items.length}…`)
      const ext = file.name.split('.').pop().toLowerCase()
      urls.push(await uploadToR2(file, `${folder}/${user.id}/${id}/${Date.now()}-${i}.${ext}`))
    }
    return urls
  }

  /* ── the database row (never writes featured columns) ── */
  const buildRow = () => {
    const free = form.priceType === 'free'
    const price = free ? 0 : form.price ? Number(form.price) : null
    const deal = !free && form.flashOn && form.flashPrice
    const has = (m) => form.contactMethods.includes(m)
    const call = has('call') ? form.callNumber.trim() || null : null
    const whatsapp = has('whatsapp') ? form.whatsappNumber.trim() || null : null
    const booking = type.booking && !free
    return {
      seller_id: user.id,
      shop_id: shopId && shopId !== 'personal' ? shopId : null,
      title: form.title.trim(),
      category: form.category || null,
      subcategory: form.subcategory || null,
      condition: type.condition ? form.condition || null : null,
      description: form.description.trim(),
      // old free-text features now live in attributes.custom
      key_features: null,
      attributes: buildAttributes(type, form.attrs, form.condition),
      price,
      price_type: form.priceType,
      price_tiers: type.bulk && !free
        ? form.priceTiers.filter((t) => t.minQty && t.price).map((t) => ({ min_qty: Number(t.minQty), price: Number(t.price) }))
        : [],
      flash_sale_price: deal ? Number(form.flashPrice) : null,
      promo_badge: deal ? 'sale' : null,
      availability_status: form.availability,
      seller_name: ownerName || form.fullName.trim() || null,
      phone: call,
      seller_whatsapp: whatsapp,
      seller_email: has('email') ? form.email.trim() || null : null,
      contact_methods: form.contactMethods.includes('chat') ? form.contactMethods : ['chat', ...form.contactMethods],
      call_number: call,
      whatsapp_number: whatsapp,
      city: location.area.trim() || null, // older screens read city
      district: location.district || null,
      area: location.area.trim() || null,
      latitude: location.lat || null,
      longitude: location.lng || null,
      booking_hourly: booking && form.hourly ? Number(form.hourly) : null,
      booking_daily: booking && form.daily ? Number(form.daily) : null,
      booking_weekly: booking && form.weekly ? Number(form.weekly) : null,
      booking_deposit_required: booking ? form.deposit : false,
      availability_dates: form.dates,
      buyers_looking_for: form.buyersLookingFor,
    }
  }

  /* Keep a running deal's end time unless the seller picks a new duration */
  const rowToSave = () => {
    const row = buildRow()
    const keep = !form.flashHours && form.flashExpiresAt && new Date(form.flashExpiresAt) > new Date()
    const expires = !row.flash_sale_price ? null
      : keep ? form.flashExpiresAt
        : new Date(Date.now() + Number(form.flashHours || 24) * 3600000).toISOString()
    return { ...row, flash_sale_expires_at: expires }
  }

  /* Create the row once, upload, then write everything in one update. */
  const persist = async (status) => {
    if (!rowId.current) {
      const { data, error } = await supabase.from('listings')
        .insert({
          ...rowToSave(), status: 'draft', images: [], videos: [],
          is_featured: false, featured: false, promoted_until: null, promotion_type: 'none',
        })
        .select('id').single()
      if (error) throw error
      rowId.current = data.id
      setRowStatus('draft')
    }
    const id = rowId.current
    const imageUrls = await uploadAll(images, 'listing-images', id)
    const videoUrls = await uploadAll(videos, 'listing-videos', id)
    setBusy('Saving…')
    const { error } = await supabase.from('listings')
      .update({ ...rowToSave(), images: imageUrls, videos: videoUrls, status })
      .eq('id', id)
    if (error) throw error
    setImages(media(imageUrls))
    setVideos(media(videoUrls))
    setRowStatus(status)
    return id
  }

  /* ── validation ── */
  const stepErrors = (n) => {
    const e = {}
    if (n === 0) {
      if (user && !shopId) e.shop = 'Choose who this post is for.'
      if (!form.category) e.subcategory = 'Choose a category.'
      else if (!form.subcategory) e.subcategory = 'Choose what kind it is.'
    }
    if (n === 1 && images.length === 0) e.images = 'Add at least one photo.'
    if (n === 2) {
      if (!form.title.trim()) e.title = 'Add a title.'
      if (type.condition && !form.condition) e.condition = 'Choose the condition.'
      if (!form.description.trim()) e.description = 'Add a description.'
      Object.assign(e, fieldErrors(type, form.attrs, form.condition))
    }
    if (n === 3 && form.priceType !== 'free') {
      if (!(Number(form.price) > 0)) e.price = 'Enter a price.'
      if (form.flashOn && !(Number(form.flashPrice) > 0 && Number(form.flashPrice) < Number(form.price))) {
        e.flashPrice = 'Must be lower than the normal price.'
      }
    }
    if (n === 4) {
      if (!location.district || !location.area.trim()) e.location = 'Choose your district and area.'
      if (!ownerName && !form.fullName.trim()) e.fullName = 'Add a name.'
      if (form.contactMethods.includes('call') && !form.callNumber.trim()) e.callNumber = 'Add a number.'
      if (form.contactMethods.includes('whatsapp') && !form.whatsappNumber.trim()) e.whatsappNumber = 'Add a number.'
      if (form.contactMethods.includes('email') && !/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = 'Add a valid email.'
    }
    return e
  }

  function goTo(n) {
    setToast(null)
    setStep(n)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const next = () => {
    const e = stepErrors(step)
    setErrors(e)
    if (Object.keys(e).length) {
      setTimeout(() => document.querySelector('.pl-card .pl-invalid, .pl-card .pl-error')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50)
      return say(Object.values(e)[0])
    }
    goTo(step + 1)
  }

  /* ── actions ── */
  const saveDraft = async () => {
    if (!user) return say('Sign in first.')
    if (!form.category) return say('Choose a category first.')
    setBusy('Saving…')
    try {
      await persist('draft')
      say('Draft saved.', true)
    } catch (err) {
      say(err.message || 'Could not save the draft.')
    }
    setBusy('')
  }

  const promote = async (listingId) => {
    const args = { p_listing_id: listingId, p_duration_days: FEATURED_DURATION_DAYS }
    if (freeLeft > 0) {
      const { error } = await supabase.rpc('request_feature_listing', args)
      if (error) throw error
      return false
    }
    const { data: req, error } = await supabase.rpc('request_feature_listing_payment', args)
    if (error) throw error
    const back = `${window.location.origin}/verify-payment`
    const { data, error: payError } = await supabase.functions.invoke('initiate-payment', {
      body: {
        seller_id: user.id, email: user.email || '',
        first_name: profileName.split(' ')[0] || 'Seller', last_name: profileName.split(' ')[1] || '',
        tx_ref: req.tx_ref, callback_url: back, return_url: back,
        amount: req.price ?? FEATURED_PRICE_MWK, purpose: 'featured_listing',
        title: 'SokoMW Featured Listing', description: `Feature listing for ${FEATURED_DURATION_DAYS} days`,
        listing_id: listingId,
      },
    })
    if (payError || !data?.data?.checkout_url) throw new Error('Payment redirect failed.')
    window.location.assign(data.data.checkout_url)
    return true
  }

  const publish = async () => {
    // Remember areas sellers type in; a duplicate is ignored
    if (location.district && location.area.trim().length > 1) {
      supabase.from('user_areas').insert({ district: location.district.replace(/ District$/, ''), name: location.area.trim() }).then(() => {})
    }
    if (!user) return say('Sign in first.')
    for (let n = 0; n < 5; n++) {
      const e = stepErrors(n)
      if (Object.keys(e).length) {
        setErrors(e)
        goTo(n)
        return say(Object.values(e)[0])
      }
    }
    setBusy('Publishing…')
    const wasLive = isLive
    try {
      // Sold or deactivated listings keep that status when edited
      const status = ['sold', 'inactive'].includes(rowStatus) ? rowStatus : 'published'
      const id = await persist(status)
      let message = wasLive ? 'Changes saved.' : 'Listing published.'
      if (!wasLive && feature) {
        try {
          if (await promote(id)) return
          message = 'Listing published and featured.'
        } catch (err) {
          message = `Published, but not featured: ${err.message}`
        }
      }
      say(message, true)
      setTimeout(() => navigate(`/listing/${id}`), 1500)
    } catch (err) {
      say(err.message || 'Something went wrong. Please try again.')
      setBusy('')
    }
  }

  const resumeDraft = () => { loadRow(pendingDraft); setPendingDraft(null) }
  const discardDraft = async () => {
    const { error } = await supabase.from('listings').delete().eq('id', pendingDraft.id)
    if (error) return say(error.message)
    setPendingDraft(null)
  }

  if (loading) return <div className={`pl-page${typing ? ' pl-typing' : ''}`} onFocus={onFocus} onBlur={onBlur}><p className="pl-wrap">Loading…</p></div>

  const row = user ? buildRow() : { category: '', attributes: {} }
  const cover = images[0]?.url
  const last = step === STEPS.length - 1
  const shared = { type, form, errors, set, setAttr }

  return (
    <div className="pl-page">
      <div className="pl-nav"><SokoNav user={user} navigate={navigate} activePillar="marketplace" ctaLabel="Sell Now" onCta={() => goTo(0)} /></div>
      {toast && <div className={`pl-toast${toast.ok ? ' ok' : ''}`} role="status">{toast.message}</div>}

      <div className="pl-wrap">
        <main>
          <div className="pl-top">
          <div className="pl-progress">
            {STEPS.map((s, i) => (
              <button type="button" key={s} aria-label={s} className={i <= step ? 'on' : ''} disabled={i >= step} onClick={() => goTo(i)} />
            ))}
          </div>
          <header className="pl-head">
            {!isLive && form.category && <button type="button" className="pl-save" disabled={!!busy} onClick={saveDraft}><Save size={15} />Save draft</button>}
            <small>{isLive ? 'Edit listing' : 'New listing'} · Step {step + 1} of {STEPS.length}{step > 0 && form.subcategory ? ` · ${form.subcategory}` : ''}</small>
            <h1>{STEPS[step]}</h1>
          </header>
          </div>

          <section className="pl-card" key={step} onClick={(e) => {
            // Picking a single-choice option (like Condition) moves to the next field
            const chip = e.target.closest('.pl-chip')
            if (chip && step === 2 && chip.parentElement.querySelectorAll('.pl-chip').length <= 3) reveal(() => chip.closest('.pl-field')?.nextElementSibling)
          }}>
            {step === 0 && (
              <CategoryStep form={form} errors={errors}
                shops={lockedShop ? shops.filter((s) => s.id === lockedShop) : shops} locked={!!lockedShop} shopId={shopId} onShop={chooseShop} profileName={profileName}
                onCategory={(c) => {
                  chooseCategory(c)
                  reveal(() => document.querySelector('.pl-card .pl-field')) // jump to subcategories
                }} onSubcategory={(v) => {
                  chooseSubcategory(v)
                  if (shopId && !isLive && !v.startsWith('Other')) setTimeout(() => goTo(1), 250) // one tap moves on
                }}
                onOtherText={(t) => set('subcategory', t ? `${form.subcategory.split(':')[0]}: ${t}` : form.subcategory.split(':')[0])} />
            )}
            {step === 1 && <PhotosStep type={type} images={images} setImages={setImages} videos={videos} setVideos={setVideos} addFiles={addFiles} errors={errors} limits={LIMITS} />}
            {step === 2 && <DetailsStep {...shared} />}
            {step === 3 && <PriceStep {...shared} />}
            {step === 4 && (
              <ContactStep {...shared} location={location} setLocation={setLocation} onDetect={detectLocation} />
            )}
            {step === 5 && <ReviewStep row={row} cover={cover} isLive={isLive} feature={feature} setFeature={setFeature} freeLeft={freeLeft} />}
          </section>
        </main>

        <aside className="pl-side">
          {!last && form.category && <ListingPreview row={row} cover={cover} />}
        </aside>
      </div>

      <div className="pl-bar">
        <div>
          {step === 0 && <button type="button" className="pl-btn" onClick={() => navigate('/')} aria-label="Close"><X size={18} /></button>}
          {step > 0 && <button type="button" className="pl-btn" disabled={!!busy} onClick={() => goTo(step - 1)} aria-label="Back"><ArrowLeft size={18} /></button>}
          {isLive && !last && <button type="button" className="pl-btn" disabled={!!busy} onClick={publish}>Save changes</button>}
          <button type="button" className="pl-btn pl-primary" disabled={!!busy} onClick={last ? publish : next}>
            {busy || (last ? (isLive ? 'Save changes' : 'Publish') : 'Next')}
            {!busy && !last && <ArrowRight size={18} />}
          </button>
        </div>
      </div>

      {pendingDraft && (
        <div className="pl-modal">
          <div role="dialog" aria-modal="true" aria-label="Continue your draft">
            <h2>Continue your draft?</h2>
            <p className="pl-hint">{pendingDraft.title ? `“${pendingDraft.title}” is not published yet.` : 'You have an unfinished listing.'}<br />{draftAge(pendingDraft)}</p>
            <div data-draft-actions className="pl-row">
              <button type="button" className="pl-btn pl-grow" onClick={discardDraft}>Delete and start new</button>
              <button type="button" className="pl-btn pl-primary pl-grow" onClick={resumeDraft}>Continue</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function draftAge(draft) {
  const time = draft.updated_at || draft.created_at
  if (!time) return ''
  const word = draft.updated_at ? 'Saved' : 'Started'
  const s = (Date.now() - new Date(time).getTime()) / 1000
  if (s < 60) return `${word} just now`
  const [n, unit] = s < 3600 ? [s / 60, 'minute'] : s < 86400 ? [s / 3600, 'hour'] : [s / 86400, 'day']
  return `${word} ${new Intl.RelativeTimeFormat('en').format(-Math.floor(n), unit)}`
}
