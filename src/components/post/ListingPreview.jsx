import { MapPin, ImageIcon } from 'lucide-react'
import { CONDITIONS, attributeRows } from '../../config/listingFields'

export default function ListingPreview({ row, cover, full }) {
  const rows = attributeRows(row)
  const condition = CONDITIONS.find((c) => c.key === row.condition)?.label
  const unit = row.attributes?.price_unit
  const shown = full ? rows : rows.slice(0, 4)
  return (
    <article className="pl-preview">
      <div className="pl-preview-img">
        {cover ? <img src={cover} alt="" /> : <ImageIcon size={32} />}
        {condition && <span>{condition}</span>}
      </div>
      <div className="pl-preview-body">
        <p className="pl-price">
          {row.price_type === 'free' ? 'FREE' : row.price ? `MWK ${Number(row.price).toLocaleString()}` : 'MWK —'}
          {row.price_type !== 'free' && unit && <small> {unit}</small>}
          {row.price_type === 'negotiable' && <em>Negotiable</em>}
        </p>
        <h3>{row.title || 'Your title'}</h3>
        {(row.city || row.district) && (
          <p className="pl-hint pl-place"><MapPin size={12} /> {[...new Set([row.area || row.city, row.district?.replace(/ District$/, '')].filter(Boolean))].join(', ')}</p>
        )}
        {shown.length > 0 && (
          <dl>{shown.map((r) => <div key={r.key}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}</dl>
        )}
        {full && row.description && <p className="pl-desc">{row.description}</p>}
      </div>
    </article>
  )
}
