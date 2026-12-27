import { Download, FileText, Image as ImageIcon, Music, Video } from 'lucide-react'
import { downloadMedia, formatSize, mediaState } from '../lib/mediaStore'

const KINDS = { image: ['Photo', ImageIcon], video: ['Video', Video], audio: ['Audio', Music], file: ['Document', FileText] }

// Placeholder for received media. Nothing is downloaded until tapped
export default function MediaGate({ msg, tile = false }) {
  const meta = msg.media_meta || {}
  const [label, Icon] = KINDS[msg.media_type] || KINDS.file
  const { progress, failed } = mediaState(msg.media_url) || {}
  const busy = progress != null
  const visual = msg.media_type === 'image' || msg.media_type === 'video'
  const length = meta.duration ? `${Math.floor(meta.duration / 60)}:${String(meta.duration % 60).padStart(2, '0')}` : ''
  const details = [formatSize(meta.size), length].filter(Boolean).join(' · ')
  const ratio = meta.w && meta.h ? Math.min(1.6, Math.max(0.75, meta.w / meta.h)) : 4 / 3
  const status = busy ? (progress ? `${progress}%` : 'Downloading…') : failed ? 'Retry' : details || label

  return (
    <button
      type="button"
      className={`mg${tile ? ' is-tile' : ''}${visual ? ' is-visual' : ''}`}
      style={visual && !tile ? { aspectRatio: ratio } : undefined}
      onClick={e => { e.stopPropagation(); downloadMedia(msg.media_url) }}
      disabled={busy}
      aria-label={`Download ${label.toLowerCase()} ${details}`}
    >
      {meta.thumb && <img src={meta.thumb} alt="" />}
      <span className="mg-pill"><Download size={16} /><span>{status}</span></span>
      {!tile && <span className="mg-info"><Icon size={14} /><span>{visual ? label : meta.name || label}</span></span>}
    </button>
  )
}
