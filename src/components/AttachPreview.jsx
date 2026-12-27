import { useRef, useState } from 'react'
import { X, SendHorizontal, Play, Pause, FileText, Music, Pencil, Plus } from 'lucide-react'
import ImageEditor from './ImageEditor'

const size = b => !b ? '' : b < 1048576 ? `${Math.ceil(b / 1024)} KB` : `${(b / 1048576).toFixed(1)} MB`
const clock = s => Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00'

function AudioCard({ item }) {
  const ref = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  return (
    <div className="pv-doc">
      <audio
        ref={ref}
        src={item.url}
        preload="metadata"
        onLoadedMetadata={e => setDuration(e.target.duration)}
        onDurationChange={e => setDuration(e.target.duration)}
        onTimeUpdate={e => setTime(e.target.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <button type="button" className="pv-play" aria-label={playing ? 'Pause' : 'Play'}
        onClick={() => (playing ? ref.current.pause() : ref.current.play())}>
        {playing ? <Pause size={20} /> : <Play size={20} />}
      </button>
      <div className="pv-info">
        <div className="pv-name"><Music size={14} /> <span>{item.file?.name || 'Audio'}</span></div>
        <input type="range" className="pv-seek" aria-label="Seek" min="0"
          max={Number.isFinite(duration) ? duration : 0} step="0.1" value={time}
          onChange={e => { ref.current.currentTime = Number(e.target.value); setTime(Number(e.target.value)) }} />
        <div className="pv-meta"><span>{clock(time)} / {clock(duration)}</span><span>{size(item.file?.size)}</span></div>
      </div>
    </div>
  )
}

export default function AttachPreview({ items, uploading, onClose, onRemove, onCaption, onSend, onReplace, onAdd }) {
  const [editing, setEditing] = useState(null)
  const type = items[0]?.type
  const title = type === 'image' ? (items.length > 1 ? `Send ${items.length} photos` : 'Send photo')
    : type === 'video' ? 'Send video' : type === 'audio' ? 'Send audio' : 'Send file'

  return (
    <div className="pv-overlay" onClick={() => !uploading && onClose()}>
      {editing !== null && items[editing] && (
        <div onClick={e => e.stopPropagation()}>
          <ImageEditor file={items[editing].file} onCancel={() => setEditing(null)}
            onSave={file => { onReplace(editing, file); setEditing(null) }} />
        </div>
      )}
      <style>{CSS}</style>
      <div className="pv-card" role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
        <div className="pv-head">
          <span>{title}</span>
          <button type="button" className="pv-icon" onClick={onClose} disabled={uploading} aria-label="Cancel"><X size={20} /></button>
        </div>

        <div className={`pv-body${items.length > 1 ? ' is-grid' : ''}`}>
          {items.map((p, i) => (
            <div key={p.url} className="pv-item">
              {p.type === 'image' && <img src={p.url} alt="" />}
              {p.type === 'image' && !uploading && (
                <button type="button" className="pv-edit" onClick={() => setEditing(i)} aria-label="Edit photo"><Pencil size={14} /> Edit</button>
              )}
              {p.type === 'video' && <video src={p.url} controls playsInline />}
              {p.type === 'video' && <div className="pv-meta pv-vmeta"><span>{p.file?.name}</span><span>{size(p.file?.size)}</span></div>}
              {p.type === 'audio' && <AudioCard item={p} />}
              {p.type === 'file' && (
                <div className="pv-doc">
                  <span className="pv-play"><FileText size={20} /></span>
                  <div className="pv-info">
                    <div className="pv-name"><span>{p.file?.name || 'File'}</span></div>
                    <div className="pv-meta"><span>{size(p.file?.size)}</span></div>
                  </div>
                </div>
              )}
              {items.length > 1 && !uploading && (
                <button type="button" className="pv-remove" onClick={() => onRemove(i)} aria-label="Remove"><X size={14} /></button>
              )}
            </div>
          ))}
        </div>

        {type === 'image' && !uploading && (
          <label className="pv-add">
            <Plus size={16} /> Add photos
            <input type="file" accept="image/*" multiple hidden onChange={e => { onAdd(Array.from(e.target.files)); e.target.value = '' }} />
          </label>
        )}
        <div className="pv-foot">
          <input className="pv-caption" placeholder="Add a caption…" value={items[0]?.caption || ''}
            onChange={e => onCaption(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !uploading) onSend() }} />
          <button type="button" className="pv-send" onClick={onSend} disabled={uploading} aria-label="Send">
            {uploading ? <span className="pv-spin" /> : <SendHorizontal size={20} />}
          </button>
        </div>
      </div>
    </div>
  )
}

const CSS = `
.pv-overlay{position:fixed;inset:0;z-index:1200;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(10,16,12,.6);backdrop-filter:blur(6px)}
.pv-card{width:100%;max-width:460px;max-height:90dvh;display:flex;flex-direction:column;background:#fff;border-radius:20px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.28);animation:pvUp .22s ease}
.pv-head{display:flex;align-items:center;justify-content:space-between;padding:12px 12px 8px 18px;font-size:16px;font-weight:700;color:#0f1410}
.pv-icon{width:36px;height:36px;border:0;border-radius:50%;background:transparent;color:#4b5a51;display:flex;align-items:center;justify-content:center;cursor:pointer}
.pv-icon:hover{background:#eef2f0}
.pv-body{min-height:0;overflow-y:auto;padding:4px 16px 12px;display:flex;flex-direction:column;gap:8px}
.pv-body.is-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr))}
.pv-item{position:relative;min-width:0}
.pv-item img,.pv-item video{display:block;width:100%;max-height:52dvh;object-fit:contain;border-radius:14px;background:#f2f4f3}
.pv-body.is-grid img,.pv-body.is-grid video{height:120px;object-fit:cover}
.pv-doc{display:flex;align-items:center;gap:12px;padding:14px;border:1px solid #e8ecea;border-radius:16px;background:#f5f7f6}
.pv-play{width:46px;height:46px;flex-shrink:0;border:0;border-radius:50%;background:#17734a;color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer}
.pv-info{flex:1;min-width:0}
.pv-name{display:flex;align-items:center;gap:6px;font-size:13.5px;font-weight:600;color:#0f1410}
.pv-name span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pv-seek{width:100%;margin:8px 0 4px;accent-color:#17734a}
.pv-meta{display:flex;justify-content:space-between;font-size:11.5px;color:#6b7a70;font-variant-numeric:tabular-nums}
.pv-remove{position:absolute;top:6px;right:6px;width:26px;height:26px;border:0;border-radius:50%;background:rgba(0,0,0,.6);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer}
.pv-foot{display:flex;align-items:center;gap:8px;padding:10px 12px calc(12px + env(safe-area-inset-bottom,0px));border-top:1px solid #eef2f0}
.pv-caption{flex:1;min-width:0;height:46px;box-sizing:border-box;border:1px solid transparent;border-radius:23px;background:#f2f4f3;padding:0 18px;font:inherit;font-size:16px;outline:none}
.pv-caption:focus{background:#fff;border-color:#9fd0b5}
.pv-send{width:46px;height:46px;flex-shrink:0;border:0;border-radius:50%;background:#17734a;color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer}
.pv-send:disabled{opacity:.6}
.pv-spin{width:18px;height:18px;border:2px solid #fff;border-top-color:transparent;border-radius:50%;animation:pvSpin .8s linear infinite}
.pv-edit{position:absolute;left:8px;bottom:8px;display:flex;align-items:center;gap:5px;border:0;border-radius:16px;padding:6px 12px;background:rgba(0,0,0,.65);color:#fff;font:inherit;font-size:12px;font-weight:600;cursor:pointer}
.pv-add{align-self:flex-start;display:flex;align-items:center;gap:6px;margin:0 16px 8px;padding:7px 14px;border-radius:16px;background:#e7f4ec;color:#17734a;font-size:12.5px;font-weight:700;cursor:pointer}
.pv-vmeta{gap:12px;margin-top:8px}
.pv-vmeta span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pv-item video{background:#000}
@keyframes pvUp{from{transform:translateY(16px);opacity:0}}
@keyframes pvSpin{to{transform:rotate(360deg)}}
@media(max-width:600px){.pv-overlay{align-items:flex-end;padding:0}.pv-card{max-width:none;border-radius:20px 20px 0 0}}
`
