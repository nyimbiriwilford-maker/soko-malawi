import { Clock, Smile, Hand, Heart, Users, PawPrint, Leaf, Utensils, Car, Trophy, Lightbulb, Hash, Flag, Delete } from 'lucide-react'
import { EMOJI_CATEGORIES, EMOJI_BY_ID, EMOJI_FREQUENT } from '../constants/emojiCatalog'
import './EmojiPicker.css'

const ICONS = {
  recent: Clock, smileys: Smile, gestures: Hand, hearts: Heart, people: Users, animals: PawPrint,
  nature: Leaf, food: Utensils, travel: Car, activities: Trophy, objects: Lightbulb, symbols: Hash, flags: Flag,
}
// Quick picks for buying and selling
const DEAL_EMOJIS = ['👍', '🤝', '🙏', '✅', '❌', '💰', '💵', '🏷️', '📦', '🚚', '📍', '📞', '📸', '⏰', '🔥', '⭐']
// Stray or very new characters that show as empty boxes on many phones
const UNSUPPORTED = new Set(['\u{1F71A}', '\u{1FABD}'])
const clean = list => [...new Set(list)].filter(e => !UNSUPPORTED.has(e))

function Section({ title, emojis, onPick }) {
  return (
    <>
      <div className="emo-title">{title}</div>
      <div className="emo-grid">
        {emojis.map(e => (
          <button key={e} type="button" className="emo-btn" onClick={() => onPick(e)}>{e}</button>
        ))}
      </div>
    </>
  )
}

export default function EmojiPicker({ tab, onTab, recent, onPick, onBackspace, height }) {
  const category = EMOJI_BY_ID[tab]
  return (
    <div
      className="emo-panel"
      style={{ '--emo-height': `${height}px` }}
      onClick={e => e.stopPropagation()}
      // Keeps the caret in the message box on desktop
      onMouseDown={e => e.preventDefault()}
    >
      <div className="emo-bar">
        <div className="emo-tabs" role="tablist">
          {EMOJI_CATEGORIES.map(c => {
            const Icon = ICONS[c.id] || Smile
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={tab === c.id}
                aria-label={c.label}
                title={c.label}
                className="emo-tab"
                onClick={() => onTab(c.id)}
              >
                <Icon size={19} strokeWidth={1.9} aria-hidden />
              </button>
            )
          })}
        </div>
        <button type="button" className="emo-delete" onClick={onBackspace} aria-label="Delete">
          <Delete size={20} strokeWidth={1.9} aria-hidden />
        </button>
      </div>
      <div className="emo-scroll" key={tab}>
        {tab === 'recent' ? (
          <>
            {recent.length > 0 && <Section title="Recent" emojis={clean(recent)} onPick={onPick} />}
            <Section title="For your deals" emojis={DEAL_EMOJIS} onPick={onPick} />
            {recent.length === 0 && <Section title="Popular" emojis={clean(EMOJI_FREQUENT)} onPick={onPick} />}
          </>
        ) : (
          <Section title={category?.label} emojis={clean(category?.emojis || [])} onPick={onPick} />
        )}
      </div>
    </div>
  )
}
