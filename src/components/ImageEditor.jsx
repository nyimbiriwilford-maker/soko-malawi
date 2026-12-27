import { useEffect, useRef, useState } from 'react'
import { X, Check, Crop, RotateCw, FlipHorizontal2, Pencil, Type, Undo2 } from 'lucide-react'

const COLORS = ['#ffffff', '#111111', '#e5484d', '#f5a623', '#17a05e', '#2563eb']
const make = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) })

export default function ImageEditor({ file, onCancel, onSave }) {
  const view = useRef(null)
  const drag = useRef(null)
  const [history, setHistory] = useState([])
  const [tool, setTool] = useState(null)
  const [color, setColor] = useState(COLORS[2])
  const [text, setText] = useState('')
  const [box, setBox] = useState(null)
  const current = history[history.length - 1]

  useEffect(() => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, 2000 / Math.max(img.width, img.height))
      const c = make(img.width * k, img.height * k)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      setHistory([c])
      URL.revokeObjectURL(url)
    }
    img.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])

  useEffect(() => {
    if (!current) return
    const v = view.current
    v.width = current.width
    v.height = current.height
    v.getContext('2d').drawImage(current, 0, 0)
  }, [current])

  const push = c => { setBox(null); setHistory(h => [...h.slice(0, 1), ...h.slice(1).slice(-10), c]) }

  const turn = flip => {
    const c = flip ? make(current.width, current.height) : make(current.height, current.width)
    const g = c.getContext('2d')
    g.translate(c.width / 2, c.height / 2)
    if (flip) g.scale(-1, 1)
    else g.rotate(Math.PI / 2)
    g.drawImage(current, -current.width / 2, -current.height / 2)
    push(c)
  }

  const point = e => {
    const r = view.current.getBoundingClientRect()
    const x = Math.max(0, Math.min(r.width, e.clientX - r.left))
    const y = Math.max(0, Math.min(r.height, e.clientY - r.top))
    return { x: x * view.current.width / r.width, y: y * view.current.height / r.height }
  }

  const copyView = () => {
    const c = make(view.current.width, view.current.height)
    c.getContext('2d').drawImage(view.current, 0, 0)
    return c
  }

  const down = e => {
    if (!tool || !current) return
    const p = point(e)
    const g = view.current.getContext('2d')
    const unit = view.current.width / 100
    if (tool === 'text') {
      if (!text.trim()) return
      g.font = `700 ${unit * 7}px system-ui, sans-serif`
      g.textAlign = 'center'
      g.lineJoin = 'round'
      g.lineWidth = unit
      g.strokeStyle = color === '#111111' ? '#fff' : '#111'
      g.strokeText(text, p.x, p.y)
      g.fillStyle = color
      g.fillText(text, p.x, p.y)
      push(copyView())
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = p
    if (tool === 'draw') {
      g.strokeStyle = color
      g.lineWidth = unit * 1.2
      g.lineCap = 'round'
      g.lineJoin = 'round'
      g.beginPath()
      g.moveTo(p.x, p.y)
      g.lineTo(p.x + 0.1, p.y)
      g.stroke()
    } else setBox(null)
  }

  const move = e => {
    if (!drag.current) return
    const p = point(e)
    if (tool === 'draw') {
      const g = view.current.getContext('2d')
      g.lineTo(p.x, p.y)
      g.stroke()
    } else {
      const s = drag.current
      setBox({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) })
    }
  }

  const up = () => {
    if (drag.current && tool === 'draw') push(copyView())
    drag.current = null
  }

  const crop = () => {
    const c = make(box.w, box.h)
    c.getContext('2d').drawImage(current, box.x, box.y, box.w, box.h, 0, 0, c.width, c.height)
    push(c)
    setTool(null)
  }

  const save = () => {
    if (history.length < 2) return onCancel()
    const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg'
    current.toBlob(b => onSave(new File([b], file.name.replace(/\.\w+$/, type === 'image/png' ? '.png' : '.jpg'), { type })), type, 0.92)
  }

  const Tool = ({ id, label, icon: Icon, onClick }) => (
    <button type="button" className={`ie-tool${id && tool === id ? ' is-on' : ''}`}
      onClick={onClick || (() => { setBox(null); setTool(tool === id ? null : id) })}>
      <Icon size={20} /><span>{label}</span>
    </button>
  )

  return (
    <div className="ie" role="dialog" aria-label="Edit photo">
      <style>{CSS}</style>
      <div className="ie-bar">
        <button type="button" className="ie-btn" onClick={onCancel} aria-label="Cancel edits"><X size={22} /></button>
        <button type="button" className="ie-btn" disabled={history.length < 2} onClick={() => { setBox(null); setHistory(h => h.slice(0, -1)) }} aria-label="Undo"><Undo2 size={22} /></button>
        <button type="button" className="ie-done" onClick={save}><Check size={18} /> Done</button>
      </div>

      <div className="ie-stage">
        <div className="ie-wrap">
          <canvas ref={view} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
            style={{ touchAction: 'none', cursor: tool ? 'crosshair' : 'default' }} />
          {box && current && (
            <div className="ie-box" style={{ left: `${box.x / current.width * 100}%`, top: `${box.y / current.height * 100}%`, width: `${box.w / current.width * 100}%`, height: `${box.h / current.height * 100}%` }} />
          )}
        </div>
      </div>

      <div className="ie-options">
        {tool === 'crop' && (box && box.w > 20 && box.h > 20
          ? <button type="button" className="ie-done" onClick={crop}>Apply crop</button>
          : <span>Drag on the photo to choose the area</span>)}
        {tool === 'text' && <input value={text} onChange={e => setText(e.target.value)} placeholder="Type, then tap the photo" />}
        {(tool === 'draw' || tool === 'text') && COLORS.map(c => (
          <button key={c} type="button" className={`ie-color${color === c ? ' is-on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={`Colour ${c}`} />
        ))}
      </div>

      <div className="ie-tools">
        <Tool id="crop" label="Crop" icon={Crop} />
        <Tool label="Rotate" icon={RotateCw} onClick={() => current && turn(false)} />
        <Tool label="Flip" icon={FlipHorizontal2} onClick={() => current && turn(true)} />
        <Tool id="draw" label="Draw" icon={Pencil} />
        <Tool id="text" label="Text" icon={Type} />
      </div>
    </div>
  )
}

const CSS = `
.ie{position:fixed;inset:0;z-index:1300;display:flex;flex-direction:column;background:#0c100e;color:#fff}
.ie-bar{display:flex;align-items:center;gap:6px;padding:calc(10px + env(safe-area-inset-top,0px)) 12px 10px}
.ie-bar .ie-done{margin-left:auto}
.ie-btn{width:40px;height:40px;border:0;border-radius:50%;background:rgba(255,255,255,.1);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer}
.ie-btn:disabled{opacity:.35}
.ie-done{display:flex;align-items:center;gap:6px;border:0;border-radius:20px;padding:9px 18px;background:#17734a;color:#fff;font:inherit;font-weight:700;cursor:pointer}
.ie-stage{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:8px;container-type:size}
.ie-wrap{position:relative;line-height:0;overflow:hidden}
.ie-wrap canvas{display:block;max-width:calc(100vw - 16px);max-height:calc(100dvh - 210px);max-height:100cqh}
.ie-box{position:absolute;border:2px solid #fff;box-shadow:0 0 0 2000px rgba(0,0,0,.55);pointer-events:none}
.ie-options{min-height:48px;display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;padding:4px 12px;font-size:13px;color:#b9c4be}
.ie-options input{flex:1;min-width:140px;max-width:320px;height:38px;border:0;border-radius:19px;padding:0 16px;font:inherit;font-size:16px}
.ie-color{width:26px;height:26px;border-radius:50%;border:2px solid rgba(255,255,255,.35);cursor:pointer}
.ie-color.is-on{border-color:#fff;transform:scale(1.2)}
.ie-tools{display:flex;justify-content:center;gap:4px;padding:8px 8px calc(12px + env(safe-area-inset-bottom,0px))}
.ie-tool{flex:1;max-width:84px;display:flex;flex-direction:column;align-items:center;gap:4px;border:0;border-radius:12px;padding:8px 0;background:transparent;color:#dfe6e2;font:inherit;font-size:11px;cursor:pointer}
.ie-tool.is-on{background:rgba(23,115,74,.45);color:#fff}
`
