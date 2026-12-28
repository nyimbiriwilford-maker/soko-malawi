// CallOverlay.jsx — modern call UI (ringing, receiving, in-call).
// Presentational; driven by ChatCallHost / useWebRTC.

import {
  CallShell,
  CallAvatar,
  CallTitle,
  CallSubtitle,
  CallTypeBadge,
  CallControlBtn,
  CallIcon,
  InCallStage,
  OutgoingCallStage,
  InCallControls,
  CALL_KEYFRAMES,
} from './call/CallUI'

export default function CallOverlay({
  callState,
  callType,
  callDuration,
  otherName,
  otherAvatar,
  otherInitial,
  isMuted,
  isCamOff,
  remoteVideoRef,
  localVideoRef,
  hangUp,
  answerCall,
  declineCall,
  toggleMute,
  toggleCam,
  switchCamera,
  switchCallType,
  switching,
  peerRinging,
  formatTime,
}) {
  if (callState === 'idle') return null

  const isVideo = callType === 'video'
  const name = otherName || 'Contact'

  if (callState === 'calling' || callState === 'ringing') {
    return (
      <OutgoingCallStage
        isVideo={isVideo}
        name={name}
        avatarUrl={otherAvatar}
        avatarInitial={otherInitial}
        ringing={peerRinging}
        onCancel={hangUp}
        onMinimize={() => window.dispatchEvent(new CustomEvent('sokomw-minimize-call'))}
      />
    )
  }

  if (callState === 'receiving') {
    return (
      <CallShell zIndex={3000}>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 4 }}>
          <CallTypeBadge isVideo={isVideo} />
        </div>
        <CallAvatar url={otherAvatar} initial={otherInitial} size={108} pulse />
        <CallTitle>{name}</CallTitle>
        <CallSubtitle>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <CallIcon name="phoneIncoming" size={16} color="rgba(255,255,255,0.55)" />
            {isVideo ? 'Incoming video call' : 'Incoming voice call'}
          </span>
        </CallSubtitle>
        <div style={{
          marginTop: 44,
          display: 'flex',
          gap: 48,
          justifyContent: 'center',
          alignItems: 'flex-end',
        }}>
          <CallControlBtn caption="Decline" label="Decline" variant="danger" size={64} onClick={declineCall} ariaLabel="Decline call">
            <CallIcon name="phoneOff" size={24} color="#fff" />
          </CallControlBtn>
          <CallControlBtn caption="Answer" label="Answer" variant="successPulse" size={72} onClick={answerCall} ariaLabel="Answer call">
            <CallIcon name={isVideo ? 'video' : 'phone'} size={28} color="#fff" />
          </CallControlBtn>
        </div>
        <style>{CALL_KEYFRAMES}</style>
      </CallShell>
    )
  }

  if (callState === 'in-call') {
    return (
      <>
        <InCallStage
          zIndex={3000}
          isVideo={isVideo}
          name={name}
          avatarUrl={otherAvatar}
          avatarInitial={otherInitial}
          durationLabel={formatTime(callDuration)}
          remoteVideoRef={remoteVideoRef}
          localVideoRef={localVideoRef}
          onMinimize={typeof window !== 'undefined' ? () => {
                window.dispatchEvent(new CustomEvent('sokomw-minimize-call'))
              } : undefined}
          onFlip={switchCamera}
          controls={(
            <InCallControls
              isVideo={isVideo}
              isMuted={isMuted}
              isCamOff={isCamOff}
              onMute={toggleMute}
              onCam={toggleCam}
              onHangUp={hangUp}
              onSwitchType={switchCallType}
              switching={switching}
            />
          )}
        />
      </>
    )
  }

  return null
}
