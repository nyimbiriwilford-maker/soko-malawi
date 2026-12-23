import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import {
  HttpError,
  buildUploadTarget,
  corsHeaders,
  createPresignedPutUrl,
  jsonResponse,
  readJsonBody,
  requireUser,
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
    const target = buildUploadTarget(
      body.path,
      body.contentType,
      body.size,
      user.id,
      isAdmin,
    )
    const { uploadUrl, expiresIn } = await createPresignedPutUrl(
      target.key,
      target.contentType,
    )
    return jsonResponse(headers, 200, {
      uploadUrl,
      key: target.key,
      contentType: target.contentType,
      expiresIn,
    })
  } catch (err) {
    if (err instanceof HttpError) {
      if (err.status >= 500) console.error('r2-upload error:', err.message)
      return jsonResponse(headers, err.status, { error: err.message })
    }
    console.error('r2-upload unexpected error:', err instanceof Error ? err.message : String(err))
    return jsonResponse(headers, 500, { error: 'Upload authorization failed' })
  }
})
