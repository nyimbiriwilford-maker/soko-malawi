import { supabase } from './supabase'

function legacyDeletedChatsKey(userId) {
  return `soko_deleted_chats_${userId}`
}

export async function migrateLegacyDeletedChats(userId) {
  if (!userId) throw new Error('Cannot migrate deleted chats without a user')

  const storageKey = legacyDeletedChatsKey(userId)
  const raw = localStorage.getItem(storageKey)
  if (raw == null) return

  const legacyKeys = JSON.parse(raw)
  if (!Array.isArray(legacyKeys)) {
    throw new Error('Legacy deleted chats must be an array')
  }

  const keys = [...new Set(legacyKeys.filter(key => (
    typeof key === 'string' && key.trim().length > 0
  )))]
  if (keys.length) {
    const migratedAt = new Date().toISOString()
    const { error } = await supabase
      .from('chat_states')
      .upsert(
        keys.map(chatKey => ({
          user_id: userId,
          chat_key: chatKey,
          deleted_at: migratedAt,
        })),
        { onConflict: 'user_id,chat_key', ignoreDuplicates: true },
      )
    if (error) throw error
  }

  localStorage.removeItem(storageKey)
}

export async function loadChatStates(userId) {
  await migrateLegacyDeletedChats(userId)
  const { data, error } = await supabase
    .from('chat_states')
    .select('user_id, chat_key, archived_at, deleted_at')
    .eq('user_id', userId)
  if (error) throw error
  return data || []
}

export async function saveChatState(userId, chatKey, { archived_at = null, deleted_at = null }) {
  if (!userId || !chatKey) throw new Error('Cannot save chat state without a user and chat key')
  await saveChatStates(userId, [chatKey], { archived_at, deleted_at })
}

export async function saveChatStates(userId, chatKeys, changes) {
  if (!userId) throw new Error('Cannot save chat states without a user')
  await migrateLegacyDeletedChats(userId)
  const keys = [...new Set((chatKeys || []).filter(key => typeof key === 'string' && key))]
  if (!keys.length) return

  const { error } = await supabase.from('chat_states').upsert(
    keys.map(chat_key => ({ ...changes, user_id: userId, chat_key })),
    { onConflict: 'user_id,chat_key' },
  )
  if (error) throw error
}

export async function updateChatStates(userId, chatKeys, changes) {
  if (!userId) throw new Error('Cannot update chat states without a user')
  await migrateLegacyDeletedChats(userId)
  const keys = [...new Set((chatKeys || []).filter(key => typeof key === 'string' && key))]
  if (!keys.length) return

  const { error } = await supabase
    .from('chat_states')
    .update(changes)
    .eq('user_id', userId)
    .in('chat_key', keys)
  if (error) throw error
}

export function isChatHiddenByState(state, lastMessageAt) {
  if (!state) return false
  const messageTime = Date.parse(lastMessageAt || '')
  return ['archived_at', 'deleted_at'].some(column => {
    if (!state[column]) return false
    const stateTime = Date.parse(state[column])
    return !Number.isFinite(messageTime)
      || !Number.isFinite(stateTime)
      || messageTime <= stateTime
  })
}
