import { ArrowLeft, ArchiveRestore, RefreshCw } from 'lucide-react'
import SafeAvatar from './SafeAvatar'

function formatArchivedDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Archived'
  return `Archived ${date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })}`
}

export default function ArchivedChatsPanel({
  chats,
  loading,
  error,
  unarchivingKey,
  onBack,
  onRetry,
  onUnarchive,
}) {
  return (
    <section className="acp-panel" aria-label="Archived chats">
      <style>{CSS}</style>
      <header className="acp-header">
        <button
          type="button"
          className="acp-back"
          aria-label="Back to chats"
          onClick={onBack}
        >
          <ArrowLeft size={20} strokeWidth={1.9} />
        </button>
        <h1>Archived chats</h1>
      </header>

      <div className="acp-content">
        {loading ? (
          <div className="acp-state" role="status">Loading archived chats…</div>
        ) : error ? (
          <div className="acp-state acp-error" role="alert">
            <p>{error}</p>
            <button type="button" className="acp-retry" onClick={onRetry}>
              <RefreshCw size={16} strokeWidth={1.75} />
              Try again
            </button>
          </div>
        ) : chats.length === 0 ? (
          <div className="acp-state">No archived chats</div>
        ) : (
          <div className="acp-list">
            {chats.map(chat => (
              <div className="acp-row" key={chat.key}>
                <SafeAvatar
                  url={chat.avatarUrl}
                  name={chat.displayName || 'User'}
                  size={46}
                  radius="50%"
                />
                <div className="acp-user">
                  <div className="acp-name">{chat.displayName || 'User'}</div>
                  <div className="acp-detail">
                    {chat.item?.title || formatArchivedDate(chat.archivedAt)}
                  </div>
                  {chat.item?.title && (
                    <div className="acp-date">{formatArchivedDate(chat.archivedAt)}</div>
                  )}
                </div>
                <button
                  type="button"
                  className="acp-unarchive"
                  disabled={!!unarchivingKey}
                  onClick={() => onUnarchive(chat)}
                >
                  <ArchiveRestore size={16} strokeWidth={1.75} />
                  {unarchivingKey === chat.key ? 'Restoring…' : 'Unarchive'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

const CSS = `
.acp-panel{display:flex;flex-direction:column;width:100%;height:100%;min-height:0;background:#fff;color:#0f1410;font-family:system-ui,-apple-system,sans-serif}
.acp-header{display:flex;align-items:center;gap:12px;min-height:60px;padding:10px 16px;border-bottom:1px solid #edf0ee;box-sizing:border-box}
.acp-header h1{margin:0;font-size:18px;font-weight:750;letter-spacing:-.01em}
.acp-back{display:flex;align-items:center;justify-content:center;width:36px;height:36px;flex-shrink:0;border:0;border-radius:10px;background:transparent;color:#27332b;cursor:pointer}
.acp-back:hover{background:#f1f5f3}
.acp-content{flex:1;min-height:0;overflow-y:auto}
.acp-state{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;min-height:180px;padding:24px;text-align:center;color:#758078;font-size:14px}
.acp-state p{margin:0}
.acp-error{color:#ad3539}
.acp-retry{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:38px;padding:0 14px;border:1px solid #dce5df;border-radius:10px;background:#fff;color:#26342c;font:inherit;font-size:13px;font-weight:600;cursor:pointer}
.acp-retry:hover{background:#f5f8f6}
.acp-list{padding:4px 0}
.acp-row{display:flex;align-items:center;gap:12px;min-height:74px;padding:12px 16px;border-bottom:1px solid #f0f2f1;box-sizing:border-box}
.acp-user{flex:1;min-width:0}
.acp-name{overflow:hidden;color:#17211a;font-size:14px;font-weight:650;text-overflow:ellipsis;white-space:nowrap}
.acp-detail{margin-top:4px;overflow:hidden;color:#626f67;font-size:12px;text-overflow:ellipsis;white-space:nowrap}
.acp-date{margin-top:3px;color:#89938d;font-size:11px}
.acp-unarchive{display:inline-flex;align-items:center;justify-content:center;gap:6px;flex-shrink:0;height:36px;padding:0 10px;border:1px solid #d8e8dd;border-radius:10px;background:#f0f7f2;color:#176b43;font:inherit;font-size:12px;font-weight:650;cursor:pointer}
.acp-unarchive:hover{background:#e6f2e9}
.acp-unarchive:disabled{opacity:.55;cursor:default}
`
