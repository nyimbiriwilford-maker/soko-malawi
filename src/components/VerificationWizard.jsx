import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import {
  WIZARD_STEPS,
  VERIFICATION_STATUSES,
  getVerificationSettings,
  getActiveVerificationTypes,
  getLatestVerificationRequest,
  getVerificationRequestById,
  getVerificationDocuments,
  ensureVerificationDraft,
  reportVerificationAnomaly,
  saveVerificationDraft,
  uploadVerificationDocument,
  startVerificationPayment,
  submitVerificationApplication,
  initiatePaychanguCheckout,
  getVerificationPaymentMethods,
  getPaymentsForRequest,
  createVerificationPayment,
  submitPaymentProof,
  uploadPaymentReceipt,
  assertCanStartVerificationPayment,
  getActivePaymentForRequest,
  getSellerProfileForVerification,
  buildVerificationChecklist,
  resolveRequiredDocumentTypes,
  resolveVerificationResumeStep,
  resubmitVerificationApplication,
  replaceVerificationDocument,
  softRemoveVerificationDocument,
  filterActiveVerificationDocuments,
  getVerificationStatusEvents,
  getSellerVerificationStatusMeta,
  checkPaymentRequirement,
  getSellerDisplayStatus,
  resolveEffectiveFee,
  getUserFacingReviewEstimate,
  getValidityLabel,
  friendlyVerificationError,
  formatFee,
  statusLabel,
  paymentStatusLabel,
  docTypeLabel,
  isTrackingStatus,
  getIssuesForRequest,
  PAYMENT_STATUSES,
} from '../lib/verification'
import PaymentStep from './PaymentStep'

const STEP_IDS = WIZARD_STEPS.map((s) => s.id)

const allowedMethod = (c) => c === 'pachangu' || c === 'airtel_money'

function issueChipStyle(status) {
  const map = {
    open: { background: '#ffedd5', color: '#c2410c' },
    needs_recheck: { background: '#dbeafe', color: '#1d4ed8' },
    resolved: { background: '#e6f4ec', color: '#1a7a4a' },
    waived: { background: '#f3f4f6', color: '#6b7280' },
  }
  const s = map[status] || map.open
  return {
    fontSize: 10,
    fontWeight: 800,
    padding: '2px 8px',
    borderRadius: 999,
    ...s,
  }
}

function stepIndex(id) {
  const i = STEP_IDS.indexOf(id)
  return i < 0 ? 0 : i
}

function formatSellerTimelineLabel(ev) {
  const to = ev?.to_status || ''
  const note = String(ev?.note || '').toLowerCase()
  const metaEvent = ev?.meta?.event
  if (metaEvent === 'resubmitted' || note.includes('resubmit')) return 'Information submitted (resubmitted)'
  if (to === 'additional_info_required') return 'Admin requested changes'
  if (to === 'submitted') return 'Application submitted'
  if (to === 'payment_pending') return 'Payment initiated'
  if (to === 'payment_confirmed') return 'Payment completed'
  if (to === 'under_review') return note.includes('resubmit') ? 'Information submitted' : 'Under review'
  if (to === 'approved') return 'Approved'
  if (to === 'rejected') return 'Rejected'
  if (to === 'draft' || note === 'created') return 'Application created'
  if (to === 'admin_note') return 'Admin note'
  return statusLabel(to || 'Update')
}

/**
 * Premium multi-step verification wizard (Phase 2).
 * Drop-in replacement for the old VerificationModal — same props: user, onClose, onSuccess.
 */
export default function VerificationWizard({ user, onClose, onSuccess, target = null }) {
  const shopId = target?.id || null
  const shopName = target?.name || null
  const [boot, setBoot] = useState(true)
  const [settings, setSettings] = useState(null)
  const [types, setTypes] = useState([])
  const [payMethods, setPayMethods] = useState([])
  const [payments, setPayments] = useState([])
  const [step, setStep] = useState('welcome')
  const [request, setRequest] = useState(null)
  const [docs, setDocs] = useState([])
  const [typeCode, setTypeCode] = useState('seller')
  const [notes, setNotes] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('pachangu')
  const [manualTxRef, setManualTxRef] = useState('')
  const [payerName, setPayerName] = useState('')
  const [paidAmount, setPaidAmount] = useState('')
  const [payOpen, setPayOpen] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [busy, setBusy] = useState(false)
  const [uploadBusy, setUploadBusy] = useState(false)
  const [saveFlash, setSaveFlash] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [profile, setProfile] = useState(null)
  const [selectedDocType, setSelectedDocType] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [timelineEvents, setTimelineEvents] = useState([])
  const [replaceDocId, setReplaceDocId] = useState(null)
  const fileRef = useRef(null)
  const receiptRef = useRef(null)
  const saveTimer = useRef(null)
  const dialogRef = useRef(null)
  const titleId = 'vw-title'
  const descId = 'vw-desc'

  const selectedType = useMemo(
    () => types.find((t) => t.code === typeCode) || types[0] || null,
    [types, typeCode]
  )

  const feeAmount = resolveEffectiveFee(selectedType, settings || undefined)
  const feeLabel = formatFee(settings || undefined, feeAmount)
  const reviewHours = settings?.review_period_hours ?? 24
  const reviewEstimate = getUserFacingReviewEstimate(settings)
  const reviewTime = reviewHours >= 48 ? `${Math.round(reviewHours / 24)} days` : `${reviewHours} hours`
  const validityLabel = getValidityLabel(settings)
  const requireDocs = settings?.require_documents !== false
  const enabled = settings?.is_enabled !== false

  const activePayMethods = useMemo(() => {
    const allowed = ['pachangu', 'airtel_money']
    if (payMethods?.length) return payMethods.filter((m) => allowed.includes(m.code))
    const codes = allowed
    return codes.map((code) => ({
      code,
      name: docTypeLabel(code),
      channel: code === 'pachangu' ? 'gateway' : code === 'bank_transfer' ? 'bank' : code === 'card' ? 'card' : 'mobile_money',
      supports_auto_confirm: code === 'pachangu',
    }))
  }, [payMethods, settings])

  const selectedPayMethod = useMemo(
    () => activePayMethods.find((m) => m.code === paymentMethod) || activePayMethods[0],
    [activePayMethods, paymentMethod]
  )
  useEffect(() => {
    if (!allowedMethod(paymentMethod)) setPaymentMethod('pachangu')
  }, [paymentMethod])
  const isGatewayPay = selectedPayMethod?.supports_auto_confirm || paymentMethod === 'pachangu'

  // Prefer confirmed payment for display (not a newer open row)
  const latestPayment = useMemo(() => {
    if (!payments?.length) return null
    return payments.find((p) => String(p.payment_status || '').toLowerCase() === 'confirmed')
      || payments.find((p) => String(p.payment_status || '').toLowerCase() === 'awaiting_confirmation')
      || payments[0]
      || null
  }, [payments])

  const paymentCheck = useMemo(
    () => checkPaymentRequirement(request, payments),
    [request, payments]
  )
  const paymentConfirmed = paymentCheck.confirmed === true

  // Old drafts may carry a type that is not offered for this target
  useEffect(() => {
    if (types.length && !types.some((t) => t.code === typeCode)) setTypeCode(types[0].code)
  }, [types, typeCode])

  const requiredDocs = useMemo(
    () => resolveRequiredDocumentTypes(selectedType, settings),
    [selectedType, settings]
  )

  const activeDocs = useMemo(() => filterActiveVerificationDocuments(docs), [docs])

  const docsByType = useMemo(() => {
    const map = {}
    activeDocs.forEach((d) => {
      if (!map[d.doc_type]) map[d.doc_type] = []
      map[d.doc_type].push(d)
    })
    return map
  }, [activeDocs])

  const missingDocs = useMemo(() => {
    if (!requireDocs) return []
    return requiredDocs.filter((t) => !(docsByType[t]?.length))
  }, [requireDocs, requiredDocs, docsByType])

  const rejectedDocs = useMemo(
    () => (docs || []).filter((d) =>
      ['rejected', 'needs_replacement', 'invalid'].includes(String(d.status || '').toLowerCase())
    ),
    [docs]
  )

  const checklist = useMemo(
    () => buildVerificationChecklist({
      profile,
      userEmail: user?.email,
      typeCode,
      selectedType,
      settings,
      docs: activeDocs,
      payments,
      request,
      agreed,
    }),
    [profile, user?.email, typeCode, selectedType, settings, activeDocs, payments, request, agreed]
  )

  const profileReady = checklist.profileCheck?.ok !== false
  const paymentSatisfied = paymentConfirmed || checklist.paymentCheck?.ok === true

  // Admin message or status = need info (even if status field lags)
  const needsMoreInfo = request?.status === VERIFICATION_STATUSES.ADDITIONAL_INFO_REQUIRED
    || (!!request?.additional_info_message
      && ![
        VERIFICATION_STATUSES.APPROVED,
        VERIFICATION_STATUSES.REJECTED,
        VERIFICATION_STATUSES.DRAFT,
        VERIFICATION_STATUSES.CANCELLED,
        VERIFICATION_STATUSES.EXPIRED,
      ].includes(request?.status))
  const isResubmitFlow = needsMoreInfo

  // Structured admin-flagged issues (shown only on the status step)
  const [reloadKey, setReloadKey] = useState(0)
  const [reportState, setReportState] = useState('')
  const [reportText, setReportText] = useState('')
  const [issues, setIssues] = useState([])
  useEffect(() => {
    if (!needsMoreInfo || !request?.id) {
      setIssues([])
      return
    }
    let cancelled = false
    void getIssuesForRequest(request.id).then((list) => {
      if (!cancelled) setIssues(Array.isArray(list) ? list : [])
    })
    return () => { cancelled = true }
  }, [needsMoreInfo, request?.id, request?.status, request?.updated_at])
  const openIssues = issues.filter((i) => i.status === 'open' || i.status === 'needs_recheck')
  const deadlineAt = request?.additional_info_deadline_at || null

  // Calculate deadline status
  const deadlineStatus = useMemo(() => {
    if (!deadlineAt) return null
    const deadline = new Date(deadlineAt)
    const now = new Date()
    const hoursRemaining = (deadline - now) / (1000 * 60 * 60)

    if (hoursRemaining < 0) {
      return { status: 'expired', message: 'Deadline has passed', color: '#b91c1c', bg: '#fee2e2' }
    } else if (hoursRemaining < 24) {
      return { status: 'urgent', message: `Less than ${Math.floor(hoursRemaining)} hours remaining`, color: '#c2410c', bg: '#ffedd5' }
    } else if (hoursRemaining < 72) {
      return { status: 'soon', message: `${Math.floor(hoursRemaining / 24)} days remaining`, color: '#b45309', bg: '#fef3c7' }
    }
    return { status: 'ok', message: `Deadline: ${deadline.toLocaleString()}`, color: '#9a3412', bg: null }
  }, [deadlineAt])

  // Display status for seller (never "payment pending" when payment is confirmed / need-info)
  const displayStatus = useMemo(
    () => getSellerDisplayStatus(request, payments),
    [request, payments]
  )

  const statusMeta = getSellerVerificationStatusMeta(displayStatus)

  const progressPct = useMemo(() => {
    const i = stepIndex(step)
    return Math.round(((i + 1) / WIZARD_STEPS.length) * 100)
  }, [step])

  const flashSaved = () => {
    setSaveFlash('Draft saved')
    setTimeout(() => setSaveFlash(''), 1600)
  }

  const refreshDocs = useCallback(async (requestId, uid) => {
    const list = await getVerificationDocuments(requestId, uid)
    setDocs(list)
  }, [])

  const refreshPayments = useCallback(async (requestId, opts = {}) => {
    if (!requestId && !opts.paymentRef) {
      setPayments([])
      return []
    }
    const list = await getPaymentsForRequest(requestId, {
      paymentRef: opts.paymentRef || null,
      sellerId: opts.sellerId || user?.id || null,
    })
    setPayments(list)
    return list
  }, [user?.id])

  const refreshTimeline = useCallback(async (requestId) => {
    if (!requestId) {
      setTimelineEvents([])
      return
    }
    const events = await getVerificationStatusEvents(requestId)
    setTimelineEvents(events || [])
  }, [])

  // Bootstrap
  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    ;(async () => {
      setBoot(true)
      setError('')
      try {
        const [s, t, methods, latest, sellerProfile] = await Promise.all([
          getVerificationSettings(),
          getActiveVerificationTypes(),
          getVerificationPaymentMethods(),
          getLatestVerificationRequest(user.id, shopId),
          getSellerProfileForVerification(user.id),
        ])
        if (cancelled) return
        setSettings(s)
        // Shops are verified only through a shop target
        setTypes((t || []).filter((x) => (shopId ? x.code === 'shop' : x.code !== 'shop')))
        setPayMethods(methods || [])
        setProfile(sellerProfile)
        const settingsCode = s.default_verification_type_code || 'seller'
        const defaultCode = shopId ? 'shop' : (settingsCode === 'shop' ? 'seller' : settingsCode)
        const defaultPay = methods?.[0]?.code
          || (s.supported_payment_methods || ['pachangu'])[0]
          || 'pachangu'
        setPaymentMethod(defaultPay)

        if (latest?.status === VERIFICATION_STATUSES.DRAFT) {
          setRequest(latest)
          setTypeCode(latest.meta?.type_code || defaultCode)
          setNotes(latest.notes || latest.meta?.notes || '')
          setPaymentMethod(
            latest.payment_method
            || latest.meta?.payment_method
            || (s.supported_payment_methods || [])[0]
            || 'pachangu'
          )
          await refreshDocs(latest.id, user.id)
          await refreshPayments(latest.id, {
            paymentRef: latest.payment_ref,
            sellerId: user.id,
          })
          await refreshTimeline(latest.id)
          const resume = latest.meta?.wizard_step
          setStep(resume && STEP_IDS.includes(resume) && resume !== 'status' && !(shopId && resume === 'type') ? resume : 'welcome')
        } else if (
          latest?.status === VERIFICATION_STATUSES.PAYMENT_PENDING
          || latest?.status === VERIFICATION_STATUSES.ADDITIONAL_INFO_REQUIRED
          || latest?.additional_info_message
          || latest?.payment_confirmed_at
          || Number(latest?.amount_paid) > 0
        ) {
          // Resume editable steps — do not restart wizard
          // Fresh row by id (avoids stale list row after admin need-info / pay confirm)
          const fresh = (await getVerificationRequestById(latest.id)) || latest
          setRequest(fresh)
          const code = fresh.meta?.type_code || defaultCode
          setTypeCode(code)
          setNotes(fresh.notes || fresh.meta?.notes || '')
          setPaymentMethod(fresh.payment_method || fresh.meta?.payment_method || defaultPay)
          await refreshDocs(fresh.id, user.id)
          const pays = await refreshPayments(fresh.id, {
            paymentRef: fresh.payment_ref,
            sellerId: user.id,
          })
          await refreshTimeline(fresh.id)
          // Re-pick best request (admin may have moved another open request to need-info)
          const refreshed = await getLatestVerificationRequest(user.id, shopId)
          const activeReq = refreshed
            ? ((await getVerificationRequestById(refreshed.id)) || refreshed)
            : fresh
          if (activeReq?.id !== fresh.id) {
            setRequest(activeReq)
            await refreshDocs(activeReq.id, user.id)
            await refreshPayments(activeReq.id, {
              paymentRef: activeReq.payment_ref,
              sellerId: user.id,
            })
            await refreshTimeline(activeReq.id)
          } else {
            setRequest(activeReq)
          }
          const paysForActive = activeReq?.id === fresh.id
            ? pays
            : await getPaymentsForRequest(activeReq.id, {
              paymentRef: activeReq.payment_ref,
              sellerId: user.id,
            })
          if (activeReq?.id !== fresh.id) setPayments(paysForActive)
          const docsList = await getVerificationDocuments(activeReq.id, user.id)
          const payOk = checkPaymentRequirement(activeReq, paysForActive)
          const tSel = (t || []).find((x) => x.code === code) || null
          const needsInfo = activeReq.status === VERIFICATION_STATUSES.ADDITIONAL_INFO_REQUIRED
            || !!activeReq.additional_info_message
          if (needsInfo) {
            // Start on status so admin message is visible
            setStep('status')
          } else if (payOk.confirmed) {
            // Paid — always land on status (under review / waiting for admin), not pay wall
            setStep('status')
          } else {
            const resumeStep = resolveVerificationResumeStep({
              request: activeReq,
              profile: sellerProfile,
              docs: docsList,
              payments: paysForActive,
              selectedType: tSel,
              settings: s,
              typeCode: code,
            })
            setStep(resumeStep === 'payment' && payOk.confirmed ? 'status' : resumeStep)
          }
        } else if (latest && isTrackingStatus(latest.status)) {
          // Submitted / under review / decided → status tracking only
          const fresh = (await getVerificationRequestById(latest.id)) || latest
          setRequest(fresh)
          setTypeCode(fresh.meta?.type_code || defaultCode)
          setNotes(fresh.notes || fresh.meta?.notes || '')
          setPaymentMethod(fresh.payment_method || fresh.meta?.payment_method || defaultPay)
          await refreshDocs(fresh.id, user.id)
          await refreshPayments(fresh.id, {
            paymentRef: fresh.payment_ref,
            sellerId: user.id,
          })
          await refreshTimeline(fresh.id)
          setStep('status')
        } else {
          setTypeCode(defaultCode)
          const draft = await ensureVerificationDraft({
            userId: user.id,
            shopId,
            shopName,
            typeCode: defaultCode,
            typeId: t.find((x) => x.code === defaultCode)?.id,
            settings: s,
            wizardStep: 'welcome',
          })
          if (cancelled) return
          setRequest(draft)
          await refreshDocs(draft?.id, user.id)
          await refreshPayments(draft?.id)
          await refreshTimeline(draft?.id)
          setStep('welcome')
        }
      } catch (e) {
        if (!cancelled) setError(friendlyVerificationError(e) || 'Could not load verification wizard')
      } finally {
        if (!cancelled) setBoot(false)
      }
    })()
    return () => { cancelled = true }
  }, [user?.id, reloadKey, refreshDocs, refreshPayments, refreshTimeline])

  // Focus dialog on open
  useEffect(() => {
    const t = setTimeout(() => {
      dialogRef.current?.querySelector('button, [href], input, select, textarea')?.focus?.()
    }, 50)
    return () => clearTimeout(t)
  }, [step, boot])

  // Escape to close
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy && !uploadBusy) onClose?.()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose, busy, uploadBusy])

  // Keep status step in sync with admin actions (pay confirm / need-info)
  useEffect(() => {
    if (boot || !user?.id) return
    if (step !== 'status' && !needsMoreInfo) return

    let cancelled = false
    const sync = async () => {
      try {
        const latest = await getLatestVerificationRequest(user.id, shopId)
        if (cancelled || !latest) return
        const fresh = (await getVerificationRequestById(latest.id)) || latest
        if (cancelled || !fresh) return
        setRequest((prev) => {
          if (!prev) return fresh
          if (prev.id !== fresh.id) return fresh
          if (
            prev.status !== fresh.status
            || prev.updated_at !== fresh.updated_at
            || prev.additional_info_message !== fresh.additional_info_message
            || prev.payment_confirmed_at !== fresh.payment_confirmed_at
            || Number(prev.amount_paid || 0) !== Number(fresh.amount_paid || 0)
          ) {
            return fresh
          }
          return prev
        })
        await refreshPayments(fresh.id, {
          paymentRef: fresh.payment_ref,
          sellerId: user.id,
        })
        await refreshTimeline(fresh.id)
      } catch { /* soft */ }
    }

    // Immediate re-sync when landing on status (catches admin updates since bootstrap)
    void sync()
    const interval = setInterval(sync, 8000)
    const onFocus = () => { void sync() }
    const onVis = () => {
      if (document.visibilityState === 'visible') void sync()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      cancelled = true
      clearInterval(interval)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [boot, user?.id, step, needsMoreInfo, refreshPayments, refreshTimeline])

  const scheduleAutosave = useCallback((patch) => {
    if (!request?.id) return
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(async () => {
      setSaving(true)
      try {
        const saved = await saveVerificationDraft(request.id, {
          typeId: selectedType?.id,
          typeCode,
          notes,
          wizardStep: step,
          paymentMethod,
          amountDue: feeAmount,
          ...patch,
        })
        if (saved) setRequest(saved)
        flashSaved()
      } catch {
        /* soft-fail autosave */
      } finally {
        setSaving(false)
      }
    }, 700)
  }, [request?.id, selectedType?.id, typeCode, notes, step, paymentMethod, feeAmount])

  // Autosave when fields change
  useEffect(() => {
    if (boot || !request?.id) return
    if (![VERIFICATION_STATUSES.DRAFT, VERIFICATION_STATUSES.PAYMENT_PENDING, VERIFICATION_STATUSES.ADDITIONAL_INFO_REQUIRED].includes(request.status)
      && request.status !== 'pending') return
    scheduleAutosave({})
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
    }
  }, [typeCode, notes, paymentMethod, step, boot, request?.id, request?.status, scheduleAutosave])

  async function goTo(next) {
    setError('')
    const advancing = stepIndex(next) > stepIndex(step)

    // Validate before advancing past gated steps
    if (advancing) {
      if (!profileReady && ['type', 'payment', 'documents', 'review', 'submit'].includes(next)) {
        setError('Complete your profile before requesting verification.')
        return
      }
      if (step === 'type' && !typeCode) {
        setError('Please choose a verification type (Seller, Shop, or Business).')
        return
      }
      if (step === 'type' && typeCode && !selectedType && !types.some((t) => t.code === typeCode)) {
        setError('Please choose a valid verification type.')
        return
      }
      if (step === 'documents' && requireDocs && missingDocs.length && ['review', 'submit'].includes(next)) {
        setError(
          missingDocs.length
            ? `Missing documents: ${missingDocs.map(docTypeLabel).join(', ')}.`
            : 'Please upload your required documents before continuing.'
        )
        return
      }
      if (step === 'payment' && ['review', 'submit'].includes(next) && !paymentSatisfied) {
        // Allow moving forward to docs even without payment; block only final review/submit later
        // Payment is enforced on submit — soft warn when jumping past pay into review
      }
      if (step === 'review' && next === 'submit') {
        if (!agreed) {
          setError('Please confirm the accuracy of your information.')
          return
        }
        const pre = buildVerificationChecklist({
          profile,
          userEmail: user?.email,
          typeCode,
          selectedType,
          settings,
          docs,
          payments,
          request,
          agreed: true,
        })
        if (!pre.ok) {
          setError(pre.primaryMessage || 'Please complete all required items before submitting.')
          // Jump to first incomplete section when possible
          const firstBad = pre.sections.find((s) => !s.ok)
          if (firstBad?.editStep) setStep(firstBad.editStep)
          return
        }
      }
    }

    // A shop application has only one type, so skip that step
    if (shopId && next === 'type') next = advancing ? 'payment' : 'welcome'

    if (request?.id) {
      try {
        setSaving(true)
        const saved = await saveVerificationDraft(request.id, {
          typeId: selectedType?.id,
          typeCode,
          notes,
          wizardStep: next,
          paymentMethod,
          amountDue: feeAmount,
        })
        if (saved) setRequest(saved)
      } catch { /* ignore */ }
      finally { setSaving(false) }
    }
    setStep(next)
  }

  function nextStep() {
    const i = stepIndex(step)
    if (i < STEP_IDS.length - 1) goTo(STEP_IDS[i + 1])
  }

  function prevStep() {
    const i = stepIndex(step)
    if (i > 0) goTo(STEP_IDS[i - 1])
  }

  async function ensureDraftForPayment() {
    let req = request
    if (!req?.id) {
      req = await ensureVerificationDraft({
        userId: user.id,
        shopId,
        shopName,
        typeCode,
        typeId: selectedType?.id,
        settings,
        wizardStep: 'payment',
        notes,
      })
      setRequest(req)
    } else {
      await saveVerificationDraft(req.id, {
        typeId: selectedType?.id,
        typeCode,
        notes,
        wizardStep: 'payment',
        paymentMethod,
        amountDue: feeAmount,
      })
    }
    return req
  }

  /** PayChangu / auto-confirm gateways */
  async function handleGatewayPay() {
    if (!user?.id || busy) return
    if (!enabled) {
      setError('Verification is currently disabled by administrators.')
      return
    }
    if (!profileReady) {
      setError('Complete your profile before requesting verification.')
      return
    }
    if (!typeCode) {
      setError('Please choose a verification type before payment.')
      setStep('type')
      return
    }
    setBusy(true)
    setError('')
    try {
      const req = await ensureDraftForPayment()

      // Duplicate / already-paid guard
      const gate = await assertCanStartVerificationPayment(req.id)
      if (gate.alreadyPaid) {
        setError(gate.message || 'Payment already confirmed.')
        await refreshPayments(req.id)
        setBusy(false)
        return
      }

      const { tx_ref, checkout_url } = await initiatePaychanguCheckout({
        user,
        feeAmount,
        typeCode,
        requestId: req.id,
      })

      await startVerificationPayment({
        shopId,
        paymentRef: tx_ref,
        paymentMethod,
        typeCode,
        userId: user.id,
        feeAmount,
        currency: settings?.fee_currency || 'MWK',
        requestId: req.id,
      })

      // Ledger row — reuses open payment; never creates second active payment
      try {
        await createVerificationPayment({
          requestId: req.id,
          paymentMethod: paymentMethod || 'pachangu',
          paymentAmount: feeAmount,
          currency: settings?.fee_currency || 'MWK',
          transactionReference: tx_ref,
          gateway: 'paychangu',
          gatewaySessionId: tx_ref,
          gatewayPayload: { purpose: 'verification', type_code: typeCode },
          status: PAYMENT_STATUSES.INITIATED,
        })
      } catch { /* ledger optional if migration not run */ }

      window.location.href = checkout_url
    } catch (e) {
      if (e?.code === 'ALREADY_PAID') {
        setError(e.message)
      } else {
        setError(friendlyVerificationError(e) || 'Could not start payment')
      }
      setBusy(false)
    }
  }

  /** Manual rails: Airtel / Mpamba / Bank / Card — admin confirms later */
  async function handleManualPaymentSubmit() {
    if (!user?.id || busy) return
    if (!enabled) {
      setError('Verification is currently disabled by administrators.')
      return
    }
    if (!profileReady) {
      setError('Complete your profile before requesting verification.')
      return
    }
    if (!typeCode) {
      setError('Please choose a verification type before payment.')
      setStep('type')
      return
    }
    const ref = manualTxRef.trim().toUpperCase()
    const paid = Number(paidAmount.replace(/[,\s]/g, ''))
    if (payerName.trim().length < 3) return setError('Enter the name on your Airtel Money account.')
    if (!(paid >= Number(feeAmount || 0) && paid > 0)) return setError(`Enter the amount you deposited. The fee is ${feeLabel}.`)
    if (!/^[A-Z0-9.]{6,30}$/.test(ref)) return setError('Enter the transaction ID exactly as it appears in your SMS.')

    setBusy(true)
    setError('')
    try {
      const req = await ensureDraftForPayment()

      const gate = await assertCanStartVerificationPayment(req.id)
      if (gate.alreadyPaid) {
        setError(gate.message || 'Payment already confirmed.')
        setBusy(false)
        return
      }

      await startVerificationPayment({
        shopId,
        paymentRef: ref,
        paymentMethod,
        typeCode,
        userId: user.id,
        feeAmount,
        currency: settings?.fee_currency || 'MWK',
        requestId: req.id,
      })

      // Create or reuse open ledger row (never duplicate active payments)
      let payment = await createVerificationPayment({
        requestId: req.id,
        paymentMethod,
        paymentAmount: feeAmount,
        currency: settings?.fee_currency || 'MWK',
        transactionReference: ref,
        gateway: 'manual',
        gatewayPayload: { payer_name: payerName.trim(), amount_deposited: paid },
        status: PAYMENT_STATUSES.INITIATED,
      })

      payment = await submitPaymentProof({
        paymentId: payment.id,
        transactionReference: ref,
        receiptPath: payment.receipt_path,
        receiptFileName: payment.receipt_file_name,
      })

      await refreshPayments(req.id)
      const latest = await getLatestVerificationRequest(user.id, shopId)
      if (latest) setRequest(latest)
      setSaveFlash('Payment sent. Waiting for admin approval')
      setTimeout(() => setSaveFlash(''), 2500)
      // Do NOT treat as verified
      setStep('documents')
    } catch (e) {
      setError(friendlyVerificationError(e) || 'Could not submit payment proof')
    } finally {
      setBusy(false)
    }
  }

  async function handleReceiptUpload(e) {
    const file = e.target.files?.[0]
    if (e.target) e.target.value = ''
    if (!file || !user?.id) return

    setUploadBusy(true)
    setError('')
    try {
      // Ensure an open payment row exists so receipt can attach
      let pay = latestPayment
      if (!pay?.id || !OPEN_OR_CREATE_PAYABLE(pay)) {
        const req = await ensureDraftForPayment()
        pay = await createVerificationPayment({
          requestId: req.id,
          paymentMethod,
          paymentAmount: feeAmount,
          currency: settings?.fee_currency || 'MWK',
          transactionReference: manualTxRef.trim() || null,
          gateway: 'manual',
          status: PAYMENT_STATUSES.INITIATED,
        })
        await refreshPayments(req.id)
      }
      if (!pay?.id) {
        setError('Could not create payment entry for receipt. Try again.')
        return
      }

      const { path, fileName } = await uploadPaymentReceipt({
        userId: user.id,
        paymentId: pay.id,
        file,
      })
      // Attach path without promoting to awaiting until full submit
      const { data: patched, error: patchErr } = await supabase
        .from('verification_payments')
        .update({
          receipt_path: path,
          receipt_file_name: fileName,
          updated_at: new Date().toISOString(),
        })
        .eq('id', pay.id)
        .select('*')
        .single()
      if (patchErr) {
        // Fallback: submit proof if update blocked
        const updated = await submitPaymentProof({
          paymentId: pay.id,
          transactionReference: manualTxRef.trim() || pay.transaction_reference || `RCPT-${pay.id.slice(0, 8)}`,
          receiptPath: path,
          receiptFileName: fileName,
        })
        setPayments((prev) => [updated, ...prev.filter((p) => p.id !== updated.id)])
      } else {
        setPayments((prev) => [patched, ...prev.filter((p) => p.id !== patched.id)])
      }
      flashSaved()
      setSaveFlash('Receipt uploaded — enter ref and submit proof')
      setTimeout(() => setSaveFlash(''), 2200)
    } catch (err) {
      setError(friendlyVerificationError(err) || 'Receipt upload failed')
    } finally {
      setUploadBusy(false)
    }
  }

  function OPEN_OR_CREATE_PAYABLE(pay) {
    if (!pay) return false
    return ['pending', 'initiated', 'awaiting_confirmation', 'failed', 'cancelled', 'expired']
      .includes(String(pay.payment_status || ''))
  }

  async function handlePay() {
    if (isGatewayPay) return handleGatewayPay()
    return handleManualPaymentSubmit()
  }

  async function handleUpload(e) {
    const file = e.target.files?.[0]
    if (e.target) e.target.value = ''
    if (!file || !user?.id) return

    if (file.size > 10 * 1024 * 1024) {
      setError('File too large. Max 10 MB.')
      return
    }
    const okTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
    if (file.type && !okTypes.includes(file.type)) {
      setError('Use JPEG, PNG, WebP, or PDF.')
      return
    }

    setUploadBusy(true)
    setError('')
    try {
      let req = request
      if (!req?.id) {
        req = await ensureVerificationDraft({
          userId: user.id,
          shopId,
          shopName,
          typeCode,
          typeId: selectedType?.id,
          settings,
          wizardStep: 'documents',
          notes,
        })
        setRequest(req)
      }
      const docType = selectedDocType || missingDocs[0] || requiredDocs[0] || 'other'
      const previous = replaceDocId
        ? docs.find((d) => d.id === replaceDocId)
        : (docsByType[docType]?.[0] || null)

      if (previous && (needsMoreInfo || replaceDocId)) {
        await replaceVerificationDocument({
          userId: user.id,
          requestId: req.id,
          file,
          docType,
          previousDoc: previous,
        })
      } else {
        await uploadVerificationDocument({
          userId: user.id,
          requestId: req.id,
          file,
          docType,
        })
      }
      await refreshDocs(req.id, user.id)
      setSelectedDocType('')
      setReplaceDocId(null)
      flashSaved()
    } catch (err) {
      setError(friendlyVerificationError(err) || 'Please upload your required documents before continuing.')
    } finally {
      setUploadBusy(false)
    }
  }

  async function handleRemoveDoc(doc) {
    setUploadBusy(true)
    setError('')
    try {
      const hard = request?.status === VERIFICATION_STATUSES.DRAFT
      await softRemoveVerificationDocument(doc, { hard })
      await refreshDocs(request?.id, user.id)
    } catch (e) {
      setError(friendlyVerificationError(e) || 'Could not remove document')
    } finally {
      setUploadBusy(false)
    }
  }

  async function applyAgain() {
    setBoot(true)
    setError('')
    try {
      const { data: reopened, error: e } = await supabase.rpc('reapply_verification', { p_request_id: request.id })
      if (e) throw e
      // Not paid: start a new application, which asks for payment
      if (!reopened) {
        await ensureVerificationDraft({ userId: user.id, shopId, shopName, typeCode, typeId: selectedType?.id, settings, wizardStep: 'welcome' })
      }
      setReloadKey((k) => k + 1)
    } catch (e) {
      setError(e?.message || 'Could not start a new application.')
      setBoot(false)
    }
  }

  async function sendReport() {
    const id = await reportVerificationAnomaly({
      category: 'seller_report', message: reportText.trim(), requestId: request?.id, sellerId: user.id,
    })
    setReportState(id ? 'sent' : 'failed')
  }

  function continueAdditionalInfo() {
    const resumeStep = resolveVerificationResumeStep({
      request,
      profile,
      docs,
      payments,
      selectedType,
      settings,
      typeCode,
    })
    setError('')
    setStep(resumeStep)
  }

  async function handleSubmit() {
    if (submitting || busy) return

    if (!request?.id) {
      setError('No verification draft found. Go back and try again.')
      return
    }

    // Block duplicate submissions (except additional_info resubmit)
    if ([
      VERIFICATION_STATUSES.SUBMITTED,
      VERIFICATION_STATUSES.PAYMENT_CONFIRMED,
      VERIFICATION_STATUSES.UNDER_REVIEW,
      VERIFICATION_STATUSES.APPROVED,
      'pending',
    ].includes(request.status)) {
      setError(
        `You already have an active verification request (${statusLabel(request.status)}). Track it on the status screen.`
      )
      setStep('status')
      return
    }

    const pre = buildVerificationChecklist({
      profile,
      userEmail: user?.email,
      typeCode,
      selectedType,
      settings,
      docs: activeDocs,
      payments,
      request,
      agreed,
    })

    if (!pre.ok) {
      const firstBad = pre.sections.find((s) => !s.ok)
      if (firstBad?.id === 'profile' || firstBad?.id === 'contact') {
        setError(firstBad.message || 'Complete your profile before requesting verification.')
      } else if (firstBad?.id === 'documents') {
        setError(
          firstBad.missingList?.length
            ? `Missing documents: ${firstBad.missingList.join(', ')}.`
            : 'Missing documents'
        )
        setStep('documents')
      } else if (firstBad?.editStep) {
        setError(firstBad.message || pre.primaryMessage)
        setStep(firstBad.editStep)
      } else {
        setError(pre.primaryMessage || 'Please complete all required items before submitting.')
      }
      return
    }

    setSubmitting(true)
    setBusy(true)
    setError('')
    try {
      const latest = await getLatestVerificationRequest(user.id, shopId)

      if (
        (latest?.status === VERIFICATION_STATUSES.ADDITIONAL_INFO_REQUIRED
          || request.status === VERIFICATION_STATUSES.ADDITIONAL_INFO_REQUIRED)
        && (!latest || latest.id === request.id)
      ) {
        await saveVerificationDraft(request.id, {
          typeId: selectedType?.id,
          typeCode,
          notes,
          wizardStep: 'status',
          paymentMethod,
          amountDue: feeAmount,
          metaExtra: { resubmit_ready: true },
        })
        const resubmitted = await resubmitVerificationApplication(request.id, {
          notes,
          message: notes || 'Seller resubmitted after providing additional information',
        })
        setRequest(resubmitted)
        await refreshTimeline(request.id)
        setStep('status')
        onSuccess?.()
        return
      }

      if (latest && latest.id !== request.id
        && [
          VERIFICATION_STATUSES.SUBMITTED,
          VERIFICATION_STATUSES.UNDER_REVIEW,
          VERIFICATION_STATUSES.PAYMENT_CONFIRMED,
          VERIFICATION_STATUSES.APPROVED,
          'pending',
        ].includes(latest.status)) {
        setRequest(latest)
        setError(`You already have an active verification request (${statusLabel(latest.status)}).`)
        setStep('status')
        return
      }
      if (latest && latest.id === request.id
        && [
          VERIFICATION_STATUSES.SUBMITTED,
          VERIFICATION_STATUSES.UNDER_REVIEW,
          VERIFICATION_STATUSES.PAYMENT_CONFIRMED,
          VERIFICATION_STATUSES.APPROVED,
        ].includes(latest.status)) {
        setRequest(latest)
        setStep('status')
        return
      }

      await saveVerificationDraft(request.id, {
        typeId: selectedType?.id,
        typeCode,
        notes,
        wizardStep: 'status',
        paymentMethod,
        amountDue: feeAmount,
      })
      const submitted = await submitVerificationApplication(request.id, { notes })
      setRequest(submitted)
      await refreshTimeline(request.id)
      setStep('status')
      onSuccess?.()
    } catch (e) {
      setError(friendlyVerificationError(e) || 'Could not submit your application. Please try again.')
    } finally {
      setBusy(false)
      setSubmitting(false)
    }
  }

  const idx = stepIndex(step)
  const canGoBack = idx > 0 && step !== 'status'

  if (!user?.id) {
    return (
      <div className="vw-overlay" role="presentation" onClick={() => onClose?.()}>
        <style>{vwCss}</style>
        <div className="vw-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
          <header className="vw-header">
            <div className="vw-brand">
              <div className="vw-brand-mark" aria-hidden="true">✓</div>
              <div>
                <h2 id={titleId} className="vw-title">Get verified</h2>
                <p className="vw-sub">Sign in required</p>
              </div>
            </div>
            <button type="button" className="vw-close" onClick={() => onClose?.()} aria-label="Close">×</button>
          </header>
          <div className="vw-body">
            <div className="vw-alert" role="alert">You must be signed in to get verified.</div>
          </div>
          <footer className="vw-footer">
            <div className="vw-footer-right">
              <button type="button" className="vw-btn-primary" onClick={() => onClose?.()}>Close</button>
            </div>
          </footer>
        </div>
      </div>
    )
  }

  return (
    <div
      className="vw-overlay"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy && !uploadBusy) onClose?.()
      }}
    >
      <style>{vwCss}</style>
      <div
        ref={dialogRef}
        className="vw-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
      >
        {/* Header */}
        <header className="vw-header">
          <div>
            <h2 id={titleId} className="vw-title">{shopName ? `Verify ${shopName}` : 'Seller verification'}</h2>
            <p id={descId} className="vw-sub">Review takes about {reviewTime}</p>
          </div>
          <div className="vw-header-right">
            {(saving || saveFlash) && (
              <span className="vw-save-pill" aria-live="polite">
                {saving ? 'Saving…' : saveFlash}
              </span>
            )}
            <button
              type="button"
              className="vw-close"
              onClick={onClose}
              aria-label="Close verification wizard"
              disabled={busy}
            >
              ×
            </button>
          </div>
        </header>

        {/* Progress */}
        <div className="vw-progress" aria-hidden="true">
          <div className="vw-progress-bar" style={{ width: `${progressPct}%` }} />
        </div>

        {/* Stepper */}
        <nav className="vw-stepper" aria-label="Verification steps">
          <ol className="vw-steps">
            {WIZARD_STEPS.map((s, i) => {
              const done = i < idx
              const current = s.id === step
              return (
                <li
                  key={s.id}
                  className={`vw-step${done ? ' is-done' : ''}${current ? ' is-current' : ''}`}
                >
                  <button
                    type="button"
                    className="vw-step-btn"
                    onClick={() => {
                      if (done || current) goTo(s.id)
                    }}
                    disabled={!done && !current}
                    aria-current={current ? 'step' : undefined}
                    aria-label={`${s.label}${done ? ', completed' : current ? ', current' : ''}`}
                  >
                    <span className="vw-step-dot" aria-hidden="true">
                      {done ? '✓' : i + 1}
                    </span>
                    <span className="vw-step-label">{s.short}</span>
                  </button>
                </li>
              )
            })}
          </ol>
        </nav>

        {/* Body */}
        <div className="vw-body">
          {boot ? (
            <div className="vw-loading" role="status" aria-live="polite">
              <div className="vw-spinner" aria-hidden="true" />
              <p>Loading verification wizard…</p>
            </div>
          ) : (
            <>
              {error && (
                <div className="vw-alert" role="alert">
                  {error}
                </div>
              )}
              {!enabled && step !== 'status' && (
                <div className="vw-alert is-warn" role="status">
                  Verification is temporarily disabled by administrators.
                </div>
              )}

              {needsMoreInfo && step !== 'status' && (
                <div className="vw-alert is-action" role="status">
                  <strong>Your verification needs more information</strong>
                  <p style={{ margin: '6px 0 0' }}>
                    {request.additional_info_message || 'Please update the items below and resubmit.'}
                  </p>
                  {deadlineAt && deadlineStatus && (
                    <p style={{
                      margin: '4px 0 0',
                      fontSize: 12,
                      fontWeight: 700,
                      color: deadlineStatus.color,
                      padding: deadlineStatus.bg ? '4px 8px' : 0,
                      background: deadlineStatus.bg || 'transparent',
                      borderRadius: deadlineStatus.bg ? 6 : 0,
                      display: 'inline-block',
                    }}>
                      {deadlineStatus.status === 'expired' && '⚠ '}
                      {deadlineStatus.message}
                      {deadlineStatus.status === 'expired' && ' — your request may be auto-expired'}
                    </p>
                  )}
                  {request.reviewed_at && (
                    <p className="vw-fine" style={{ marginTop: 4, color: '#9a3412' }}>
                      Requested {new Date(request.reviewed_at || request.updated_at).toLocaleString()}
                    </p>
                  )}
                </div>
              )}

              {step === 'welcome' && (
                <section className="vw-panel" aria-labelledby="vw-welcome-h">
                  <h3 id="vw-welcome-h" className="vw-h">{shopName ? `Verify ${shopName}` : 'Get your verified badge'}</h3>
                  {!enabled ? (
                    <div className="vw-alert is-warn" role="status">
                      Verification services are temporarily unavailable.
                    </div>
                  ) : (
                    <p className="vw-lead">{shopName ? 'The badge goes on this shop only.' : 'Buyers trust verified sellers more.'}</p>
                  )}
                  <dl className="vw-facts">
                    <div><dt>Fee</dt><dd>{feeLabel}</dd></div>
                    <div><dt>Review time</dt><dd>About {reviewTime}</dd></div>
                    <div><dt>Badge valid for</dt><dd>{validityLabel}</dd></div>
                  </dl>
                  {requiredDocs.length > 0 && (
                    <>
                      <h4 className="vw-label">Have these ready</h4>
                      <ul className="vw-chips">
                        {requiredDocs.map((t) => <li key={t}>{docTypeLabel(t).replace(/\bId\b/, 'ID')}</li>)}
                      </ul>
                    </>
                  )}

                  <div className={`vw-checklist-card${profileReady ? ' is-ready' : ''}`} aria-label="Profile readiness">
                    <h4 className="vw-checklist-title">{profileReady ? '✓ Profile complete' : 'Finish your profile'}</h4>
                    <ul className="vw-check-list">
                      {(checklist.profileCheck?.items || []).map((item) => (
                        <li key={item.key} className={item.ok ? 'is-ok' : 'is-miss'}>
                          <span aria-hidden="true">{item.ok ? '✓' : '○'}</span>
                          {item.label}
                        </li>
                      ))}
                    </ul>
                    {!profileReady && (
                      <p className="vw-alert is-warn" style={{ marginBottom: 0 }}>
                        Add your name, photo, phone and city on your Profile page first.
                      </p>
                    )}
                  </div>

                  {request && isTrackingStatus(request.status) && request.status !== VERIFICATION_STATUSES.DRAFT && (
                    <div className="vw-note" style={{ marginTop: 12 }}>
                      Current request status: <strong>{statusLabel(request.status)}</strong>
                    </div>
                  )}

                </section>
              )}

              {step === 'type' && (
                <section className="vw-panel" aria-labelledby="vw-type-h">
                  <h3 id="vw-type-h" className="vw-h">How do you sell?</h3>
                  <div className="vw-type-grid" role="radiogroup" aria-label="Verification type">
                    {types.map((t) => {
                      const active = typeCode === t.code
                      const fee = formatFee(settings || undefined, t.default_fee_amount ?? feeAmount)
                      return (
                        <button
                          key={t.code}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`vw-type-card${active ? ' is-active' : ''}`}
                          onClick={() => setTypeCode(t.code)}
                        >
                          <span className="vw-type-radio" aria-hidden="true" />
                          <strong className="vw-type-name">{t.name}</strong>
                          <span className="vw-type-desc">{t.description}</span>
                          <em className="vw-type-fee">{fee}</em>
                          {Array.isArray(t.required_document_types) && t.required_document_types.length > 0 && (
                            <span className="vw-type-docs">
                              Needs: {t.required_document_types.map(docTypeLabel).join(', ').replace(/\bId\b/, 'ID')}
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </section>
              )}

              {step === 'payment' && (
                <section className="vw-panel" aria-labelledby="vw-pay-h">
                  <h3 id="vw-pay-h" className="ps-sr">Payment</h3>

                  {latestPayment?.payment_status === PAYMENT_STATUSES.CONFIRMED
                    || request?.status === VERIFICATION_STATUSES.UNDER_REVIEW
                    || request?.status === VERIFICATION_STATUSES.PAYMENT_CONFIRMED
                    || request?.status === VERIFICATION_STATUSES.APPROVED ? (
                    <div className="vw-success-box">
                      Payment {latestPayment ? paymentStatusLabel(latestPayment.payment_status) : 'recorded'}
                      {' · request: '}<strong>{statusLabel(request?.status)}</strong>
                      {latestPayment?.transaction_reference && (
                        <span className="vw-fine">Ref: {latestPayment.transaction_reference}</span>
                      )}
                      <button type="button" className="vw-linkish" onClick={() => setStep('status')}>
                        View status →
                      </button>
                    </div>
                  ) : (
                    <PaymentStep
                      methods={activePayMethods}
                      method={paymentMethod}
                      open={payOpen}
                      onOpen={(c) => { setPaymentMethod(c); setError(''); setPayOpen(true) }}
                      onBack={() => { setPayOpen(false); setError('') }}
                      feeLabel={feeLabel}
                      name={payerName}
                      onName={setPayerName}
                      amount={paidAmount}
                      onAmount={setPaidAmount}
                      transId={manualTxRef}
                      onTransId={setManualTxRef}
                    />
                  )}
                </section>
              )}

              {step === 'documents' && (
                <section className="vw-panel" aria-labelledby="vw-docs-h">
                  <h3 id="vw-docs-h" className="vw-h">
                    {needsMoreInfo ? 'Update your documents' : 'Upload documents'}
                  </h3>
                  <p className="vw-lead">
                    {needsMoreInfo
                      ? 'Add missing files or replace unclear ones.'
                      : requireDocs ? 'Clear photos or PDFs. Your files are private.' : 'Optional for now.'}
                  </p>

                  {rejectedDocs.length > 0 && (
                    <div className="vw-alert is-action" role="status">
                      <strong>Documents to replace</strong>
                      <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                        {rejectedDocs.map((d) => (
                          <li key={d.id}>
                            {docTypeLabel(d.doc_type)} — {d.file_name || 'file'}
                            <button
                              type="button"
                              className="vw-linkish"
                              style={{ marginLeft: 8 }}
                              onClick={() => {
                                setReplaceDocId(d.id)
                                setSelectedDocType(d.doc_type)
                                fileRef.current?.click()
                              }}
                            >
                              Replace
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <input ref={fileRef} type="file" className="vw-file" accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={handleUpload} disabled={uploadBusy || !user?.id} aria-label="Upload verification document" />
                  <ul className="vw-slots">
                    {[...new Set([...requiredDocs, ...activeDocs.map((x) => x.doc_type), 'other'])].map((t) => {
                      const files = docsByType[t] || []
                      const pick = (replaceId) => { setReplaceDocId(replaceId); setSelectedDocType(t); fileRef.current?.click() }
                      const name = t === 'other' ? 'Other document' : docTypeLabel(t).replace(/\bId\b/, 'ID')
                      return (
                        <li key={t} className={'vw-slot' + (files.length ? ' is-done' : '')}>
                          <div className="vw-slot-head">
                            <span className="vw-slot-mark" aria-hidden="true">{files.length ? '✓' : '+'}</span>
                            <div className="vw-slot-name">
                              <strong>{name}</strong>
                              <span>{files.length ? 'Uploaded' : requiredDocs.includes(t) && requireDocs ? 'Required' : 'Optional'}</span>
                            </div>
                            <button type="button" className="vw-slot-btn" disabled={uploadBusy} onClick={() => pick(null)}>
                              {uploadBusy && selectedDocType === t ? 'Uploading…' : files.length ? (needsMoreInfo ? 'Replace' : 'Add') : 'Upload'}
                            </button>
                          </div>
                          {files.map((x) => (
                            <div key={x.id} className="vw-slot-file">
                              <span>{x.file_name || x.storage_path}</span>
                              {needsMoreInfo && <button type="button" className="vw-linkish" disabled={uploadBusy} onClick={() => pick(x.id)}>Replace</button>}
                              <button type="button" className="vw-doc-remove" disabled={uploadBusy} onClick={() => handleRemoveDoc(x)}>Remove</button>
                            </div>
                          ))}
                        </li>
                      )
                    })}
                  </ul>
                  <p className="vw-fine">JPG, PNG, WebP or PDF, up to 10 MB</p>
                </section>
              )}

              {step === 'review' && (
                <section className="vw-panel" aria-labelledby="vw-review-h">
                  <h3 id="vw-review-h" className="vw-h">Review</h3>
                  <ul className="vw-summary-check" aria-label="Verification summary">
                    {checklist.sections.map((sec) => (
                      <li key={sec.id} className={sec.ok ? 'is-ok' : 'is-miss'}>
                        <div className="vw-summary-main">
                          <span className="vw-summary-mark" aria-hidden="true">{sec.ok ? '✓' : '!'}</span>
                          <div>
                            <strong>{sec.label}</strong>
                            <em>{sec.ok ? (sec.detail || 'Complete') : (sec.detail || 'Incomplete')}</em>
                            {!sec.ok && sec.missingList?.length > 0 && (
                              <span className="vw-fine" style={{ display: 'block', color: '#b45309' }}>
                                Required: {sec.missingList.join(', ')}
                              </span>
                            )}
                          </div>
                        </div>
                        {sec.editStep ? (
                          <button
                            type="button"
                            className="vw-linkish"
                            onClick={() => goTo(sec.editStep)}
                          >
                            Edit
                          </button>
                        ) : (
                          !sec.ok && sec.editHint && (
                            <span className="vw-fine">{sec.editHint}</span>
                          )
                        )}
                      </li>
                    ))}
                  </ul>

                  <dl className="vw-summary">
                    <div><dt>Type</dt><dd>{selectedType?.name || typeCode}</dd></div>
                    {shopName && <div><dt>Shop</dt><dd>{shopName}</dd></div>}
                    <div><dt>Fee</dt><dd>{feeLabel}</dd></div>
                    <div><dt>Payment method</dt><dd>{docTypeLabel(paymentMethod)}</dd></div>
                    <div>
                      <dt>Documents</dt>
                      <dd>
                        {docs.length} file{docs.length === 1 ? '' : 's'}
                        {missingDocs.length ? ` · missing ${missingDocs.length}` : ' · complete'}
                      </dd>
                    </div>
                  </dl>

                  {checklist.blockers.length > 0 && (
                    <div className="vw-alert is-warn" role="status">
                      <strong>Before you can submit</strong>
                      <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                        {checklist.blockers.map((b) => (
                          <li key={b}>{b}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <label className="vw-check">
                    <input
                      type="checkbox"
                      checked={agreed}
                      onChange={(e) => setAgreed(e.target.checked)}
                    />
                    <span>These details and documents are accurate and mine.</span>
                  </label>
                  <label className="vw-notes">
                    <span>Note to reviewers (optional)</span>
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      rows={3}
                      placeholder=""
                      maxLength={500}
                    />
                  </label>
                </section>
              )}

              {step === 'submit' && (
                <section className="vw-panel" aria-labelledby="vw-submit-h">
                  <h3 id="vw-submit-h" className="vw-h">
                    {isResubmitFlow ? 'Resubmit verification' : 'Submit for review'}
                  </h3>
                  <p className="vw-lead">
                    {isResubmitFlow ? 'Send your changes back for review.' : 'Your badge appears once an admin approves.'}
                  </p>
                  {!checklist.ok && (
                    <p className="vw-alert is-warn">
                      {checklist.primaryMessage || 'Complete all items before submitting.'}
                    </p>
                  )}
                </section>
              )}

              {step === 'status' && (
                <section className="vw-panel" aria-labelledby="vw-status-h">
                  <h3 id="vw-status-h" className="vw-h">Your application</h3>
                  {!request ? (
                    <p className="vw-lead">No verification request found yet.</p>
                  ) : (
                    <>
                      <div
                        className={`vw-status-hero is-${displayStatus || request.status}`}
                        style={needsMoreInfo ? { background: '#ffedd5', borderColor: '#fdba74' } : (
                          paymentConfirmed && !['rejected', 'approved'].includes(request?.status) ? { background: '#eff6ff', borderColor: '#93c5fd' } : undefined
                        )}
                      >
                        <strong style={needsMoreInfo ? { color: '#c2410c' } : (
                          paymentConfirmed && !needsMoreInfo && !['rejected', 'approved'].includes(request?.status) ? { color: '#1d4ed8' } : undefined
                        )}>
                          {needsMoreInfo
                            ? 'Additional information required'
                            : (statusMeta.label || statusLabel(displayStatus || request.status))}
                        </strong>
                        <span>
                          {needsMoreInfo
                            ? 'Your verification needs more information. Update the missing items and resubmit.'
                            : displayStatus === VERIFICATION_STATUSES.DRAFT
                              ? 'Finish payment and documents, then submit.'
                              : displayStatus === VERIFICATION_STATUSES.APPROVED
                                ? 'Your badge is active.'
                                : displayStatus === VERIFICATION_STATUSES.REJECTED
                                  ? (request.rejection_reason ? 'Reason: ' + request.rejection_reason : 'Your application was not approved.')
                                  : displayStatus === VERIFICATION_STATUSES.ADDITIONAL_INFO_REQUIRED
                                    ? 'Your verification needs more information. Update the missing items and resubmit.'
                                    : paymentConfirmed
                                      || displayStatus === VERIFICATION_STATUSES.UNDER_REVIEW
                                      || displayStatus === VERIFICATION_STATUSES.PAYMENT_CONFIRMED
                                      || displayStatus === VERIFICATION_STATUSES.SUBMITTED
                                      || displayStatus === 'pending'
                                      ? `Under review. This takes about ${reviewTime}.`
                                      : displayStatus === VERIFICATION_STATUSES.PAYMENT_PENDING
                                        ? (paymentCheck.awaiting
                                          ? 'We’re confirming your payment. No need to pay again.'
                                          : 'Complete payment to continue.')
                                        : `Review takes about ${reviewTime} after payment.`}
                        </span>
                      </div>

                      {needsMoreInfo && (
                        <div className="vw-alert is-action" role="alert" style={{ marginTop: 4 }}>
                          <strong>Your verification needs more information</strong>
                          <p style={{ margin: '8px 0 0', fontSize: '0.88rem', lineHeight: 1.45 }}>
                            {request.additional_info_message
                              || request.admin_note
                              || 'Please upload clearer documents or complete the missing items.'}
                          </p>
                          {deadlineAt && deadlineStatus && (
                            <p style={{
                              margin: '6px 0 0',
                              fontSize: 12,
                              fontWeight: 700,
                              color: deadlineStatus.color,
                              padding: deadlineStatus.bg ? '6px 10px' : 0,
                              background: deadlineStatus.bg || 'transparent',
                              borderRadius: deadlineStatus.bg ? 8 : 0,
                              display: 'inline-block',
                            }}>
                              {deadlineStatus.status === 'expired' && '⚠ '}
                              {deadlineStatus.message}
                              {deadlineStatus.status === 'expired' && ' — submit quickly to avoid auto-expiry'}
                            </p>
                          )}
                          <p className="vw-fine" style={{ marginTop: 8, color: '#9a3412' }}>
                            Requested{' '}
                            {new Date(request.reviewed_at || request.updated_at || request.created_at).toLocaleString()}
                          </p>

                          {issues.length > 0 && (
                            <div style={{ marginTop: 12 }}>
                              <strong style={{ fontSize: 12 }}>
                                Items to fix ({openIssues.length} open)
                              </strong>
                              <ul style={{ listStyle: 'none', margin: '6px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {issues.map((issue) => (
                                  <li
                                    key={issue.id}
                                    style={{
                                      border: '1px solid #fdba74',
                                      borderRadius: 10,
                                      background: '#fff8f2',
                                      padding: '8px 10px',
                                    }}
                                  >
                                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                                      <strong style={{ fontSize: 13 }}>{issue.label || issue.category_code}</strong>
                                      <span style={issueChipStyle(issue.status)}>
                                        {issue.status === 'needs_recheck' ? 'Awaiting recheck' : issue.status}
                                      </span>
                                    </div>
                                    {issue.suggested_fix && (
                                      <p style={{ margin: '6px 0 0', fontSize: 12, color: '#7c3a07' }}>
                                        <em>What's wrong:</em> {issue.suggested_fix}
                                      </p>
                                    )}
                                    {issue.next_action && (
                                      <p style={{ margin: '4px 0 0', fontSize: 12, color: '#1f2937' }}>
                                        <em>What to do:</em> {issue.next_action}
                                      </p>
                                    )}
                                    {issue.note && (
                                      <p style={{ margin: '4px 0 0', fontSize: 12, color: '#6b7280' }}>
                                        Note: {issue.note}
                                      </p>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {(missingDocs.length > 0 || rejectedDocs.length > 0) && (
                            <div style={{ marginTop: 10 }}>
                              <strong style={{ fontSize: 12 }}>Missing / update items</strong>
                              <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13 }}>
                                {missingDocs.map((t) => (
                                  <li key={t}>{docTypeLabel(t)} (required)</li>
                                ))}
                                {rejectedDocs.map((d) => (
                                  <li key={d.id}>{docTypeLabel(d.doc_type)} — replace this file</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {paymentConfirmed && (
                            <p style={{ margin: '8px 0 0', fontSize: 13, color: '#1a7a4a', fontWeight: 700 }}>
                              ✓ Payment already confirmed — only documents/info still needed
                            </p>
                          )}
                          {!paymentConfirmed && !paymentSatisfied && (
                            <p style={{ margin: '8px 0 0', fontSize: 13 }}>Payment still needs to be completed or confirmed.</p>
                          )}
                          {!profileReady && (
                            <p style={{ margin: '8px 0 0', fontSize: 13 }}>Complete your seller profile (name, photo, phone, city).</p>
                          )}
                        </div>
                      )}

                      {(latestPayment || paymentConfirmed) && (
                        <p className="vw-fine">
                          Payment:{' '}
                          <strong style={{ color: paymentConfirmed ? '#1a7a4a' : undefined }}>
                            {paymentConfirmed
                              ? 'Confirmed'
                              : paymentStatusLabel(latestPayment?.payment_status || 'pending')}
                          </strong>
                          {(latestPayment?.transaction_reference || request.payment_ref)
                            ? ` · Ref ${latestPayment?.transaction_reference || request.payment_ref}`
                            : ''}
                        </p>
                      )}

                      {!['rejected', 'approved'].includes(request.status) && (
                        <ol className="vw-track" aria-label="Progress">
                          {[
                            ['Documents', (!requireDocs || missingDocs.length === 0), (!requireDocs || missingDocs.length === 0) ? 'Received' : 'Missing'],
                            ['Payment', paymentConfirmed, paymentConfirmed ? 'Confirmed' : paymentCheck.awaiting ? 'Being checked' : 'Not paid'],
                            ['Review', false, request.status === 'under_review' ? 'In progress' : 'Not started'],
                          ].map(([name, done, note]) => (
                            <li key={name} className={done ? 'is-done' : ''}>
                              <i aria-hidden="true">{done ? '✓' : ''}</i><strong>{name}</strong><span>{note}</span>
                            </li>
                          ))}
                        </ol>
                      )}
                      <div className="vw-report">
                        {reportState === 'sent' ? (
                          <p className="vw-fine" role="status">Report sent. Our team will check it.</p>
                        ) : reportState ? (
                          <>
                            <textarea className="vw-input" rows={3} maxLength={500} value={reportText}
                              aria-label="Describe the problem" placeholder="What is wrong?"
                              onChange={(e) => setReportText(e.target.value)} />
                            {reportState === 'failed' && <p className="vw-fine" role="alert">Could not send. Try again in a minute.</p>}
                            <button type="button" className="vw-btn-secondary" disabled={!reportText.trim()} onClick={sendReport}>Send report</button>
                          </>
                        ) : (
                          <button type="button" className="vw-linkish" onClick={() => setReportState('open')}>Report a problem</button>
                        )}
                      </div>
                      <details className="vw-activity">
                      <summary>Activity</summary>
                      <ol className="vw-timeline" aria-label="Verification activity history">
                        {(timelineEvents.length > 0
                          ? timelineEvents.map((ev) => ({
                              k: ev.id,
                              label: formatSellerTimelineLabel(ev),
                              at: ev.created_at,
                              on: true,
                              note: ev.note,
                              actor: ev.actor_id === user?.id ? 'You' : (ev.actor_id ? 'Admin / system' : 'System'),
                            }))
                          : [
                              { k: 'created', label: 'Application created', at: request.created_at, on: true },
                              {
                                k: 'pay',
                                label: paymentConfirmed ? 'Payment confirmed' : 'Payment',
                                at: request.payment_confirmed_at || latestPayment?.confirmed_at || latestPayment?.payment_date,
                                on: paymentConfirmed || !!request.payment_confirmed_at || [
                                  VERIFICATION_STATUSES.UNDER_REVIEW,
                                  VERIFICATION_STATUSES.APPROVED,
                                  VERIFICATION_STATUSES.PAYMENT_CONFIRMED,
                                  VERIFICATION_STATUSES.ADDITIONAL_INFO_REQUIRED,
                                ].includes(request.status),
                              },
                              { k: 'sub', label: 'Submitted', at: request.submitted_at, on: !!request.submitted_at },
                              {
                                k: 'rev',
                                label: needsMoreInfo ? 'Additional information required' : 'Under review',
                                at: request.under_review_at || (needsMoreInfo ? request.reviewed_at : null),
                                on: needsMoreInfo || [
                                  VERIFICATION_STATUSES.UNDER_REVIEW,
                                  VERIFICATION_STATUSES.APPROVED,
                                  VERIFICATION_STATUSES.REJECTED,
                                  VERIFICATION_STATUSES.ADDITIONAL_INFO_REQUIRED,
                                ].includes(request.status) || (paymentConfirmed && request.status !== VERIFICATION_STATUSES.DRAFT),
                              },
                              { k: 'done', label: request.status === VERIFICATION_STATUSES.REJECTED ? 'Rejected' : 'Approved', at: request.reviewed_at, on: [VERIFICATION_STATUSES.APPROVED, VERIFICATION_STATUSES.REJECTED].includes(request.status) },
                            ]
                        ).filter((ev, i, all) => i === 0 || ev.label !== all[i - 1].label).map((ev) => (
                          <li key={ev.k} className={ev.on ? 'is-on' : ''}>
                            <span className="vw-tl-dot" aria-hidden="true" />
                            <div>
                              <strong>{ev.label}</strong>
                              <em>
                                {ev.at ? new Date(ev.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '—'}
                              </em>
                              {ev.note && ev.note !== ev.label && ev.note !== 'created' && ev.note !== 'resubmitted' && (
                                <span className="vw-fine" style={{ display: 'block', marginTop: 2 }}>{ev.note}</span>
                              )}
                            </div>
                          </li>
                        ))}
                      </ol>
                      </details>
                    </>
                  )}
                </section>
              )}
            </>
          )}
        </div>

        {/* Footer actions */}
        {!boot && (
          <footer className="vw-footer">
            <div className="vw-footer-left">
              {canGoBack && (
                <button type="button" className="vw-btn-ghost" onClick={prevStep} disabled={busy || uploadBusy}>
                  ← Back
                </button>
              )}
            </div>
            <div className="vw-footer-right">
              {step === 'welcome' && (
                <button
                  type="button"
                  className="vw-btn-primary"
                  onClick={nextStep}
                  disabled={!enabled || !profileReady}
                >
                  {profileReady ? 'Get started →' : 'Complete profile first'}
                </button>
              )}
              {step === 'type' && (
                <button type="button" className="vw-btn-primary" onClick={nextStep} disabled={!typeCode}>
                  Continue →
                </button>
              )}
              {step === 'payment' && payOpen && !(
                latestPayment?.payment_status === PAYMENT_STATUSES.CONFIRMED
                || latestPayment?.payment_status === PAYMENT_STATUSES.AWAITING_CONFIRMATION
                || request?.status === VERIFICATION_STATUSES.UNDER_REVIEW
                || request?.status === VERIFICATION_STATUSES.PAYMENT_CONFIRMED
                || request?.status === VERIFICATION_STATUSES.APPROVED
                || paymentSatisfied
              ) && (
                <>
                  <button type="button" className="vw-btn-primary" onClick={handlePay} disabled={busy || !enabled || !profileReady}>
                    {busy
                      ? (isGatewayPay ? 'Redirecting…' : 'Submitting…')
                      : (isGatewayPay ? `Pay ${feeLabel} →` : 'Submit for verification')}
                  </button>
                </>
              )}
              {step === 'payment' && (
                latestPayment?.payment_status === PAYMENT_STATUSES.CONFIRMED
                || latestPayment?.payment_status === PAYMENT_STATUSES.AWAITING_CONFIRMATION
                || request?.status === VERIFICATION_STATUSES.UNDER_REVIEW
                || request?.status === VERIFICATION_STATUSES.PAYMENT_CONFIRMED
                || request?.status === VERIFICATION_STATUSES.APPROVED
                || paymentSatisfied
              ) && (
                <button type="button" className="vw-btn-primary" onClick={nextStep}>
                  Continue →
                </button>
              )}
              {step === 'documents' && (
                <button
                  type="button"
                  className="vw-btn-primary"
                  onClick={paymentCheck.awaiting && !needsMoreInfo ? () => setStep('status') : nextStep}
                  disabled={uploadBusy || (requireDocs && missingDocs.length > 0)}
                >
                  {requireDocs && missingDocs.length > 0
                    ? `Upload ${missingDocs.length} more…`
                    : paymentCheck.awaiting && !needsMoreInfo ? 'Done' : 'Continue →'}
                </button>
              )}
              {step === 'review' && (
                <button
                  type="button"
                  className="vw-btn-primary"
                  onClick={nextStep}
                  disabled={!agreed || checklist.sections.some((s) => !s.ok)}
                >
                  Continue to submit →
                </button>
              )}
              {step === 'submit' && (
                <button
                  type="button"
                  className="vw-btn-primary"
                  onClick={handleSubmit}
                  disabled={busy || submitting || !checklist.ok}
                >
                  {busy || submitting
                    ? (isResubmitFlow ? 'Resubmitting…' : 'Submitting…')
                    : (isResubmitFlow ? 'Resubmit verification' : 'Submit verification')}
                </button>
              )}
              {step === 'status' && (
                <>
                  {request?.status === 'rejected' && (
                    <button type="button" className="vw-btn-primary" onClick={applyAgain}>Apply again</button>
                  )}
                  {(
                    needsMoreInfo
                    || [
                      VERIFICATION_STATUSES.DRAFT,
                      VERIFICATION_STATUSES.PAYMENT_PENDING,
                      VERIFICATION_STATUSES.ADDITIONAL_INFO_REQUIRED,
                    ].includes(request?.status)
                  ) && !(paymentCheck.awaiting && !needsMoreInfo && (!requireDocs || missingDocs.length === 0)) && !(paymentConfirmed && !needsMoreInfo && request?.status === VERIFICATION_STATUSES.PAYMENT_PENDING && !request?.additional_info_message) && (
                    <button
                      type="button"
                      className="vw-btn-primary"
                      onClick={paymentCheck.awaiting && !needsMoreInfo ? () => setStep('documents') : continueAdditionalInfo}
                    >
                      {needsMoreInfo || paymentCheck.awaiting ? 'Upload documents' : 'Continue application'}
                    </button>
                  )}
                  {paymentConfirmed && !needsMoreInfo && !['rejected', 'approved'].includes(request?.status) && (
                    <button
                      type="button"
                      className="vw-btn-primary"
                      onClick={() => setStep('documents')}
                    >
                      View / add documents
                    </button>
                  )}
                  <button
                    type="button"
                    className="vw-btn-secondary"
                    onClick={() => {
                      onSuccess?.()
                      onClose?.()
                    }}
                  >
                    Done
                  </button>
                </>
              )}
            </div>
          </footer>
        )}
      </div>
    </div>
  )
}

const vwCss = `
  .vw-overlay {
    position: fixed; inset: 0; z-index: 1200;
    background: rgba(15, 20, 16, 0.55);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    display: flex; align-items: center; justify-content: center;
    padding: 12px;
    animation: vw-fade 180ms ease both;
  }
  @keyframes vw-fade { from { opacity: 0 } to { opacity: 1 } }
  .vw-dialog {
    width: min(720px, 100%);
    max-height: min(920px, calc(100vh - 24px));
    background: #fff;
    border-radius: 22px;
    box-shadow: 0 24px 64px rgba(15, 20, 16, 0.22);
    display: flex; flex-direction: column;
    overflow: hidden;
    border: 1px solid rgba(15, 23, 42, 0.06);
    animation: vw-up 260ms cubic-bezier(.22,1,.36,1) both;
    font-family: 'DM Sans', system-ui, sans-serif;
    color: #0f1410;
  }
  @keyframes vw-up { from { opacity: 0; transform: translateY(12px) scale(.98) } to { opacity: 1; transform: none } }
  .vw-header {
    display: flex; align-items: center; justify-content: space-between;
    gap: 12px; padding: 16px 18px 12px;
  }
  .vw-brand { display: flex; align-items: center; gap: 12px; min-width: 0; }
  .vw-brand-mark {
    width: 42px; height: 42px; border-radius: 14px;
    display: grid; place-items: center;
    background: linear-gradient(135deg, #e8f5ee, #d1fae5);
    color: #0a7a44; font-weight: 900; font-size: 1.1rem;
    border: 1px solid rgba(15, 157, 88, 0.15);
    flex-shrink: 0;
  }
  .vw-title {
    margin: 0; font-family: 'Sora', system-ui, sans-serif;
    font-size: 1.05rem; font-weight: 800; letter-spacing: -0.02em;
  }
  .vw-sub { margin: 2px 0 0; font-size: 0.75rem; color: #637068; }
  .vw-header-right { display: flex; align-items: center; gap: 8px; }
  .vw-save-pill {
    font-size: 0.68rem; font-weight: 700; color: #0a7a44;
    background: #e8f5ee; border-radius: 999px; padding: 4px 10px;
  }
  .vw-close {
    width: 36px; height: 36px; border-radius: 50%; border: none;
    background: #f1f3f2; color: #637068; font-size: 1.25rem; cursor: pointer;
    display: grid; place-items: center;
  }
  .vw-close:hover { background: #e8ece9; color: #0f1410; }
  .vw-progress { height: 3px; background: #eef1ef; }
  .vw-progress-bar {
    height: 100%;
    background: linear-gradient(90deg, #0F9D58, #16a34a);
    transition: width 280ms ease;
  }
  .vw-stepper {
    padding: 12px 12px 4px;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
  }
  .vw-steps {
    list-style: none; margin: 0; padding: 0;
    display: flex; gap: 4px; min-width: max-content;
  }
  .vw-step-btn {
    display: flex; flex-direction: column; align-items: center; gap: 4px;
    border: none; background: transparent; cursor: pointer;
    padding: 6px 8px; min-width: 56px; color: #9aafa0;
  }
  .vw-step-btn:disabled { cursor: default; opacity: 0.55; }
  .vw-step-dot {
    width: 28px; height: 28px; border-radius: 50%;
    display: grid; place-items: center;
    font-size: 0.7rem; font-weight: 800;
    background: #f1f3f2; color: #637068;
    border: 1.5px solid transparent;
  }
  .vw-step.is-current .vw-step-dot {
    background: #0F9D58; color: #fff;
    box-shadow: 0 0 0 3px rgba(15, 157, 88, 0.18);
  }
  .vw-step.is-done .vw-step-dot {
    background: #e8f5ee; color: #0a7a44; border-color: rgba(15, 157, 88, 0.25);
  }
  .vw-step.is-current .vw-step-label { color: #0a7a44; font-weight: 800; }
  .vw-step-label { font-size: 0.62rem; font-weight: 700; letter-spacing: 0.02em; }
  .vw-body {
    flex: 1; overflow: auto; padding: 8px 18px 16px;
  }
  .vw-loading {
    display: flex; flex-direction: column; align-items: center; gap: 12px;
    padding: 48px 16px; color: #637068; font-size: 0.9rem;
  }
  .vw-spinner {
    width: 32px; height: 32px; border-radius: 50%;
    border: 3px solid #e8f5ee; border-top-color: #0F9D58;
    animation: vw-spin .8s linear infinite;
  }
  @keyframes vw-spin { to { transform: rotate(360deg) } }
  .vw-panel { animation: vw-up 220ms ease both; }
  .vw-h {
    margin: 0 0 8px; font-family: 'Sora', system-ui, sans-serif;
    font-size: 1.15rem; font-weight: 800; letter-spacing: -0.02em;
  }
  .vw-lead { margin: 0 0 16px; font-size: 0.9rem; color: #637068; line-height: 1.5; }
  .vw-bullets {
    margin: 0 0 16px; padding: 0 0 0 18px;
    font-size: 0.88rem; line-height: 1.65; color: #2d3a32;
  }
  .vw-note {
    background: #f0faf4; border: 1px solid rgba(15, 157, 88, 0.15);
    border-radius: 12px; padding: 12px 14px; font-size: 0.82rem; color: #0a7a44;
  }
  .vw-alert {
    background: #fef2f2; border: 1px solid #fecaca; color: #b91c1c;
    border-radius: 12px; padding: 10px 12px; font-size: 0.82rem; margin-bottom: 12px;
  }
  .vw-alert.is-warn {
    background: #fffbeb; border-color: #fde68a; color: #b45309;
  }
  .vw-alert.is-action {
    background: #ffedd5; border-color: #fdba74; color: #9a3412;
  }
  .vw-status-hero.is-additional_info_required {
    background: #ffedd5; border-color: #fdba74;
  }
  .vw-status-hero.is-additional_info_required strong { color: #c2410c; }
  .vw-status-hero.is-draft, .vw-status-hero.is-payment_pending {
    background: #fef3c7; border-color: #fde68a;
  }
  .vw-status-hero.is-rejected { background: #fef2f2; border-color: #fecaca; }
  .vw-status-hero.is-approved { background: #e8f5ee; border-color: rgba(15,157,88,.25); }
  .vw-type-grid {
    display: grid; gap: 10px;
    grid-template-columns: 1fr;
  }
  @media (min-width: 560px) {
    .vw-type-grid { grid-template-columns: 1fr 1fr; }
  }
  .vw-type-card {
    text-align: left; border: 1.5px solid rgba(15, 23, 42, 0.08);
    background: #fafbfa; border-radius: 16px; padding: 14px;
    cursor: pointer; display: flex; flex-direction: column; gap: 6px;
    font: inherit; color: inherit; transition: border-color .15s, box-shadow .15s, transform .12s;
  }
  .vw-type-card:hover { border-color: rgba(15, 157, 88, 0.3); transform: translateY(-1px); }
  .vw-type-card.is-active {
    border-color: #0F9D58; background: #f4fbf6;
    box-shadow: 0 0 0 3px rgba(15, 157, 88, 0.12);
  }
  .vw-type-radio {
    width: 16px; height: 16px; border-radius: 50%;
    border: 2px solid #c5d0c9; margin-bottom: 2px;
  }
  .vw-type-card.is-active .vw-type-radio {
    border-color: #0F9D58; box-shadow: inset 0 0 0 4px #0F9D58;
  }
  .vw-type-name { font-size: 0.92rem; font-weight: 800; }
  .vw-type-desc { font-size: 0.78rem; color: #637068; line-height: 1.4; }
  .vw-type-fee { font-style: normal; font-weight: 800; color: #d4920a; font-size: 0.9rem; }
  .vw-type-docs { font-size: 0.7rem; color: #9aafa0; }
  .vw-pay-card {
    border-radius: 14px; border: 1px solid rgba(15, 23, 42, 0.08);
    background: #f7f9f8; padding: 12px 14px; margin-bottom: 14px;
  }
  .vw-pay-row {
    display: flex; justify-content: space-between; gap: 12px;
    padding: 8px 0; font-size: 0.88rem;
    border-bottom: 1px solid rgba(15, 23, 42, 0.05);
  }
  .vw-pay-row:last-child { border-bottom: none; }
  .vw-pay-amt { color: #0a7a44; font-size: 1.05rem; }
  .vw-fieldset { border: none; margin: 0 0 12px; padding: 0; }
  .vw-fieldset legend {
    font-size: 0.72rem; font-weight: 800; text-transform: uppercase;
    letter-spacing: .06em; color: #9aafa0; margin-bottom: 8px;
  }
  .vw-methods { display: flex; flex-wrap: wrap; gap: 8px; }
  .vw-method {
    display: inline-flex; align-items: center; gap: 8px;
    border: 1.5px solid rgba(15, 23, 42, 0.1); border-radius: 999px;
    padding: 8px 12px; font-size: 0.8rem; font-weight: 600; cursor: pointer;
    background: #fff;
  }
  .vw-method.is-on { border-color: #0F9D58; background: #e8f5ee; color: #0a7a44; }
  .vw-method input { accent-color: #0F9D58; }
  .vw-fine { font-size: 0.78rem; color: #9aafa0; line-height: 1.45; margin: 8px 0 0; }
  .vw-req-list {
    list-style: none; margin: 0 0 14px; padding: 0;
    display: flex; flex-direction: column; gap: 6px;
  }
  .vw-req-list li {
    display: flex; align-items: center; gap: 8px;
    font-size: 0.85rem; padding: 8px 10px; border-radius: 10px;
    background: #f7f9f8;
  }
  .vw-req-list li.is-ok { background: #e8f5ee; color: #0a7a44; font-weight: 600; }
  .vw-req-list li.is-miss { color: #637068; }
  .vw-upload-zone {
    border: 1.5px dashed rgba(15, 157, 88, 0.35);
    border-radius: 16px; padding: 18px; text-align: center;
    background: #f8fcf9; margin-bottom: 12px;
  }
  .vw-file { position: absolute; width: 1px; height: 1px; opacity: 0; overflow: hidden; }
  .vw-doc-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  .vw-doc-item {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 10px 12px; border-radius: 12px; background: #f7f9f8; border: 1px solid rgba(15,23,42,.06);
  }
  .vw-doc-item strong { display: block; font-size: 0.82rem; }
  .vw-doc-item span { font-size: 0.72rem; color: #9aafa0; word-break: break-all; }
  .vw-doc-remove {
    border: none; background: #fee2e2; color: #b91c1c;
    border-radius: 999px; padding: 6px 10px; font-size: 0.72rem; font-weight: 700; cursor: pointer;
  }
  .vw-summary {
    margin: 0 0 14px; display: grid; gap: 0;
    border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 14px; overflow: hidden;
  }
  .vw-summary > div {
    display: grid; grid-template-columns: 120px 1fr; gap: 8px;
    padding: 10px 14px; font-size: 0.85rem;
    border-bottom: 1px solid rgba(15, 23, 42, 0.05);
  }
  .vw-summary > div:last-child { border-bottom: none; }
  .vw-summary dt { color: #9aafa0; font-weight: 600; margin: 0; }
  .vw-summary dd { margin: 0; font-weight: 700; }
  .vw-checklist-card {
    border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 14px;
    padding: 12px 14px; background: #f7f9f8; margin: 0 0 4px;
  }
  .vw-checklist-title {
    margin: 0 0 8px; font-size: 0.78rem; font-weight: 800;
    text-transform: uppercase; letter-spacing: .04em; color: #637068;
  }
  .vw-check-list {
    list-style: none; margin: 0; padding: 0;
    display: flex; flex-direction: column; gap: 6px;
  }
  .vw-check-list li {
    display: flex; align-items: center; gap: 8px;
    font-size: 0.85rem; color: #637068;
  }
  .vw-check-list li.is-ok { color: #0a7a44; font-weight: 600; }
  .vw-check-list li.is-miss { color: #637068; }
  .vw-summary-check {
    list-style: none; margin: 0 0 14px; padding: 0;
    border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 14px; overflow: hidden;
  }
  .vw-summary-check > li {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 12px 14px; border-bottom: 1px solid rgba(15, 23, 42, 0.05);
    background: #fafbfa;
  }
  .vw-summary-check > li:last-child { border-bottom: none; }
  .vw-summary-check > li.is-ok { background: #f4fbf6; }
  .vw-summary-check > li.is-miss { background: #fffbeb; }
  .vw-summary-main { display: flex; align-items: flex-start; gap: 10px; min-width: 0; }
  .vw-summary-mark {
    width: 22px; height: 22px; border-radius: 50%;
    display: grid; place-items: center; flex-shrink: 0;
    font-size: 0.72rem; font-weight: 900;
    background: #e8f5ee; color: #0a7a44;
  }
  .vw-summary-check > li.is-miss .vw-summary-mark {
    background: #fef3c7; color: #b45309;
  }
  .vw-summary-main strong { display: block; font-size: 0.86rem; }
  .vw-summary-main em {
    font-style: normal; font-size: 0.78rem; color: #637068;
  }
  .vw-notes select.vw-input {
    appearance: auto; background: #fff;
  }
  .vw-check {
    display: flex; gap: 10px; align-items: flex-start;
    font-size: 0.85rem; line-height: 1.4; margin-bottom: 12px; cursor: pointer;
  }
  .vw-check input { margin-top: 3px; accent-color: #0F9D58; }
  .vw-notes { display: flex; flex-direction: column; gap: 6px; font-size: 0.8rem; font-weight: 600; color: #637068; }
  .vw-notes textarea, .vw-input {
    border: 1.5px solid rgba(15, 23, 42, 0.1); border-radius: 12px;
    padding: 10px 12px; font: inherit; width: 100%; box-sizing: border-box;
  }
  .vw-notes textarea { resize: vertical; min-height: 72px; }
  .vw-notes textarea:focus, .vw-input:focus {
    outline: none; border-color: rgba(15, 157, 88, 0.45); box-shadow: 0 0 0 3px rgba(15,157,88,.12);
  }
  .vw-manual-pay { margin-top: 4px; }
  .vw-submit-card {
    background: #f0faf4; border-radius: 14px; padding: 16px;
    font-size: 0.9rem; line-height: 1.5; color: #2d3a32;
  }
  .vw-status-hero {
    border-radius: 16px; padding: 16px; margin-bottom: 16px;
    background: #f7f9f8; border: 1px solid rgba(15, 23, 42, 0.08);
    display: flex; flex-direction: column; gap: 6px;
  }
  .vw-status-hero strong { font-size: 1.1rem; font-family: 'Sora', system-ui, sans-serif; }
  .vw-status-hero span { font-size: 0.85rem; color: #637068; line-height: 1.45; }
  .vw-status-hero.is-approved { background: #e8f5ee; border-color: rgba(15,157,88,.25); }
  .vw-status-hero.is-approved strong { color: #0a7a44; }
  .vw-status-hero.is-rejected { background: #fef2f2; border-color: #fecaca; }
  .vw-status-hero.is-rejected strong { color: #b91c1c; }
  .vw-status-hero.is-under_review, .vw-status-hero.is-payment_confirmed, .vw-status-hero.is-submitted {
    background: #eff6ff; border-color: #bfdbfe;
  }
  .vw-timeline { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0; }
  .vw-timeline li {
    display: flex; gap: 12px; padding: 10px 0; position: relative;
    opacity: 0.45;
  }
  .vw-timeline li.is-on { opacity: 1; }
  .vw-tl-dot {
    width: 12px; height: 12px; border-radius: 50%; margin-top: 4px;
    background: #d1d9d4; flex-shrink: 0;
  }
  .vw-timeline li.is-on .vw-tl-dot { background: #0F9D58; box-shadow: 0 0 0 3px rgba(15,157,88,.15); }
  .vw-timeline strong { display: block; font-size: 0.85rem; }
  .vw-timeline em { font-style: normal; font-size: 0.72rem; color: #9aafa0; }
  .vw-success-box {
    background: #e8f5ee; border-radius: 14px; padding: 14px;
    font-size: 0.88rem; color: #0a7a44; display: flex; flex-direction: column; gap: 8px;
  }
  .vw-linkish {
    border: none; background: none; color: #0a7a44; font-weight: 800;
    cursor: pointer; text-align: left; padding: 0; font-size: 0.85rem;
  }
  .vw-footer {
    display: flex; align-items: center; justify-content: space-between;
    gap: 10px; padding: 12px 16px 16px;
    border-top: 1px solid rgba(15, 23, 42, 0.06);
    background: #fbfcfb;
    flex-wrap: wrap;
  }
  .vw-footer-right { display: flex; gap: 8px; flex-wrap: wrap; margin-left: auto; }
  .vw-btn-primary, .vw-btn-secondary, .vw-btn-ghost {
    border-radius: 12px; padding: 11px 16px; font-size: 0.88rem; font-weight: 800;
    cursor: pointer; font-family: inherit; border: none;
    transition: transform .1s, box-shadow .15s, background .15s;
  }
  .vw-btn-primary {
    background: linear-gradient(135deg, #0F9D58, #0a7a44);
    color: #fff; box-shadow: 0 6px 16px rgba(15, 157, 88, 0.28);
  }
  .vw-btn-primary:hover:not(:disabled) { transform: translateY(-1px); }
  .vw-btn-primary:disabled { opacity: 0.55; cursor: not-allowed; box-shadow: none; }
  .vw-btn-secondary {
    background: #fff; color: #0a7a44;
    border: 1.5px solid rgba(15, 157, 88, 0.3);
  }
  .vw-btn-ghost {
    background: transparent; color: #637068;
  }
  .vw-btn-ghost:hover { color: #0f1410; background: #f1f3f2; }
  @media (max-width: 480px) {
    .vw-dialog { border-radius: 18px 18px 12px 12px; max-height: calc(100vh - 12px); }
    .vw-step-label { display: none; }
    .vw-step-btn { min-width: 40px; padding: 6px 4px; }
    .vw-summary > div { grid-template-columns: 1fr; gap: 2px; }
    .vw-footer { flex-direction: column-reverse; align-items: stretch; }
    .vw-footer-right, .vw-footer-left { width: 100%; }
    .vw-footer-right { margin-left: 0; }
    .vw-btn-primary, .vw-btn-secondary { flex: 1; }
  }

  /* 2026 frame */
  .vw-dialog { width: min(520px, 100%); border: 0; border-radius: 20px; }
  .vw-header { padding: 16px 18px; border-bottom: 1px solid #e8ede9; }
  .vw-title { font: 700 1.05rem 'DM Sans', system-ui, sans-serif; letter-spacing: 0; }
  .vw-close { background: transparent; color: #0f1410; font-size: 1.6rem; }
  .vw-stepper, .vw-progress { display: none; }
  @media (max-width: 600px) {
    .vw-overlay { padding: 0; align-items: flex-end; }
    .vw-dialog { width: 100%; max-height: 94dvh; border-radius: 20px 20px 0 0; }
  }
  .vw-overlay { z-index: 10000; } /* above the floating chat button */
  .vw-dialog .vw-footer { flex-direction: row; align-items: center; gap: 8px; padding: 10px 14px calc(10px + env(safe-area-inset-bottom, 0px)); }
  .vw-dialog .vw-footer-left { width: auto; flex: none; }
  .vw-dialog .vw-footer-right { width: auto; flex: 1; justify-content: flex-end; margin-left: 0; }
  .vw-dialog .vw-footer button { flex: none; min-height: 38px; padding: 8px 14px; font-size: 13.5px; border-radius: 9px; box-shadow: none; }
  .vw-dialog .vw-footer-right { min-width: 0; }
  .vw-dialog .vw-footer-right button { flex: 0 1 auto; min-width: 0; }
  .vw-dialog .vw-footer-left button { white-space: nowrap; padding-inline: 6px; }

  /* Modern refresh */
  .vw-dialog { border-radius: 24px; }
  .vw-header { padding: 20px 24px 14px; border-bottom: 0; }
  .vw-title { font-size: 1.2rem; letter-spacing: -0.01em; }
  .vw-close { width: 36px; height: 36px; border-radius: 50%; border: 0; background: #f1f4f2; }
  .vw-progress { display: none; }
  .vw-stepper { padding: 0 24px; border-bottom: 1px solid #edf0ee; background: none; }
  .vw-steps { display: flex; gap: 6px; }
  .vw-steps > li { flex: 1; min-width: 0; }
  .vw-step-btn { width: 100%; min-width: 0; padding: 0 0 10px; background: none; }
  .vw-step-dot { display: none; }
  .vw-step-btn::before { content: ""; display: block; width: 100%; height: 4px; margin-bottom: 6px; border-radius: 4px; background: #e6ebe8; }
  .vw-step.is-done .vw-step-btn::before, .vw-step.is-current .vw-step-btn::before { background: #0F9D58; }
  .vw-step .vw-step-label { display: block; font-size: 0.68rem; }
  .vw-panel .vw-h { font-size: 1.25rem; margin-bottom: 6px; }
  .vw-facts { display: grid; grid-template-columns: repeat(3, 1fr); margin: 0 0 16px; border: 1px solid #e6ebe8; border-radius: 16px; }
  .vw-facts > div { padding: 12px; }
  .vw-facts > div + div { border-left: 1px solid #e6ebe8; }
  .vw-facts dt { font-size: 0.72rem; color: #637068; }
  .vw-facts dd { margin: 4px 0 0; font-size: 0.9rem; font-weight: 700; }
  .vw-checklist-card, .vw-submit-card { border: 0; border-radius: 16px; background: #f6f8f7; }
  .vw-type-card { border-radius: 16px; padding: 16px; }
  .vw-type-card.is-active { border-color: #0F9D58; box-shadow: 0 0 0 1px #0F9D58; background: #f2faf5; }
  .vw-upload-zone { border: 1.5px dashed #b9cfc2; border-radius: 16px; background: #fafcfb; padding: 24px; text-align: center; }
  .vw-doc-item, .vw-summary-check li { border-radius: 14px; }
  .vw-status-hero { border-radius: 18px; padding: 18px 20px; }
  .vw-timeline li { position: relative; opacity: 1; padding-bottom: 16px; }
  .vw-timeline li:not(:last-child)::after { content: ""; position: absolute; left: 4px; top: 18px; bottom: -2px; width: 2px; background: #e1ebe5; }
  .vw-footer { padding: 14px 24px calc(14px + env(safe-area-inset-bottom, 0px)); }
  .vw-btn-primary, .vw-btn-secondary, .vw-btn-ghost { min-height: 46px; border-radius: 14px; }
  @media (max-width: 480px) {
    .vw-header, .vw-stepper, .vw-footer { padding-left: 16px; padding-right: 16px; }
    .vw-overlay { padding: 0; align-items: flex-end; }
    .vw-dialog { border-radius: 24px 24px 0 0; }
    .vw-step .vw-step-label { display: none; }
    .vw-footer-right > button { flex: 1; }
  }

  .vw-facts { display: block; background: #f6f8f7; border: 0; padding: 4px 16px; }
  .vw-facts > div { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; padding: 14px 0; }
  .vw-facts > div + div { border-left: 0; border-top: 1px solid #e6ebe8; }
  .vw-facts dt { font-size: 0.85rem; }
  .vw-facts dd { margin: 0; text-align: right; font-size: 0.95rem; }
  .vw-label { margin: 0 0 8px; font-size: 0.85rem; }
  .vw-chips { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 16px; padding: 0; list-style: none; }
  .vw-chips li { padding: 8px 12px; border: 1px solid #dfe7e2; border-radius: 999px; font-size: 0.8rem; font-weight: 600; }
  .vw-checklist-card.is-ready { background: #e8f5ee; color: #0a7a44; padding: 14px 16px; }
  .vw-checklist-card.is-ready .vw-checklist-title { margin: 0; text-transform: none; color: inherit; font-size: 0.9rem; }
  .vw-checklist-card.is-ready .vw-check-list { display: none; }
  @media (max-width: 480px) {
    .vw-footer-right, .vw-footer-right > .vw-btn-primary { width: 100%; justify-content: center; }
  }

  /* type cards */
  .vw-type-card { display: grid; grid-template-columns: 20px 1fr; column-gap: 12px; row-gap: 4px; align-content: start; text-align: left; padding: 16px; border-width: 1px; }
  .vw-type-card > * { grid-column: 2; margin: 0; }
  .vw-type-card > .vw-type-radio { grid-column: 1; grid-row: 1; align-self: center; margin: 0; }
  .vw-type-name { font-size: 1rem; }
  .vw-type-desc { font-size: 0.82rem; line-height: 1.45; }
  .vw-type-fee { font-style: normal; font-weight: 800; font-size: 0.95rem; color: #0f1410; margin-top: 4px; }
  .vw-type-docs { display: block; margin-top: 8px; padding-top: 10px; border-top: 1px solid #e6ebe8; font-size: 0.78rem; color: #3f5247; }
  .vw-type-card.is-active .vw-type-docs { display: block; margin-top: 8px; padding-top: 10px; border-top: 1px solid #d5eadd; font-size: 0.78rem; color: #3f5247; }

  /* footer buttons */
  .vw-footer { flex-direction: row; align-items: center; gap: 10px; background: #fff; border-top: 1px solid #edf0ee; }
  .vw-footer-left { width: auto; flex: none; }
  .vw-footer-left:empty { display: none; }
  .vw-footer-right { flex: 1; width: auto; margin-left: 0; justify-content: flex-end; }
  .vw-footer .vw-btn-primary, .vw-footer .vw-btn-secondary, .vw-footer .vw-btn-ghost { min-height: 52px; border-radius: 16px; font-size: 0.95rem; }
  .vw-footer .vw-btn-ghost { border: 1.5px solid #dfe7e2; background: #fff; color: #0f1410; padding: 0 18px; }
  .vw-footer .vw-btn-primary:active:not(:disabled), .vw-footer .vw-btn-ghost:active:not(:disabled) { transform: scale(.98); }
  @media (max-width: 480px) {
    .vw-footer-right > button { flex: 1; }
    .vw-footer .vw-btn-ghost { width: 52px; padding: 0 !important; font-size: 0 !important; overflow: hidden; display: inline-flex; align-items: center; justify-content: center; }
    .vw-footer .vw-btn-ghost::before { content: "←"; font-size: 1.25rem !important; line-height: 1; }
  }

  /* document slots */
  .vw-file { display: none; }
  .vw-slots { list-style: none; margin: 0 0 10px; padding: 0; display: grid; gap: 10px; }
  .vw-slot { border: 1.5px dashed #cfdcd4; border-radius: 16px; padding: 14px; }
  .vw-slot.is-done { border-style: solid; background: #f6faf8; }
  .vw-slot-head { display: flex; align-items: center; gap: 12px; }
  .vw-slot-mark { flex: none; width: 36px; height: 36px; border-radius: 12px; display: grid; place-items: center; background: #f1f4f2; font-weight: 800; }
  .vw-slot.is-done .vw-slot-mark { background: #0F9D58; color: #fff; }
  .vw-slot-name { flex: 1; min-width: 0; }
  .vw-slot-name strong { display: block; font-size: 0.9rem; }
  .vw-slot-name span { font-size: 0.75rem; color: #637068; }
  .vw-slot-btn { flex: none; min-height: 40px; padding: 0 14px; border: 0; border-radius: 12px; background: #e8f5ee; color: #0a7a44; font-weight: 700; cursor: pointer; }
  .vw-slot-btn:disabled { opacity: .5; }
  .vw-slot-file { display: flex; align-items: center; gap: 10px; margin-top: 10px; padding-top: 10px; border-top: 1px solid #e1ebe5; font-size: 0.78rem; }
  .vw-slot-file span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  /* fit screen */
  .vw-body { overflow-x: hidden; }
  .vw-panel, .vw-slot, .vw-slot-head, .vw-slot-file { min-width: 0; }
  .vw-slots { grid-template-columns: minmax(0, 1fr); }
  .vw-slot-name strong { overflow-wrap: anywhere; }

  /* status screen */
  .vw-footer-right > button { flex: 1 1 140px; justify-content: center; }
  .vw-status-hero.is-rejected { background: #fef2f2; border-color: #fecaca; }
  .vw-status-hero.is-rejected strong { color: #b42318; }

  .vw-report { display: grid; gap: 8px; justify-items: start; margin-top: 8px; }
  .vw-report textarea { width: 100%; box-sizing: border-box; }

  /* progress */
  .vw-track { list-style: none; margin: 12px 0; padding: 4px 14px; border: 1px solid #e6ebe8; border-radius: 16px; }
  .vw-track li { display: flex; align-items: center; gap: 10px; padding: 12px 0; font-size: 0.88rem; }
  .vw-track li + li { border-top: 1px solid #edf0ee; }
  .vw-track i { width: 22px; height: 22px; border-radius: 50%; border: 2px solid #cfdcd4; display: grid; place-items: center; font-style: normal; font-size: 0.75rem; }
  .vw-track li.is-done i { background: #0F9D58; border-color: #0F9D58; color: #fff; }
  .vw-track strong { flex: 1; }
  .vw-track span { color: #637068; font-size: 0.78rem; }
  .vw-activity { margin-top: 14px; border-top: 1px solid #edf0ee; }
  .vw-activity summary { padding: 14px 0; font-weight: 700; cursor: pointer; }
  .vw-timeline li:not(:last-child)::after { left: 5px; top: 28px; }
  .vw-footer-right > button { flex: 1 1 100%; }
`
