/**
 * One reading of a call-log message, shared by the thread card and the chat list.
 *
 * New rows are written by the caller and carry media_meta.caller_id.
 * Older rows do not: missed rows came from the caller, declined rows from the
 * person who declined, and ended rows from whoever hung up (direction unknown).
 */
export function describeCall(msg, myId) {
  const status = msg.call_status
  const video = msg.call_type === 'video'
  const noun = video ? 'video call' : 'voice call'
  const Noun = video ? 'Video call' : 'Voice call'
  const mine = msg.from_user === myId
  const callerId = msg.media_meta?.caller_id

  let outgoing = null
  if (callerId) outgoing = callerId === myId
  else if (status === 'missed') outgoing = mine
  else if (status === 'declined') outgoing = !mine

  if (status === 'missed') {
    return outgoing
      ? { video, outgoing, tone: 'warn', title: Noun, detail: 'No answer', hint: 'Call again' }
      : { video, outgoing, tone: 'danger', title: `Missed ${noun}`, detail: 'Tap to call back' }
  }
  if (status === 'declined') {
    return outgoing
      ? { video, outgoing, tone: 'warn', title: Noun, detail: 'Declined', hint: 'Call again' }
      : { video, outgoing, tone: 'warn', title: `Declined ${noun}`, detail: 'Tap to call back' }
  }
  if (status === 'ended' || status === 'answered') {
    const title = outgoing === null ? Noun : `${outgoing ? 'Outgoing' : 'Incoming'} ${noun}`
    return { video, outgoing, tone: 'ok', title, duration: msg.call_duration || 0 }
  }
  return null
}
