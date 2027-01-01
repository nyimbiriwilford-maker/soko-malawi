import { useFollow } from '../hooks/useFollow'

export default function FollowButton({ currentUserId, sellerId, size = 'sm' }) {
  const { following, toggle, loading } = useFollow(currentUserId, sellerId)
  if (!currentUserId || !sellerId || currentUserId === sellerId) return null

  const isSmall = size === 'sm'
  return (
    <button
      onClick={e => { e.stopPropagation(); toggle() }}
      disabled={loading}
      style={{
        minHeight: isSmall ? 28 : 48,
        padding: isSmall ? '4px 10px' : '10px 14px',
        fontSize: isSmall ? 11 : 13,
        fontWeight: 700,
        fontFamily: 'inherit',
        borderRadius: isSmall ? 20 : 12,
        border: '1.5px solid #0B6B3E',
        background: following ? '#E6F4EC' : '#0B6B3E',
        color: following ? '#0B6B3E' : '#fff',
        cursor: loading ? 'default' : 'pointer',
        opacity: loading ? 0.7 : 1,
        whiteSpace: 'nowrap',
        transition: 'all 0.2s',
      }}
    >
      {following ? '✓ Following' : '+ Follow'}
    </button>
  )
}