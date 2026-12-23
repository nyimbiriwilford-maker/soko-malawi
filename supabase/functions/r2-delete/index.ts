import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import {
  HttpError,
  corsHeaders,
  deleteR2Object,
  jsonResponse,
  readJsonBody,
  requireUser,
  validateDeleteTarget,
} from '../_shared/r2.ts'

serve(async (req) => {
  const headers = corsHeaders(req)
  if (req.method === 'OPTIONS') return new Response('ok', { headers })
  if (req.method !== 'POST') {
    return jsonResponse(headers, 405, { error: 'Method not allowed' })
  }

  try {
    const { user, isAdmin } = await requireUser(req)
    const body = await readJsonBody(req)
    const target = validateDeleteTarget(body.path, user.id, isAdmin)
    await deleteR2Object(target.key)
    return jsonResponse(headers, 200, { ok: true, key: target.key })
  } catch (err) {
    if (err instanceof HttpError) {
      if (err.status >= 500) console.error('r2-delete error:', err.message)
      return jsonResponse(headers, err.status, { error: err.message })
    }
    console.error('r2-delete unexpected error:', err instanceof Error ? err.message : String(err))
    return jsonResponse(headers, 500, { error: 'File deletion failed' })
  }
})
