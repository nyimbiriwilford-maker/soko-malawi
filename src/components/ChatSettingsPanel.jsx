import { useEffect, useState } from 'react'
import { ArrowLeft, RefreshCw, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import {
  clearDownloadedMedia,
  formatSize,
  getDownloadedMediaSize,
} from '../lib/mediaStore'

export default function ChatSettingsPanel({ currentUser, onBack, onOnlineChanged }) {
  const [showOnline, setShowOnline] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [saving, setSaving] = useState(false)
  const [mediaSize, setMediaSize] = useState(null)
  const [loadingMedia, setLoadingMedia] = useState(true)
  const [clearingMedia, setClearingMedia] = useState(false)
  const [mediaError, setMediaError] = useState('')

  useEffect(() => {
    let cancelled = false

    async function loadSetting() {
      setLoading(true)
      setError('')
      if (!currentUser?.id) {
        setError('Your session could not be verified. Please sign in again.')
        setLoading(false)
        return
      }

      try {
        const { data, error: queryError } = await supabase
          .from('profiles')
          .select('show_online')
          .eq('id', currentUser.id)
          .maybeSingle()
        if (queryError) throw queryError
        if (typeof data?.show_online !== 'boolean') {
          throw new Error('Online visibility setting is unavailable')
        }
        await onOnlineChanged(currentUser.id, data.show_online)
        if (!cancelled) setShowOnline(data.show_online)
      } catch (loadError) {
        console.error('[chat-settings] could not load online visibility:', loadError)
        if (!cancelled) setError('Could not load chat settings. Please try again.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadSetting()
    return () => { cancelled = true }
  }, [currentUser?.id, onOnlineChanged, reloadKey])

  useEffect(() => {
    let cancelled = false

    async function loadSize() {
      setLoadingMedia(true)
      setMediaError('')
      try {
        const size = await getDownloadedMediaSize()
        if (!cancelled) setMediaSize(size)
      } catch (sizeError) {
        console.error('[chat-settings] could not read downloaded media size:', sizeError)
        if (!cancelled) setMediaError('Could not read downloaded media storage.')
      } finally {
        if (!cancelled) setLoadingMedia(false)
      }
    }

    loadSize()
    return () => { cancelled = true }
  }, [])

  async function changeOnlineVisibility(nextValue) {
    if (!currentUser?.id || saving || showOnline === null || nextValue === showOnline) return
    const previousValue = showOnline
    setSaving(true)
    setError('')
    setShowOnline(nextValue)

    try {
      if (!nextValue) await onOnlineChanged(currentUser.id, false)

      const { data, error: updateError } = await supabase
        .from('profiles')
        .update({
          show_online: nextValue,
          ...(!nextValue ? { last_seen: null } : {}),
        })
        .eq('id', currentUser.id)
        .select('id')
        .maybeSingle()
      if (updateError) throw updateError
      if (!data) throw new Error('Your profile setting was not updated')

      if (nextValue) await onOnlineChanged(currentUser.id, true)
    } catch (updateError) {
      console.error('[chat-settings] could not update online visibility:', updateError)
      setShowOnline(previousValue)
      setError('Could not update online visibility. Please try again.')
      try {
        await onOnlineChanged(currentUser.id, previousValue)
      } catch (restoreError) {
        console.error('[chat-settings] could not restore presence state:', restoreError)
      }
    } finally {
      setSaving(false)
    }
  }

  async function clearMedia() {
    if (clearingMedia) return
    setClearingMedia(true)
    setMediaError('')
    try {
      await clearDownloadedMedia()
      setMediaSize(0)
    } catch (clearError) {
      console.error('[chat-settings] could not clear downloaded media:', clearError)
      setMediaError('Could not clear downloaded media. Please try again.')
    } finally {
      setClearingMedia(false)
    }
  }

  async function retryMediaSize() {
    setLoadingMedia(true)
    setMediaError('')
    try {
      setMediaSize(await getDownloadedMediaSize())
    } catch (sizeError) {
      console.error('[chat-settings] could not read downloaded media size:', sizeError)
      setMediaError('Could not read downloaded media storage.')
    } finally {
      setLoadingMedia(false)
    }
  }

  return (
    <section className="csp-panel" aria-label="Chat settings">
      <style>{CSS}</style>
      <header className="csp-header">
        <button type="button" className="csp-back" aria-label="Back to chats" onClick={onBack}>
          <ArrowLeft size={20} strokeWidth={1.9} />
        </button>
        <h1>Chat settings</h1>
      </header>

      <div className="csp-content">
        {loading ? (
          <div className="csp-state" role="status">Loading chat settings…</div>
        ) : error && showOnline === null ? (
          <div className="csp-state csp-error" role="alert">
            <p>{error}</p>
            <button type="button" className="csp-retry" onClick={() => setReloadKey(key => key + 1)}>
              <RefreshCw size={16} strokeWidth={1.75} />
              Try again
            </button>
          </div>
        ) : (
          <>
            {error && <p className="csp-error-message" role="alert">{error}</p>}
            <section className="csp-section" aria-labelledby="csp-presence-title">
              <div>
                <h2 id="csp-presence-title">Show when I’m online</h2>
                <p>Your online status and last seen are hidden when this is off.</p>
              </div>
              <button
                type="button"
                className={`csp-switch${showOnline ? ' is-on' : ''}`}
                role="switch"
                aria-checked={showOnline === true}
                aria-label="Show when I'm online"
                disabled={saving || loading || showOnline === null}
                onClick={() => changeOnlineVisibility(!showOnline)}
              >
                <span />
              </button>
            </section>

            <section className="csp-section csp-media" aria-labelledby="csp-media-title">
              <div>
                <h2 id="csp-media-title">Downloaded media</h2>
                <p>{loadingMedia ? 'Checking this device…' : mediaError ? 'Size unavailable' : (mediaSize === 0 ? '0 B' : formatSize(mediaSize))}</p>
                {mediaError && (
                  <button type="button" className="csp-retry-inline" onClick={retryMediaSize}>
                    Try again
                  </button>
                )}
              </div>
              <button
                type="button"
                className="csp-clear"
                disabled={clearingMedia || loadingMedia}
                onClick={clearMedia}
              >
                <Trash2 size={16} strokeWidth={1.75} />
                {clearingMedia ? 'Clearing…' : 'Clear'}
              </button>
            </section>
            {mediaError && <p className="csp-error-message" role="alert">{mediaError}</p>}
          </>
        )}
      </div>
    </section>
  )
}

const CSS = `
.csp-panel{display:flex;flex-direction:column;width:100%;height:100%;min-height:0;background:#fff;color:#0f1410;font-family:system-ui,-apple-system,sans-serif}
.csp-header{display:flex;align-items:center;gap:12px;min-height:60px;padding:10px 16px;border-bottom:1px solid #edf0ee;box-sizing:border-box}
.csp-header h1{margin:0;font-size:18px;font-weight:750;letter-spacing:-.01em}
.csp-back{display:flex;align-items:center;justify-content:center;width:36px;height:36px;flex-shrink:0;border:0;border-radius:10px;background:transparent;color:#27332b;cursor:pointer}
.csp-back:hover{background:#f1f5f3}
.csp-content{flex:1;min-height:0;overflow-y:auto}
.csp-state{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;min-height:180px;padding:24px;text-align:center;color:#758078;font-size:14px}
.csp-state p{margin:0}
.csp-error{color:#ad3539}
.csp-retry,.csp-retry-inline{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:38px;padding:0 14px;border:1px solid #dce5df;border-radius:10px;background:#fff;color:#26342c;font:inherit;font-size:13px;font-weight:600;cursor:pointer}
.csp-retry-inline{height:auto;padding:0;border:0;color:#176b43}
.csp-section{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:18px 16px;border-bottom:1px solid #edf0ee}
.csp-section h2{margin:0;color:#17211a;font-size:14px;font-weight:700}
.csp-section p{margin:5px 0 0;color:#78847c;font-size:12px;line-height:1.45}
.csp-switch{position:relative;width:46px;height:27px;flex-shrink:0;padding:0;border:0;border-radius:999px;background:#cbd4ce;cursor:pointer;transition:background .16s ease}
.csp-switch span{position:absolute;top:3px;left:3px;width:21px;height:21px;border-radius:50%;background:#fff;box-shadow:0 1px 3px #0002;transition:transform .16s ease}
.csp-switch.is-on{background:#16834b}
.csp-switch.is-on span{transform:translateX(19px)}
.csp-switch:disabled{opacity:.55;cursor:default}
.csp-clear{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:36px;padding:0 12px;border:1px solid #e4e9e6;border-radius:10px;background:#fff;color:#303c34;font:inherit;font-size:12px;font-weight:650;cursor:pointer}
.csp-clear:hover{background:#f7f9f8}
.csp-clear:disabled{opacity:.5;cursor:default}
.csp-error-message{margin:12px 16px;padding:10px 12px;border:1px solid #f0c8c9;border-radius:10px;background:#fff5f5;color:#a63136;font-size:13px;line-height:1.4}
`
