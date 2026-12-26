import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

type Link = { to: string; label: string; image: string | null }
type SearchResult = { link: Link; context: string }
type PriceItem = Link & { price: number; city: string }
type CityPrice = { city: string; count: number; median: number }
type PriceSection = {
  key: 'asking' | 'sold' | 'budgets' | 'services'
  label: string
  count: number
  found: number
  low: number | null
  median: number | null
  high: number | null
  typicalByCity: CityPrice[]
  outliersExcluded: number
  outlierValues: number[]
  items: PriceItem[]
}
type PriceReport = {
  item: string
  postsUsed: number
  outliersExcluded: number
  sections: PriceSection[]
}
type PriceRecord = { value: number; city: string; link: Link }

const SYSTEM_PROMPT = `You are SokoBot for SokoMW, Malawi's marketplace. Reply briefly and factually in the language specified by the request. Use only the facts below and any code-computed report supplied in the request. Never invent fees, rules, features, routes, URLs, or policies. If something is not covered, say you do not know and suggest browsing /search or reading /safety. Do not write URLs in your answer; the app attaches action links below it.

Valid app routes (do not invent others): / /post /post/edit/:id /listings /listing/:id /search /explore /looking-for /services /services/:id /shops /shop/:slug /shop-setup /chats /chat/:userId /chat/:userId/:listingId /profile /profile/:id /notifications /verify-payment /safety /call-budget /login /reset-password /onboarding /admin.
Useful deep links: /profile?verify=1, /profile?tab=selling, /services?tab=post.

Facts:
- Listings: logged-in sellers post at /post with title, category, condition, description, price in MWK, at least 1 photo, location, and at least 1 contact method. Up to 10 photos and 2 videos (max 60 MB each). Chat is always enabled; call, WhatsApp, and email are optional. Availability is In Stock, Made to Order, or Not Available. Save as Draft or Publish; edit at /post/edit/:id. Publishing is free unless a Featured Listing is chosen.
- Listing extras: optional Hot Deal flash sale (lower price; 6h, 12h, 24h, 2d, 3d, or 7d), optional bulk quantity price tiers, and optional booking rates (hourly/daily/weekly) plus deposit.
- Featured Listing: MWK 2,500 for 7 days, shown on the homepage with a gold Featured badge. Sellers can feature up to 5 listings free when the free-feature promotion is enabled. Only active published listings can be featured. Pay via PayChangu; payment status is checked at /verify-payment. Manage or feature listings from /profile?tab=selling.
- Browse/search: /search and /listings search Marketplace, Shops, People Looking For, and Services. Filters include category, price, district, condition, availability, and verified sellers. /explore has category shortcuts. /listing/:id shows listing details, seller, chat, and seller-enabled call/WhatsApp/email, plus a report option.
- Looking For: /looking-for is public. Logged-in users post requests with title, category, optional budget in MWK, where they stay, areas they are looking in, details up to 300 chars, urgency (Urgent / This Week / Flexible), up to 5 photos, and duration (1/3/7/14/30 days, custom 1-365 days, or no expiry). Sellers click "I have this" to chat; owners can mark requests fulfilled or delete them. /looking-for?request=<id> deep-links to a request.
- Services: /services lists active services. /services?tab=post lets logged-in providers post a service: category, city, rate text, description up to 500 chars, skills, experience, availability, coverage, required contact, up to 8 media files (10 MB each). "Book now" opens chat; there is no in-app booking or payment. Reviews are 1-5 stars after messaging the provider. /services/:id is public.
- Shops: /shops lists active shops with search, category, district, and type filters, sorting, and following. /shop-setup creates a shop in 4 steps; name, category, district, and WhatsApp are required; logo/cover are optional; themes are Forest, Gold, and Slate. /shop/:slug has Listings, About, Reviews, and Policies tabs; owners can add products, edit the shop, and feature a product; visitors can message, follow, report, or block. Reviews are 1-5 stars.
- Chats: /chats has All, Unread, Buying, and Selling tabs. Chat at /chat/:userId/:listingId or /chat/:userId. Send photos, video, audio, documents, and price offers; start calls. A first direct message is a message request until the receiver continues, blocks, or reports. Report or block from chat. Set a call data budget at /call-budget.
- Alerts: /notifications requires login. "Notify me" on Home or Search saves a listing alert; matching new listings notify by email and/or in-app notification. Pause or delete alerts in My alerts. The notifications page also shows message and offer alerts.
- Verification: start at /profile?verify=1 or the shop "Get Soko Verified" option. Types and default fees: Seller MWK 5,000 (national ID + selfie), Shop MWK 5,000 (national ID + business registration + selfie), Business MWK 15,000 (national ID + business registration + proof of address). Full name, profile photo, phone, and city are required. Documents must be JPEG/PNG/WebP/PDF, max 10 MB. PayChangu payments auto-confirm; Airtel Money, TNM Mpamba, bank transfer, and card submissions need a reference/receipt and admin confirmation. Payment does not guarantee approval; admin review usually takes 24 hours; approved profiles get a badge.
- Payments: SokoMW does not process item-sale payments. For marketplace purchases, buyer and seller meet, inspect, and pay directly. Verification and Featured Listing payments are made to SokoMW in MWK; PayChangu is the online gateway, and /verify-payment checks the result.
- Safety: /safety advises meeting in public, inspecting before paying, keeping chat on SokoMW, paying on delivery in person, checking seller verification/ratings/reviews, keeping evidence, refusing advance payments, never sharing OTPs/passwords, avoiding too-good offers, off-platform links, and pressure. Report listings, users/chats, and shops from their pages.
- Account: /login signs in; /reset-password resets a password; /onboarding chooses Buy & Sell Items or Grow My Business (which leads to /shop-setup); /profile and /profile/:id show profiles; /admin is for admins only.
- Price questions: a code-computed price report may be supplied. Treat every number in it as exact and authoritative; never calculate, estimate, or invent figures. Label listing values as asking prices, Looking For values as buyer budgets, and service values as service rates. Show sold prices separately only when supplied. If fewer than 3 results exist for a section, say there is not enough data for a typical price. Mention excluded outliers and how many posts were used when the report supplies them.`

const STOP = new Set([
  'the', 'a', 'an', 'and', 'or', 'for', 'to', 'of', 'in', 'on', 'at', 'is', 'are', 'am',
  'i', 'im', 'me', 'my', 'we', 'you', 'your', 'it', 'this', 'that', 'with', 'want', 'need',
  'looking', 'look', 'find', 'buy', 'selling', 'any', 'some', 'have', 'has', 'can', 'do',
  'does', 'how', 'where', 'what', 'please', 'help', 'near', 'around', 'malawi', 'sokomw',
  'soko', 'bot', 'show', 'tell', 'about', 'from', 'get', 'got', 'there', 'here', 'be',
  'much', 'many', 'price', 'prices', 'cost', 'costs', 'charge', 'charges', 'rate', 'rates',
  'rage', 'average', 'typical', 'median', 'range', 'worth', 'value', 'market', 'current', 'latest',
  'kodi', 'ndi', 'wa', 'za', 'pa', 'mu', 'ku', 'ndalama', 'mtengo', 'malipiro', 'zingati',
  'zake', 'wake', 'nanga', 'bwanji', 'ndikufuna', 'mukufuna', 'tikufuna', 'chonde', 'basi',
])

const HOW_TO = /\b(how\s+(do|can|to|should)|where\s+(do|can)|what\s+(do|should)|steps?\s+to|guide\s+to)\b/i
const PRICE_INTENT = /\b(how\s+much|price|prices|pricing|cost|costs|worth|value|charge|charges|rate)\b|\b(mtengo|malipiro|ndalama\s+zingati|zingati)\b/i
const GREETING = /^(hi|hello|hey|habari|muli bwanji|good (morning|afternoon|evening)|thanks|thank you|ok|okay)\b/i
const SELLER_INTENT = /\b(sell|selling|seller|post|listing|list|advertise|vendor|shop owner)\b/i
const APP_HELP_TERMS = new Set([
  'verify', 'verified', 'verification', 'account', 'profile', 'notification', 'notifications',
  'notify', 'alert', 'alerts', 'safety', 'scam', 'report', 'block', 'payment', 'pay',
  'featured', 'feature', 'boost', 'promote', 'call', 'budget', 'password', 'login', 'signup',
  'sign', 'register', 'onboarding', 'listing', 'shop',
])

const LANGUAGE_NAMES: Record<string, string> = {
  english: 'English',
  chichewa: 'Chichewa', cichewa: 'Chichewa', chewa: 'Chichewa',
  nyanja: 'Chichewa', chinyanja: 'Chichewa',
  tumbuka: 'Tumbuka', yao: 'Yao', lomwe: 'Lomwe', sena: 'Sena', tonga: 'Tonga',
  nkhonde: 'Nkhonde', lambya: 'Lambya', ndali: 'Ndali',
  swahili: 'Swahili', kiswahili: 'Swahili', french: 'French', portuguese: 'Portuguese',
  bemba: 'Bemba', shona: 'Shona', zulu: 'Zulu', afrikaans: 'Afrikaans', arabic: 'Arabic',
  hindi: 'Hindi', chinese: 'Chinese', mandarin: 'Chinese', spanish: 'Spanish',
  german: 'German', italian: 'Italian', russian: 'Russian', japanese: 'Japanese',
  korean: 'Korean', turkish: 'Turkish', dutch: 'Dutch', urdu: 'Urdu', indonesian: 'Indonesian',
  malay: 'Malay',
}

const LANGUAGE_LIST = 'english|chiche(?:w|ŵ)a|cichewa|chewa|nyanja|chinyanja|tumbuka|yao|lomwe|sena|tonga|nkhonde|lambya|ndali|swahili|kiswahili|french|portuguese|bemba|shona|zulu|afrikaans|arabic|hindi|chinese|mandarin|spanish|german|italian|russian|japanese|korean|turkish|dutch|urdu|indonesian|malay'

const CHICHEWA_MARKERS = new Set([
  'kodi', 'ndi', 'wa', 'za', 'pa', 'mu', 'ku', 'ndalama', 'mtengo', 'zingati', 'malipiro',
  'ndikufuna', 'mukufuna', 'tikufuna', 'bwanji', 'zikomo', 'chiyani', 'chifukwa', 'koma',
  'ayi', 'inde', 'moni', 'muli', 'mwaswera', 'zabwino', 'katundu', 'galimoto', 'foni',
  'nyumba', 'anthu', 'ntchito', 'mukugula', 'ndikugula', 'ndikugulitsa', 'mukuganiza',
  'mukafuna', 'nanga', 'basi', 'chonde', 'yankhulani', 'lembani', 'tumizani', 'pali',
  'ili', 'ali', 'ndipo', 'kapena', 'lero', 'mawa', 'dzulo', 'mwana', 'mkazi', 'mwamuna',
  'amayi', 'abambo', 'angati', 'utali', 'kukula', 'zake', 'wake', 'kwathu', 'kwanu',
  'chaka', 'miyezi', 'masiku', 'ola', 'mphindi', 'kugula', 'kugulitsa', 'kutumiza',
  'kufuna', 'mukhoza', 'ndikhoza', 'ndingathe', 'mungathe', 'zothandiza', 'othandiza',
])

const ENGLISH_MARKERS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'is', 'are', 'am', 'was', 'were', 'be', 'been',
  'i', 'im', 'me', 'my', 'we', 'our', 'you', 'your', 'it', 'this', 'that', 'these', 'those',
  'to', 'of', 'in', 'on', 'at', 'for', 'from', 'with', 'about', 'into', 'by', 'as',
  'how', 'much', 'many', 'what', 'which', 'where', 'who', 'when', 'why', 'does', 'do',
  'did', 'can', 'could', 'would', 'should', 'will', 'please', 'thanks', 'thank', 'hello',
  'hi', 'hey', 'price', 'prices', 'cost', 'costs', 'rate', 'rates', 'average', 'typical',
  'median', 'range', 'lowest', 'highest', 'cheapest', 'best', 'good', 'bad', 'new', 'used',
  'sold', 'asking', 'budget', 'service', 'services', 'product', 'products', 'want', 'need',
  'looking', 'find', 'buy', 'sell', 'show', 'tell', 'check', 'verify', 'open', 'post', 'list',
])

const MALAWI_LOCATIONS = new Set([
  'balaka', 'blantyre', 'chikwawa', 'chiradzulu', 'chitipa', 'dedza', 'dowa', 'karonga',
  'kasungu', 'likoma', 'lilongwe', 'machinga', 'mangochi', 'mchinji', 'mulanje', 'mwanza',
  'mzimba', 'neno', 'nkhata', 'bay', 'nkhotakota', 'nsanje', 'ntcheu', 'ntchisi', 'phalombe',
  'rumphi', 'salima', 'thyolo', 'zomba', 'mzuzu',
])

const LOCATION_DISPLAY = new Map([
  'balaka', 'blantyre', 'chikwawa', 'chiradzulu', 'chitipa', 'dedza', 'dowa', 'karonga',
  'kasungu', 'likoma', 'lilongwe', 'machinga', 'mangochi', 'mchinji', 'mulanje', 'mwanza',
  'mzimba', 'neno', 'nkhata bay', 'nkhotakota', 'nsanje', 'ntcheu', 'ntchisi', 'phalombe',
  'rumphi', 'salima', 'thyolo', 'zomba', 'mzuzu',
].map((name) => [name, name.replace(/\b\w/g, (c) => c.toUpperCase())]))

const ACCESSORY_WORDS = new Set([
  'case', 'cover', 'charger', 'cable', 'protector', 'holder', 'stand', 'pouch', 'bag',
  'sleeve', 'skin', 'glass', 'lens', 'battery', 'remote', 'controller', 'keyboard', 'mouse',
  'headphones', 'earphones', 'earbuds', 'speaker', 'mount', 'bracket', 'pad', 'mat', 'seat',
  'tyre', 'tire', 'wheel', 'mirror', 'bumper', 'spare', 'part', 'parts', 'accessory',
  'accessories', 'adapter', 'converter', 'filter', 'cartridge', 'toner', 'ink', 'helmet',
])

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

function cleanText(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeLanguageText(value: string) {
  return value
    .replace(/[ŵŴ]/g, 'w')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
}

function canonicalLanguage(raw: string | null | undefined): string | null {
  if (!raw) return null
  const normalized = normalizeLanguageText(raw).replace(/[^a-z]+/g, ' ').trim()
  if (!normalized) return null
  if (LANGUAGE_NAMES[normalized]) return LANGUAGE_NAMES[normalized]
  for (const token of normalized.split(/\s+/)) {
    if (LANGUAGE_NAMES[token]) return LANGUAGE_NAMES[token]
  }
  return null
}

function detectRequestedLanguage(message: string): string | null {
  const text = normalizeLanguageText(message)
  const patterns = [
    new RegExp(`\\b(?:reply|respond|answer|speak|talk|write|chat|communicate|continue)\\b[^.!?\\n]{0,35}\\b(?:(?:in|using)\\s+)?(${LANGUAGE_LIST})\\b`, 'i'),
    new RegExp(`\\b(?:use|prefer|switch(?:\\s+(?:the\\s+)?(?:language|lang))?(?:\\s+to)?|change(?:\\s+(?:the\\s+)?(?:language|lang))?\\s+to|set(?:\\s+(?:the\\s+)?(?:language|lang))?\\s+to|from\\s+now\\s+on)\\b[^.!?\\n]{0,30}\\b(${LANGUAGE_LIST})\\b`, 'i'),
    new RegExp(`\\b(${LANGUAGE_LIST})(?:\\s+(?:please|only|from\\s+now\\s+on))\\b`, 'i'),
    new RegExp(`\\b(?:my|preferred|chosen|default)\\s+(?:language|lang)\\s*(?:is|should\\s+be|:|=)?\\s*(${LANGUAGE_LIST})\\b`, 'i'),
    new RegExp(`\\b(?:language|lang)\\s*[:=]\\s*(${LANGUAGE_LIST})\\b`, 'i'),
    new RegExp(`\\b(?:ndikufuna|mukufuna|yankhulani|lembani|tumizani|chonde|basi)\\b[^.!?\\n]{0,25}\\b(${LANGUAGE_LIST})\\b`, 'i'),
  ]
  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (match?.[1]) return canonicalLanguage(match[1])
  }
  return null
}

function detectMessageLanguage(message: string): string | null {
  const tokens = normalizeLanguageText(message).match(/[a-z]+/g) || []
  if (tokens.length === 0) return null
  let chichewa = 0
  let english = 0
  for (const token of tokens) {
    if (CHICHEWA_MARKERS.has(token)) chichewa++
    if (ENGLISH_MARKERS.has(token)) english++
  }
  if (chichewa > english && chichewa > 0) return 'Chichewa'
  if (english > chichewa && english > 0) return 'English'
  return null
}

function resolveLanguage(message: string, history: string[], preferredInput: unknown) {
  const requested = detectRequestedLanguage(message)
  if (requested) return { replyLanguage: requested, preferred: requested }

  const preferred = canonicalLanguage(cleanText(preferredInput))
  if (preferred) return { replyLanguage: preferred, preferred }

  const latest = detectMessageLanguage(message)
  if (latest) return { replyLanguage: latest, preferred: null }

  for (let i = history.length - 1; i >= 0; i--) {
    const fromHistory = detectRequestedLanguage(history[i]) || detectMessageLanguage(history[i])
    if (fromHistory) return { replyLanguage: fromHistory, preferred: null }
  }

  return { replyLanguage: 'English', preferred: null }
}

function firstImage(value: unknown): string | null {
  if (Array.isArray(value)) {
    const found = value.find((item) => typeof item === 'string' && item.trim())
    return typeof found === 'string' ? found : null
  }
  return typeof value === 'string' && value.trim() ? value : null
}

function formatPrice(price: unknown, priceType?: unknown) {
  if (priceType === 'free') return 'Free'
  const value = Number(price)
  if (price !== null && price !== undefined && price !== '' && value === 0) return 'Free'
  return Number.isFinite(value) && value > 0 ? `MWK ${value.toLocaleString('en-US')}` : ''
}

function dedupeLinks(links: Link[]) {
  const seen = new Set<string>()
  return links.filter((link) => {
    if (!link.to || seen.has(link.to)) return false
    seen.add(link.to)
    return true
  })
}

function getActionLinks(message: string): Link[] {
  const q = message.toLowerCase()
  const links: Link[] = []
  const add = (to: string, label: string) => links.push({ to, label, image: null })

  if (/\b(verify|verified|verification|badge)\b/.test(q)) {
    add('/profile?verify=1', 'Get verified')
  }
  if (/\b(open|create|start|set ?up|register|launch)\b/.test(q) && /\b(shop|store|business)\b/.test(q)) {
    add('/shop-setup', 'Open a shop')
  }
  if (/\b(reset|forgot)\b/.test(q) && /\bpassword\b/.test(q)) {
    add('/reset-password', 'Reset password')
  }
  if (/\b(log ?in|sign ?in|sign ?up|register|create (an )?account)\b/.test(q)) {
    add('/login', 'Log in')
  }
  if (/\b(get started|onboarding|setup (my )?account)\b/.test(q)) {
    add('/onboarding', 'Get started')
  }
  if (/\b(post|create|add|offer|sell|list)\b/.test(q) && /\b(service|services)\b/.test(q)) {
    add('/services?tab=post', 'Post a service')
  }
  if (/\b(feature|featured|boost|promote|advertise)\b/.test(q) || /\b(my listings|manage listings|edit (my )?listing|delete (my )?listing)\b/.test(q)) {
    add('/profile?tab=selling', 'Manage listings')
  }
  if (/\b(edit|update|change)\b/.test(q) && /\b(profile|photo|avatar|name)\b/.test(q)) {
    add('/profile', 'Edit profile')
  }
  if (/\b(post|create|publish|make|add|write)\b/.test(q) && /\b(looking for|buyer request|request|wanted)\b/.test(q)) {
    add('/looking-for', 'Post a Looking For request')
  }
  if (
    /\b(post|create|publish|list|sell|add)\b/.test(q) &&
    !/\b(service|services|shop|store|request|looking for)\b/.test(q) &&
    (/\b(listing|item|product|property|phone|car|vehicle|goods?|something)\b/.test(q) ||
      /\b(post|list|sell)\b/.test(q))
  ) {
    add('/post', 'Post a listing')
  }
  if (/\b(contact|message|chat|reply|dm)\b/.test(q) && /\b(seller|buyer|provider|owner|someone|them)\b/.test(q)) {
    add('/chats', 'Open chats')
  }
  if (/\b(notify|notification|alert|alerts)\b/.test(q)) {
    add('/notifications', 'View notifications')
    if (/\b(set|create|add|turn on|save)\b/.test(q)) {
      add('/search', 'Search and set an alert')
    }
  }
  if (/\b(safe|safety|scam|fraud|report|block|meet|inspect)\b/.test(q)) {
    add('/safety', 'Read the safety guide')
  }
  if (/\b(call|budget|calls)\b/.test(q) && !/\b(payment|pay|featured|verify)\b/.test(q)) {
    add('/call-budget', 'Set call budget')
  }
  if (/\b(verify payment|payment status|check payment|paid)\b/.test(q)) {
    add('/verify-payment', 'Check payment')
  }
  if (/\b(find|hire|book|browse)\b/.test(q) && /\b(service|services|plumber|electrician|repair|provider)\b/.test(q)) {
    add('/services', 'Browse services')
  }
  if (/\b(find|browse|visit)\b/.test(q) && /\b(shop|shops|store|stores)\b/.test(q)) {
    add('/shops', 'Browse shops')
  }
  if (/\b(search|browse|look)\b/.test(q) && links.length === 0) {
    add('/search', 'Search SokoMW')
  }

  return dedupeLinks(links)
}

function extractTerms(message: string) {
  const cleaned = message.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ')
  return [...new Set(cleaned.split(/\s+/).filter((word) => word.length > 1 && !STOP.has(word)))]
    .map((word) => word.slice(0, 40))
    .slice(0, 3)
}

function termVariants(term: string) {
  const variants = new Set([term])
  if (term.endsWith('ies') && term.length > 4) variants.add(`${term.slice(0, -3)}y`)
  if (term.endsWith('es') && term.length > 4) variants.add(term.slice(0, -2))
  if (term.endsWith('s') && term.length > 3) variants.add(term.slice(0, -1))
  if (term.endsWith('ing') && term.length > 5) variants.add(term.slice(0, -3))
  if (term.endsWith('er') && term.length > 4) variants.add(term.slice(0, -2))
  for (const group of [['car', 'galimoto', 'vehicle'], ['phone', 'foni'], ['house', 'nyumba']]) {
    if (group.some((word) => variants.has(word))) group.forEach((word) => variants.add(word))
  }
  return [...variants]
}

function orFilter(columns: string[], terms: string[]) {
  const all = [...new Set(terms.flatMap((term) => termVariants(term)))]
  return all.flatMap((term) => columns.map((column) => `${column}.ilike.%${term}%`)).join(',')
}

async function rowsOf(query: any): Promise<any[]> {
  try {
    const result = await query
    if (!result || result.error) return []
    return Array.isArray(result.data) ? result.data : []
  } catch {
    return []
  }
}

function toPositiveNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : null
  if (typeof value !== 'string') return null
  const cleaned = value.trim().replace(/[,\s]/g, '')
  if (!cleaned) return null
  const parsed = Number(cleaned)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

function parseServiceRate(value: unknown): number | null {
  const text = cleanText(value)
  if (!text) return null
  const match = text.match(/(\d[\d,]*(?:\.\d+)?)\s*(k)?/i)
  if (!match?.[1]) return null
  let amount = Number(match[1].replace(/,/g, ''))
  if (!Number.isFinite(amount) || amount <= 0) return null
  if (match[2]) amount *= 1000
  return amount > 0 ? amount : null
}

function priceItemTerms(message: string) {
  return extractTerms(message).filter((term) => !MALAWI_LOCATIONS.has(term))
}

function displayCity(value: unknown) {
  const raw = cleanText(value)
  if (!raw) return 'Unknown'
  const key = raw.toLowerCase().replace(/\s+/g, ' ')
  return LOCATION_DISPLAY.get(key) || raw
}

function normalizedTokens(value: string) {
  return (value.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])
}

function matchesItem(parts: string[], itemTerms: string[], applyAccessoryFilter: boolean) {
  const title = cleanText(parts[0]).toLowerCase()
  const combined = parts.filter(Boolean).join(' ').toLowerCase()
  if (itemTerms.length === 0) return false
  const matchesAllTerms = itemTerms.every((term) => termVariants(term).some((variant) => new RegExp(`\\b${variant}s?\\b`).test(combined)))
  if (!matchesAllTerms) return false

  if (applyAccessoryFilter) {
    const asked = new Set(itemTerms.flatMap(termVariants))
    for (const token of normalizedTokens(title)) {
      if (ACCESSORY_WORDS.has(token) && !asked.has(token)) return false
    }
  }
  return true
}

function median(sorted: number[]) {
  if (sorted.length === 0) return null
  const middle = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[middle]
  return (sorted[middle - 1] + sorted[middle]) / 2
}

function quantile(sorted: number[], q: number) {
  if (sorted.length === 0) return null
  const pos = (sorted.length - 1) * q
  const base = Math.floor(pos)
  const rest = pos - base
  if (sorted[base + 1] === undefined) return sorted[base]
  return sorted[base] + rest * (sorted[base + 1] - sorted[base])
}

function excludeOutliers(records: PriceRecord[]) {
  if (records.length < 3) return { kept: records, excluded: [] as PriceRecord[] }

  const values = records.map((record) => record.value).sort((a, b) => a - b)
  const middle = median(values)
  if (middle === null || middle <= 0) return { kept: records, excluded: [] as PriceRecord[] }

  const keptExtremes = records.filter((record) => record.value >= middle / 10 && record.value <= middle * 10)
  let kept = keptExtremes

  if (kept.length >= 4) {
    const keptValues = kept.map((record) => record.value).sort((a, b) => a - b)
    const q1 = quantile(keptValues, 0.25)
    const q3 = quantile(keptValues, 0.75)
    if (q1 !== null && q3 !== null && q3 > q1) {
      const iqr = q3 - q1
      const lower = q1 - 1.5 * iqr
      const upper = q3 + 1.5 * iqr
      kept = kept.filter((record) => record.value >= lower && record.value <= upper)
    }
  }

  if (kept.length === 0) return { kept: records, excluded: [] as PriceRecord[] }
  const keptSet = new Set(kept)
  const excluded = records.filter((record) => !keptSet.has(record))
  return { kept, excluded }
}

function makePriceSection(
  key: PriceSection['key'],
  label: string,
  records: PriceRecord[],
): PriceSection | null {
  if (records.length === 0) return null

  const { kept, excluded } = excludeOutliers(records)
  const sortedValues = kept.map((record) => record.value).sort((a, b) => a - b)
  const count = kept.length
  const low = count > 0 ? sortedValues[0] : null
  const high = count > 0 ? sortedValues[count - 1] : null
  const rawMedian = count >= 3 ? median(sortedValues) : null
  const typical = rawMedian === null ? null : Math.round(rawMedian)

  const cityGroups = new Map<string, number[]>()
  for (const record of kept) {
    const city = record.city || 'Unknown'
    const group = cityGroups.get(city) || []
    group.push(record.value)
    cityGroups.set(city, group)
  }

  const typicalByCity: CityPrice[] = typical === null
    ? []
    : [...cityGroups.entries()]
        .map(([city, values]) => {
          const cityMedian = median(values.sort((a, b) => a - b))
          return { city, count: values.length, median: cityMedian === null ? 0 : Math.round(cityMedian) }
        })
        .filter((entry) => entry.median > 0)
        .sort((a, b) => b.count - a.count || a.city.localeCompare(b.city))

  const items: PriceItem[] = kept.slice(0, count < 3 ? count : 4).map((record) => ({
    ...record.link,
    price: record.value,
    city: record.city,
  }))

  return {
    key,
    label,
    count,
    found: records.length,
    low,
    median: typical,
    high,
    typicalByCity,
    outliersExcluded: excluded.length,
    outlierValues: excluded.map((record) => record.value).sort((a, b) => a - b).slice(0, 5),
    items,
  }
}

function recordLink(to: string, label: string, image: unknown): Link {
  return { to, label: label.trim() || 'Listing', image: firstImage(image) }
}

async function buildPriceReport(supabase: any, itemTerms: string[]): Promise<{ report: PriceReport | null; links: Link[] }> {
  if (itemTerms.length === 0) return { report: null, links: [] }

  const listingFilter = orFilter(['title', 'description', 'category'], itemTerms)
  const requestFilter = orFilter(['title', 'description', 'category'], itemTerms)
  const serviceFilter = orFilter(['name', 'brand_name', 'description', 'category'], itemTerms)

  const [askingRows, soldRows, requestRows, serviceRows] = await Promise.all([
    rowsOf(supabase
      .from('listings')
      .select('id,title,description,category,price,images,city,district,status,created_at')
      .in('status', ['published', 'active'])
      .or(listingFilter)
      .order('created_at', { ascending: false })
      .limit(200)),
    rowsOf(supabase
      .from('listings')
      .select('id,title,description,category,sold_price,images,city,district,status,sold_at')
      .not('sold_price', 'is', null)
      .gt('sold_price', 0)
      .or(listingFilter)
      .order('sold_at', { ascending: false })
      .limit(200)),
    rowsOf(supabase
      .from('buyer_requests')
      .select('id,title,description,category,budget,city,image_url,image_urls,status,expires_at')
      .neq('status', 'fulfilled')
      .or(requestFilter)
      .order('created_at', { ascending: false })
      .limit(200)),
    rowsOf(supabase
      .from('services')
      .select('id,name,brand_name,description,category,skills,tags,city,rate,media_urls,status')
      .eq('status', 'active')
      .or(serviceFilter)
      .order('created_at', { ascending: false })
      .limit(200)),
  ])

  const askingRecords: PriceRecord[] = []
  for (const row of askingRows) {
    if (!matchesItem([row.title, row.description, row.category], itemTerms, true)) continue
    const value = toPositiveNumber(row.price)
    if (value === null) continue
    askingRecords.push({
      value,
      city: displayCity(row.city || row.district),
      link: recordLink(`/listing/${row.id}`, cleanText(row.title), row.images),
    })
  }

  const soldRecords: PriceRecord[] = []
  for (const row of soldRows) {
    if (!matchesItem([row.title, row.description, row.category], itemTerms, true)) continue
    const value = toPositiveNumber(row.sold_price)
    if (value === null) continue
    soldRecords.push({
      value,
      city: displayCity(row.city || row.district),
      link: recordLink(`/listing/${row.id}`, cleanText(row.title), row.images),
    })
  }

  const now = Date.now()
  const budgetRecords: PriceRecord[] = []
  for (const row of requestRows) {
    if (row.expires_at && new Date(row.expires_at).getTime() <= now) continue
    if (!matchesItem([row.title, row.description, row.category], itemTerms, true)) continue
    const value = toPositiveNumber(row.budget)
    if (value === null) continue
    budgetRecords.push({
      value,
      city: displayCity(row.city),
      link: recordLink(`/looking-for?request=${row.id}`, cleanText(row.title), row.image_urls || row.image_url),
    })
  }

  const serviceRecords: PriceRecord[] = []
  for (const row of serviceRows) {
    const skills = Array.isArray(row.skills) ? row.skills.join(' ') : cleanText(row.skills)
    const tags = Array.isArray(row.tags) ? row.tags.join(' ') : cleanText(row.tags)
    if (!matchesItem([row.name || row.brand_name, [row.brand_name, row.category, skills, tags, row.description].filter(Boolean).join(' ')], itemTerms, false)) continue
    const value = parseServiceRate(row.rate)
    if (value === null) continue
    serviceRecords.push({
      value,
      city: displayCity(row.city),
      link: recordLink(`/services/${row.id}`, cleanText(row.name) || cleanText(row.brand_name) || 'Service', row.media_urls),
    })
  }

  const isCar = itemTerms.some((t) => /^(cars?|galimoto|vehicles?)$/.test(t))
  const real = (records: PriceRecord[]) => isCar ? records.filter((r) => r.value >= 1000000) : records

  const sections = [
    makePriceSection('asking', 'Asking prices', real(askingRecords)),
    makePriceSection('sold', 'Sold prices', real(soldRecords)),
    makePriceSection('budgets', 'Buyer budgets', real(budgetRecords)),
    makePriceSection('services', 'Service rates', serviceRecords),
  ].filter((section): section is PriceSection => section !== null)

  if (sections.length === 0) return { report: null, links: [] }

  const links: Link[] = []
  const seen = new Set<string>()
  const maxPerSection = Math.max(...sections.map((section) => section.items.length))
  for (let index = 0; index < maxPerSection && links.length < 6; index++) {
    for (const section of sections) {
      const item = section.items[index]
      if (!item || seen.has(item.to)) continue
      seen.add(item.to)
      links.push({ to: item.to, label: item.label, image: item.image })
      if (links.length >= 6) break
    }
  }

  const report: PriceReport = {
    item: itemTerms.join(' '),
    postsUsed: sections.reduce((sum, section) => sum + section.count, 0),
    outliersExcluded: sections.reduce((sum, section) => sum + section.outliersExcluded, 0),
    sections,
  }

  return { report, links }
}

async function searchMarketplace(supabase: any, message: string): Promise<SearchResult[]> {
  const found = extractTerms(message)
  if (found.length === 0) return []
  const pairs = [['car', 'galimoto', 'vehicle'], ['phone', 'foni'], ['house', 'nyumba']]
  const terms = [...new Set(found.flatMap((t) => {
    const word = t.length > 3 ? t.replace(/s$/, '') : t
    return pairs.find((p) => p.includes(word)) || [word]
  }))]
  const whole = new RegExp(`\\b(${terms.join('|')})s?\\b`, 'i')
  const match = (row: any) => whole.test([row.title, row.name, row.description, row.category, row.city, row.district].filter(Boolean).join(' '))

  const results: SearchResult[] = []

  const [listingsRes, shopsRes, servicesRes, requestsRes] = await Promise.all([
    supabase
      .from('listings')
      .select('id,title,description,price,price_type,images,city,district,category,status')
      .in('status', ['published', 'active'])
      .or(orFilter(['title', 'description', 'category', 'city', 'district'], terms))
      .order('created_at', { ascending: false })
      .limit(30),
    supabase
      .from('shops')
      .select('id,name,description,slug,category,city,district,logo_url,is_active')
      .eq('is_active', true)
      .or(orFilter(['name', 'description', 'category', 'city', 'district'], terms))
      .order('created_at', { ascending: false })
      .limit(30),
    supabase
      .from('services')
      .select('id,name,brand_name,description,category,city,rate,media_urls,status')
      .eq('status', 'active')
      .or(orFilter(['name', 'description', 'category', 'city'], terms))
      .order('created_at', { ascending: false })
      .limit(30),
    supabase
      .from('buyer_requests')
      .select('id,title,description,category,city,budget,image_url,image_urls,status,expires_at')
      .neq('status', 'fulfilled')
      .or(orFilter(['title', 'description', 'category', 'city'], terms))
      .order('created_at', { ascending: false })
      .limit(30),
  ])

  for (const row of (listingsRes?.data || []).filter(match).slice(0, 5) as any[]) {
    const price = formatPrice(row.price, row.price_type)
    const place = row.city || row.district || ''
    results.push({
      link: { to: `/listing/${row.id}`, label: row.title || 'Listing', image: firstImage(row.images) },
      context: `Marketplace listing: ${row.title || 'Untitled'}${price ? `, ${price}` : ''}${row.category ? `, ${row.category}` : ''}${place ? `, ${place}` : ''}`,
    })
  }

  for (const row of (shopsRes?.data || []).filter(match).slice(0, 3) as any[]) {
    const place = [row.city, row.district].filter(Boolean).join(', ')
    results.push({
      link: { to: `/shop/${row.slug}`, label: row.name || 'Shop', image: firstImage(row.logo_url) },
      context: `Shop: ${row.name || 'Untitled'}${row.category ? `, ${row.category}` : ''}${place ? `, ${place}` : ''}`,
    })
  }

  for (const row of (servicesRes?.data || []).filter(match).slice(0, 3) as any[]) {
    results.push({
      link: { to: `/services/${row.id}`, label: row.name || row.brand_name || 'Service', image: firstImage(row.media_urls) },
      context: `Service: ${row.name || row.brand_name || 'Untitled'}${row.rate ? `, rate ${row.rate}` : ''}${row.category ? `, ${row.category}` : ''}${row.city ? `, ${row.city}` : ''}`,
    })
  }

  const now = Date.now()
  for (const row of (requestsRes?.data || []).filter(match).slice(0, 3) as any[]) {
    if (row.expires_at && new Date(row.expires_at).getTime() <= now) continue
    const budget = Number(row.budget) > 0 ? `MWK ${Number(row.budget).toLocaleString('en-US')}` : ''
    results.push({
      link: { to: `/looking-for?request=${row.id}`, label: row.title || 'Looking For request', image: firstImage(row.image_urls) || firstImage(row.image_url) },
      context: `Looking For request: ${row.title || 'Untitled'}${budget ? `, budget ${budget}` : ', budget negotiable'}${row.category ? `, ${row.category}` : ''}${row.city ? `, ${row.city}` : ''}`,
    })
  }

  return results
}

async function generateAnswer(prompt: string) {
  const account = Deno.env.get('CF_ACCOUNT_ID')
  const token = Deno.env.get('CF_API_TOKEN')
  if (!account || !token) throw new Error('Cloudflare secrets missing')

  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/@cf/google/gemma-4-26b-a4b-it`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: prompt },
        ],
        temperature: 0.2,
        max_tokens: 500,
        chat_template_kwargs: { enable_thinking: false },
      }),
    },
  )
  if (!res.ok) throw new Error(`Cloudflare ${res.status}: ${await res.text()}`)
  const data = await res.json()
  const answer = cleanText(data?.result?.choices?.[0]?.message?.content || data?.result?.response)
  if (!answer) throw new Error('Empty AI response')
  return answer
}

async function understand(message: string, history: string[]) {
  try {
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${Deno.env.get('CF_ACCOUNT_ID')}/ai/run/@cf/google/gemma-4-26b-a4b-it`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${Deno.env.get('CF_API_TOKEN')}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [
            { role: 'system', content: 'Turn the customer message (English or Chichewa) into one short English search line for a marketplace. Output only that line. Item or service wanted or offered: just its name, e.g. "stove", "plumber", "bananas". With a maximum price: "car below 5000000". Asking about prices: "price of car". Use earlier messages for follow-ups. Greetings or questions about how the app works: repeat the message unchanged.' },
            { role: 'user', content: `Earlier: ${history.join(' | ')}\nMessage: ${message}` },
          ],
          temperature: 0,
          max_tokens: 40,
          chat_template_kwargs: { enable_thinking: false },
        }),
      },
    )
    if (!res.ok) return message
    const data = await res.json()
    return cleanText(data?.result?.choices?.[0]?.message?.content || data?.result?.response) || message
  } catch {
    return message
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const authHeader = req.headers.get('Authorization') || ''
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  if (!token) return json({ error: 'Unauthorized' }, 401)

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const supabaseKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!supabaseUrl || !supabaseKey) return json({ error: 'Server not configured' }, 500)

  const supabase = createClient(supabaseUrl, supabaseKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: userData, error: userError } = await supabase.auth.getUser(token)
  if (userError || !userData?.user) return json({ error: 'Unauthorized' }, 401)

  let body: any
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON body' }, 400)
  }

  const message = cleanText(body?.message).slice(0, 500)
  if (!message) return json({ error: 'message is required' }, 400)

  const history = Array.isArray(body?.history)
    ? body.history
        .map((item: unknown) => cleanText(item).slice(0, 300))
        .filter(Boolean)
        .slice(-4)
    : []

  const ask = await understand(message, history)
  const { replyLanguage, preferred } = resolveLanguage(message, history, body?.preferred)
  const howTo = HOW_TO.test(message)
  const greeting = GREETING.test(message)
  const actionLinks = getActionLinks(message)
  const terms = extractTerms(ask)
  const itemTerms = priceItemTerms(ask)
  const helpOnly = terms.length > 0 && terms.every((term) => APP_HELP_TERMS.has(term))
  const priceQuestion = PRICE_INTENT.test(ask) && itemTerms.length > 0 && !helpOnly && (!howTo || /\bhow\s+much\b/i.test(message))

  let results: SearchResult[] = []
  let priceReport: PriceReport | null = null
  let priceLinks: Link[] = []
  let didSearch = false
  let query = ask

  if (priceQuestion) {
    didSearch = true
    try {
      const priceResult = await buildPriceReport(supabase, itemTerms)
      priceReport = priceResult.report
      priceLinks = priceResult.links
    } catch {
      priceReport = null
      priceLinks = []
    }
  } else if (!howTo && !greeting && terms.length > 0) {
    didSearch = true
    try {
      const capRe = /(below|under|less than|pansi pa)\s*(?:mwk|k)?\s*(\d[\d,.]*)\s*(m\b|million)?/i
      const cap = ask.match(capRe)
      if (cap) {
        query = ask.replace(capRe, ' ')
        if (extractTerms(query).length === 0) {
          query = [...history].reverse().map((h: string) => h.replace(capRe, ' ')).find((h: string) => extractTerms(h).length > 0) || ''
        }
      }
      results = await searchMarketplace(supabase, query)
      if (cap) {
        const max = Number(cap[2].replace(/,/g, '')) * (cap[3] ? 1000000 : 1)
        results = results.filter((r) => {
          const price = r.context.match(/MWK ([\d,]+)/)
          return price ? Number(price[1].replace(/,/g, '')) <= max : false
        })
      }
    } catch {
      results = []
    }
  }

  let links: Link[] = priceReport ? priceLinks : results.map((result) => result.link)

  if (priceQuestion) {
    if (!priceReport) {
      if (SELLER_INTENT.test(message)) {
        links = [{ to: '/post', label: 'Post a listing', image: null }]
      } else {
        links = [{ to: '/looking-for', label: 'Post a Looking For request', image: null }]
      }
    }
  } else if (howTo) {
    links = actionLinks.length > 0
      ? actionLinks
      : [{ to: '/search', label: 'Search SokoMW', image: null }]
  } else if (didSearch && results.length === 0) {
    if (actionLinks.length > 0 && helpOnly) {
      links = actionLinks
    } else if (SELLER_INTENT.test(message)) {
      links = [{ to: '/post', label: 'Post a listing', image: null }]
    } else {
      links = [{ to: '/looking-for', label: 'Post a Looking For request', image: null }]
    }
  } else if (!didSearch && actionLinks.length > 0) {
    links = actionLinks
  }

  links = dedupeLinks(links).slice(0, 6)

  const priceFacts = priceReport
    ? {
        item: priceReport.item,
        postsUsed: priceReport.postsUsed,
        outliersExcluded: priceReport.outliersExcluded,
        sections: priceReport.sections.map((section) => ({
          label: section.label,
          postsUsed: section.count,
          found: section.found,
          lowMWK: section.low,
          typicalMWK: section.median,
          highMWK: section.high,
          enoughDataForTypical: section.median !== null,
          typicalByCity: section.typicalByCity,
          outliersExcluded: section.outliersExcluded,
          outlierValues: section.outlierValues,
          matchingPosts: section.items.map((item) => ({
            label: item.label,
            priceMWK: item.price,
            city: item.city,
          })),
        })),
      }
    : null

  const promptParts = [
    `Reply ONLY in ${replyLanguage}.`,
    history.length > 0 ? `Earlier questions in this conversation:\n${history.map((item: string) => `- ${item}`).join('\n')}` : '',
    `Current question: ${message}`,
    priceFacts
      ? `Code-computed price report (authoritative; use only these exact figures and do not calculate or invent numbers):\n${JSON.stringify(priceFacts)}`
      : priceQuestion
        ? 'Price search found no matching posts with usable numeric prices. Do not invent or estimate a price.'
        : results.length > 0
          ? `Matching SokoMW search results:\n${results.map((result, index) => `${index + 1}. ${result.context}`).join('\n')}`
          : didSearch
            ? 'Search returned no matching SokoMW results.'
            : '',
    links.length > 0
      ? `The app will show these action links under your answer: ${links.map((link) => link.label).join(', ')}.`
      : '',
  ].filter(Boolean)

  const chichewa = /\b(ndikufuna|ndikusaka|ndili|muli|bwanji|galimoto|foni|nyumba|pansi pa)\b/i
  if (didSearch && !priceQuestion && results.length === 0 && !helpOnly) {
    const answer = chichewa.test(message) || chichewa.test(query)
      ? 'Sindinapeze zimenezi pa SokoMW pakali pano. Dinani pansipa kuti mulembe zomwe mukufuna.'
      : 'I could not find that on SokoMW yet. Tap below to post what you need.'
    return json({ answer, links, preferred, language: replyLanguage })
  }
  if (results.length > 0) {
    const ny = replyLanguage === 'Chichewa' || chichewa.test(message) || chichewa.test(query)
    const list = results.map((r, i) => `${i + 1}. ${r.context.replace(/^[^:]+: /, '')}`).join('\n')
    return json({ answer: ny ? `Izi ndi zomwe ndapeza pa SokoMW:\n\n${list}\n\nDinani pansipa kuti muone zambiri. Onani katundu musanalipire.` : `Here is what I found on SokoMW:\n\n${list}\n\nTap below to see more. Inspect before you pay.`, links, preferred, language: replyLanguage })
  }

  try {
    const answer = await generateAnswer(promptParts.join('\n\n'))
    return json({ answer: answer.slice(0, 1400), links, price: priceReport, preferred, language: replyLanguage })
  } catch (error) {
    console.error(error)
    return json({ error: 'Assistant is temporarily unavailable' }, 502)
  }
})
