import { useRef, useState } from 'react'
import { ImagePlus, X, Star, Film, Plus, Check, Phone, MessageCircle, Mail, Car, Home, Smartphone, Sofa, Shirt, Wheat, UtensilsCrossed, Wrench, Tag } from 'lucide-react'

const CATEGORY_LOOK = {
  Vehicles: [Car, '#2563eb'], Property: [Home, '#7c3aed'], Electronics: [Smartphone, '#0891b2'], Furniture: [Sofa, '#b45309'],
  Clothing: [Shirt, '#db2777'], Agriculture: [Wheat, '#15803d'], Food: [UtensilsCrossed, '#ea580c'], Services: [Wrench, '#475569'],
}
import {
  CATEGORIES, SUBCATEGORIES, CONDITIONS, visibleFields, priceLabelFor, priceUnitFor,
} from '../../config/listingFields'
import { FEATURED_DURATION_DAYS, featuredPriceLabel } from '../../constants/featuredPricing'
import { Field, Chips, DynamicField, CustomDetails } from './Fields'
import LocationPicker from './LocationPicker'
import ListingPreview from './ListingPreview'

const digits = (v) => v.replace(/\D/g, '')

export function CategoryStep({ form, errors, onCategory, onSubcategory, onOtherText, shops, shopId, onShop, profileName, locked }) {
  const isOther = form.subcategory.startsWith('Other')
  return (
    <>
      {shops.length > 0 && (
        <>
          <h3 className="pl-sub">Who is this post for?</h3>
          <div className="pl-chips">
            {!locked && <button type="button" className="pl-chip" aria-pressed={shopId === 'personal'} onClick={() => onShop('personal')}>{profileName || 'Personal'} (personal)</button>}
            {shops.map((s) => (
              <button type="button" key={s.id} className="pl-chip" aria-pressed={shopId === s.id} onClick={() => onShop(s.id)}>{s.name}</button>
            ))}
          </div>
          {errors.shop && <p className="pl-error">{errors.shop}</p>}
          <h3 className="pl-sub">What are you posting?</h3>
        </>
      )}
      <div className="pl-cats">
        {CATEGORIES.filter((c) => c.key !== 'Services').map((c, i) => /* services are posted in the Services section */ {
          const [Icon, color] = CATEGORY_LOOK[c.key] || [Tag, '#1a7a4a']
          return (
            <button type="button" key={c.key} className="pl-cat" style={{ '--c': color, '--i': i }}
              aria-pressed={form.category === c.key} onClick={() => onCategory(c.key)}>
              <span className="pl-cat-icon"><Icon size={22} strokeWidth={1.9} aria-hidden="true" /></span>
              <span className="pl-cat-text"><strong>{c.key}</strong><small>{c.hint}</small></span>
              {form.category === c.key && <Check className="pl-cat-check" size={14} strokeWidth={3} aria-hidden="true" />}
            </button>
          )
        })}
      </div>
      {form.category && (
        <Field label={`What kind of ${form.category.toLowerCase()}?`} group wide error={errors.subcategory}>
          <div className="pl-chips">
            {SUBCATEGORIES[form.category].map((s) => (
              <button type="button" key={s} className="pl-chip"
                aria-pressed={form.subcategory === s || (isOther && s.startsWith('Other'))}
                onClick={() => onSubcategory(s)}>{s}</button>
            ))}
          </div>
          {isOther && (
            <input className="pl-input" placeholder="Say what it is (optional)"
              value={form.subcategory.includes(': ') ? form.subcategory.split(': ')[1] : ''}
              onChange={(e) => onOtherText(e.target.value)} />
          )}
        </Field>
      )}
    </>
  )
}

export function PhotosStep({ type, images, setImages, videos, setVideos, addFiles, errors, limits }) {
  const input = useRef(null)
  const [drag, setDrag] = useState(false)
  const cover = (i) => setImages((l) => [l[i], ...l.filter((_, x) => x !== i)])
  return (
    <>
      <div className={`pl-drop${drag ? ' pl-drag' : ''}`} role="button" tabIndex={0}
        onClick={() => input.current.click()}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.current.click() } }}
        onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files) }}>
        <ImagePlus size={30} />
        <strong>Add photos or videos</strong>
        <small>Up to {limits.images} photos and {limits.videos} videos ({limits.videoMb}MB each)</small>
        <input ref={input} type="file" accept="image/*,video/*" multiple hidden
          onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
      </div>
      {errors.images && <span className="pl-error" role="alert">{errors.images}</span>}

      {(images.length > 0 || videos.length > 0) && (
        <div className="pl-thumbs">
          {images.map((img, i) => (
            <figure key={img.url}>
              <img src={img.url} alt={`Photo ${i + 1}`} />
              <button type="button" className="pl-thumb-x" aria-label="Remove photo" onClick={() => setImages((l) => l.filter((_, x) => x !== i))}><X size={13} /></button>
              {i === 0
                ? <figcaption className="pl-cover">Cover</figcaption>
                : <button type="button" className="pl-thumb-cover" onClick={() => cover(i)}><Star size={11} /> Make cover</button>}
            </figure>
          ))}
          {videos.map((v, i) => (
            <figure key={v.url}>
              <video src={v.url} muted />
              <button type="button" className="pl-thumb-x" aria-label="Remove video" onClick={() => setVideos((l) => l.filter((_, x) => x !== i))}><X size={13} /></button>
              <figcaption><Film size={11} /> Video</figcaption>
            </figure>
          ))}
        </div>
      )}

      <div className="pl-guide">
        <strong>Photos buyers look for</strong>
        <ul>{type.photos.map((p) => <li key={p}>{p}</li>)}</ul>
      </div>
    </>
  )
}

export function DetailsStep({ type, form, errors, set, setAttr }) {
  return (
    <>
      <Field label="Title" required error={errors.title} wide>
        <input className="pl-input" maxLength={90} value={form.title} placeholder={type.titleHint} onChange={(e) => set('title', e.target.value)} />
      </Field>
      {type.condition && (
        <Field label="Condition" required group wide error={errors.condition}>
          <Chips options={CONDITIONS} value={form.condition} onChange={(v) => set('condition', v)} />
        </Field>
      )}
      <div className="pl-grid2">
        {visibleFields(type, form.attrs, form.condition).map((f) => (
          <DynamicField key={f.key} field={f} value={form.attrs[f.key]} error={errors[f.key]} onChange={(v) => setAttr(f.key, v)} />
        ))}
      </div>
      <Field label="Description" required wide error={errors.description} hint={`${form.description.length}/1000`}>
        <textarea className="pl-input" rows={5} maxLength={1000} value={form.description}
          placeholder="Condition, history, what is included…" onChange={(e) => set('description', e.target.value)} />
      </Field>
      <CustomDetails category={form.category} items={form.attrs.custom || []} onChange={(v) => setAttr('custom', v)} />
    </>
  )
}

export function PriceStep({ type, form, errors, set }) {
  const unit = priceUnitFor(type, form.attrs)
  const free = form.priceType === 'free'
  const tiers = form.priceTiers
  const setTier = (i, k, v) => set('priceTiers', tiers.map((t, x) => (x === i ? { ...t, [k]: v } : t)))
  const keepable = form.flashExpiresAt && new Date(form.flashExpiresAt) > new Date()
  return (
    <>
      <Field label="Pricing" group wide>
        <Chips options={[{ key: 'fixed', label: 'Fixed' }, { key: 'negotiable', label: 'Negotiable' }, { key: 'free', label: 'Free' }]}
          value={form.priceType} onChange={(v) => set('priceType', v || 'fixed')} />
      </Field>
      {!free && (
        <Field label={priceLabelFor(type, form.attrs)} required wide error={errors.price}>
          <span className="pl-money">
            <b>MWK</b>
            <input inputMode="numeric" placeholder="0" value={form.price ? Number(form.price).toLocaleString('en-US') : ''}
              onChange={(e) => set('price', digits(e.target.value))} />
            {unit && <i>{unit}</i>}
          </span>
        </Field>
      )}

      {type.booking && !free && (
        <details className="pl-more" open={!!(form.hourly || form.daily || form.weekly)}>
          <summary>Other rates (optional)</summary>
          <div className="pl-grid2">
            {[['hourly', 'Per hour'], ['daily', 'Per day'], ['weekly', 'Per week']].map(([k, label]) => (
              <Field key={k} label={`${label} (MWK)`}>
                <input className="pl-input" inputMode="numeric" value={form[k]} onChange={(e) => set(k, digits(e.target.value))} />
              </Field>
            ))}
          </div>
          <label className="pl-check"><input type="checkbox" checked={form.deposit} onChange={(e) => set('deposit', e.target.checked)} /> Deposit required</label>
        </details>
      )}

      {type.bulk && !free && (
        <details className="pl-more" open={tiers.length > 0}>
          <summary>Cheaper price for bulk orders (optional)</summary>
          {tiers.map((t, i) => (
            <div className="pl-custom-row" key={i}>
              <input className="pl-input" inputMode="numeric" placeholder="From quantity" value={t.minQty} onChange={(e) => setTier(i, 'minQty', digits(e.target.value))} />
              <input className="pl-input" inputMode="numeric" placeholder="MWK each" value={t.price} onChange={(e) => setTier(i, 'price', digits(e.target.value))} />
              <button type="button" className="pl-icon" aria-label="Remove tier" onClick={() => set('priceTiers', tiers.filter((_, x) => x !== i))}><X size={15} /></button>
            </div>
          ))}
          <button type="button" className="pl-link" onClick={() => set('priceTiers', [...tiers, { minQty: '', price: '' }])}><Plus size={14} /> Add price level</button>
        </details>
      )}

      {form.category !== 'Property' && (
        <Field label="Availability" group wide>
          <Chips options={[{ key: 'in_stock', label: 'Available now' }, { key: 'made_to_order', label: 'Made to order' }, { key: 'not_available', label: 'Not available' }]}
            value={form.availability} onChange={(v) => set('availability', v || 'in_stock')} />
        </Field>
      )}

      {!free && (
        <div className="pl-deal">
          <label className="pl-check"><input type="checkbox" checked={form.flashOn} onChange={(e) => set('flashOn', e.target.checked)} /> <strong>🔥 Run a Hot Deal</strong></label>
          {form.flashOn && (
            <div className="pl-grid2">
              <Field label="Deal price (MWK)" error={errors.flashPrice}>
                <input className="pl-input" inputMode="numeric" value={form.flashPrice} onChange={(e) => set('flashPrice', digits(e.target.value))} />
              </Field>
              <Field label="Lasts">
                <select className="pl-input" value={form.flashHours || (keepable ? '' : 24)} onChange={(e) => set('flashHours', e.target.value)}>
                  {keepable && <option value="">Keep current end time</option>}
                  <option value="6">6 hours</option><option value="12">12 hours</option><option value="24">24 hours</option>
                  <option value="48">2 days</option><option value="72">3 days</option><option value="168">7 days</option>
                </select>
              </Field>
            </div>
          )}
        </div>
      )}
    </>
  )
}

export function ContactStep({ form, errors, set, location, setLocation, onDetect }) {
  const methods = form.contactMethods
  const toggle = (k) => set('contactMethods', methods.includes(k) ? methods.filter((m) => m !== k) : [...methods, k])
  return (
    <>
      <h3 className="pl-sub">Where is it?</h3>
      <LocationPicker location={location} onChange={setLocation} onDetect={onDetect} error={errors.location} />

      <h3 className="pl-sub">How do buyers reach you?</h3>
      {!(shops.find((s) => s.id === shopId)?.name || profileName) && (
        <Field label="Name shown to buyers" required error={errors.fullName} wide>
          <input className="pl-input" value={form.fullName} onChange={(e) => set('fullName', e.target.value)} />
        </Field>
      )}
      <p className="pl-hint">SokoMW chat is always on. Add other ways if you like.</p>
      <div className="pl-chips">
        {[['call', 'Calls', Phone], ['whatsapp', 'WhatsApp', MessageCircle], ['email', 'Email', Mail]].map(([k, label, Icon]) => (
          <button type="button" key={k} className="pl-chip" aria-pressed={methods.includes(k)} onClick={() => toggle(k)}><Icon size={14} /> {label}</button>
        ))}
      </div>
      <div className="pl-grid2">
        {methods.includes('call') && (
          <Field label="Number for calls" required error={errors.callNumber}>
            <input className="pl-input" type="tel" placeholder="+265 88 123 4567" value={form.callNumber} onChange={(e) => set('callNumber', e.target.value)} />
          </Field>
        )}
        {methods.includes('whatsapp') && (
          <Field label="WhatsApp number" required error={errors.whatsappNumber}>
            <input className="pl-input" type="tel" placeholder="+265 99 123 4567" value={form.whatsappNumber} onChange={(e) => set('whatsappNumber', e.target.value)} />
          </Field>
        )}
        {methods.includes('email') && (
          <Field label="Email" required error={errors.email}>
            <input className="pl-input" type="email" placeholder="you@example.com" value={form.email} onChange={(e) => set('email', e.target.value)} />
          </Field>
        )}
      </div>
      <label className="pl-check">
        <input type="checkbox" checked={form.buyersLookingFor} onChange={(e) => set('buyersLookingFor', e.target.checked)} />
        Show me to buyers who are looking for this
      </label>
    </>
  )
}

export function ReviewStep({ row, cover, isLive, feature, setFeature, freeLeft }) {
  return (
    <>
      <ListingPreview row={row} cover={cover} full />
      {!isLive && (
        <div hidden>{/* Featuring: turn on later */}<button type="button" className="pl-feature" aria-pressed={feature} onClick={() => setFeature(!feature)}>
          <span className="pl-tick">{feature && <Check size={14} />}</span>
          <span>
            <strong>Feature this listing</strong>
            <small>{freeLeft > 0
              ? `Free: ${FEATURED_DURATION_DAYS} days on the homepage (${freeLeft} free left)`
              : `On the homepage, ${featuredPriceLabel()}`}</small>
          </span>
        </button></div>
      )}
    </>
  )
}
