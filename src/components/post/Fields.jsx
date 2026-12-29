import { useId } from 'react'
import { Plus, X, ArrowUp } from 'lucide-react'
import { MAX_CUSTOM, MAX_CUSTOM_LABEL, MAX_CUSTOM_VALUE, CUSTOM_SUGGESTIONS } from '../../config/listingFields'

export function Field({ label, required, error, hint, children, wide, group }) {
  const Tag = group ? 'div' : 'label'
  return (
    <Tag className={`pl-field${wide ? ' pl-wide' : ''}${error ? ' pl-invalid' : ''}`}>
      <span className="pl-label">{label}{required ? <b> *</b> : null}</span>
      {children}
      {error ? <span className="pl-error" role="alert">{error}</span> : hint ? <span className="pl-hint">{hint}</span> : null}
    </Tag>
  )
}

export function Chips({ options, value, onChange, multiple }) {
  const selected = multiple ? value || [] : [value]
  return (
    <div className="pl-chips">
      {options.map((o) => {
        const key = typeof o === 'string' ? o : o.key
        const label = typeof o === 'string' ? o : o.label
        const on = selected.includes(key)
        return (
          <button type="button" key={key} aria-pressed={on} className="pl-chip"
            onClick={() => {
              if (multiple) onChange(on ? selected.filter((s) => s !== key) : [...selected, key])
              else onChange(on ? '' : key)
            }}>
            {label}
          </button>
        )
      })}
    </div>
  )
}

export function DynamicField({ field, value, onChange, error }) {
  const id = useId()
  const wide = field.type === 'chips' || field.type === 'multi'
  let control
  if (wide) {
    control = <Chips options={field.options} value={value} onChange={onChange} multiple={field.type === 'multi'} />
  } else if (field.type === 'select') {
    control = (
      <select className="pl-input" value={value || ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose…</option>
        {field.options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    )
  } else {
    control = (
      <span className="pl-affix">
        <input className="pl-input" value={value ?? ''} placeholder={field.placeholder}
          type={field.type === 'date' ? 'date' : 'text'}
          inputMode={field.type === 'number' ? 'decimal' : undefined}
          list={field.suggestions ? id : undefined}
          onChange={(e) => onChange(field.type === 'number' ? e.target.value.replace(/[^\d.]/g, '') : e.target.value)} />
        {field.suffix && <i>{field.suffix}</i>}
        {field.suggestions && <datalist id={id}>{field.suggestions.map((s) => <option key={s} value={s} />)}</datalist>}
      </span>
    )
  }
  return (
    <Field label={field.label} required={field.required} error={error} wide={wide} group={wide}>{control}</Field>
  )
}

/** Seller's own headings. */
export function CustomDetails({ category, items, onChange }) {
  const full = items.length >= MAX_CUSTOM
  const used = items.map((i) => i.label.toLowerCase())
  const set = (idx, patch) => onChange(items.map((it, i) => (i === idx ? { ...it, ...patch } : it)))
  const up = (idx) => {
    const next = [...items]
    ;[next[idx - 1], next[idx]] = [next[idx], next[idx - 1]]
    onChange(next)
  }
  return (
    <div className="pl-custom">
      <h3>Add your own detail</h3>
      <p className="pl-hint">Anything buyers should know that is not asked above.</p>
      {items.map((item, idx) => (
        <div className="pl-custom-row" key={idx}>
          <input className="pl-input" aria-label="Heading" placeholder="Heading" maxLength={MAX_CUSTOM_LABEL}
            value={item.label} onChange={(e) => set(idx, { label: e.target.value })} />
          <input className="pl-input" aria-label="Detail" placeholder="Detail" maxLength={MAX_CUSTOM_VALUE}
            value={item.value} onChange={(e) => set(idx, { value: e.target.value })} />
          <button type="button" className="pl-icon" aria-label="Move up" disabled={idx === 0} onClick={() => up(idx)}><ArrowUp size={15} /></button>
          <button type="button" className="pl-icon" aria-label="Remove" onClick={() => onChange(items.filter((_, i) => i !== idx))}><X size={15} /></button>
        </div>
      ))}
      {!full && (
        <div className="pl-chips">
          {(CUSTOM_SUGGESTIONS[category] || []).filter((s) => !used.includes(s.toLowerCase())).map((s) => (
            <button type="button" key={s} className="pl-chip pl-ghost" onClick={() => onChange([...items, { label: s, value: '' }])}>
              <Plus size={13} /> {s}
            </button>
          ))}
          <button type="button" className="pl-chip pl-ghost" onClick={() => onChange([...items, { label: '', value: '' }])}>
            <Plus size={13} /> Your own heading
          </button>
        </div>
      )}
    </div>
  )
}
