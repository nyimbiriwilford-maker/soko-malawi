// Dark mode: repaints light surfaces, dark text and light borders. Banners, photos and brand colours stay as they are.
const KEY = 'sokomw-theme'
const KEEP = '.hero-banner, [data-theme-keep]'
const ATTRS = ['data-dkb', 'data-dkf', 'data-dkl', 'data-dkg']
const media = window.matchMedia('(prefers-color-scheme: dark)')
const sheet = document.createElement('style')
const rules = new Set()
const queue = new Set()
let dark = false
let frame = 0

export function getTheme() {
  try { return localStorage.getItem(KEY) || 'light' } catch { return 'light' }
}

function parse(value) {
  const m = value.match(/^rgba?\(([^)]+)\)$/)
  if (!m) return null
  const [r, g, b, a = 1] = m[1].split(/[, /]+/).map(Number)
  const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255
  const l = (max + min) / 2, d = max - min
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0
  let h = 0
  if (d) {
    const [x, y, z] = [r / 255, g / 255, b / 255]
    h = max === x ? ((y - z) / d + 6) % 6 : max === y ? (z - x) / d + 2 : (x - y) / d + 4
  }
  return { h: Math.round(h * 60), s, l, a, neutral: d < 0.08 }
}

function surface(c) {
  if (!c || c.a < 0.5 || c.l < 0.8) return null
  if (!c.neutral) return `hsl(${c.h} 30% 17%)`
  return c.l > 0.985 ? '#19221d' : c.l > 0.94 ? '#101612' : '#222d27'
}
function ink(c) {
  if (!c || c.a < 0.3 || c.l > 0.55) return null
  const brand = !c.neutral && ((c.h >= 20 && c.h <= 50) || (c.h >= 130 && c.h <= 170))
  if (brand && c.l >= 0.2) return null
  if (c.neutral || c.l < 0.18) return c.l < 0.3 ? '#e9f0eb' : '#a7b6ad'
  return `hsl(${c.h} ${Math.round(Math.min(c.s, 0.7) * 100)}% 68%)`
}
const line = c => (c && c.a > 0.3 && c.l > 0.7 ? '#2d3a33' : null)

function gradient(value) {
  if (!value.includes('gradient') || value.includes('url(')) return null
  const colours = (value.match(/rgba?\([^)]+\)/g) || []).map(parse).filter(c => c && c.a >= 0.5)
  return colours.length && colours.every(c => c.l >= 0.8) ? surface(colours[0]) : null
}

function mark(el, attr, prop, value) {
  if (!value) return
  const key = attr.slice(-1) + value.replace(/[^a-z0-9]/gi, '')
  if (!rules.has(key)) {
    rules.add(key)
    sheet.sheet.insertRule(`html[data-theme="dark"] [${attr}="${key}"]{${prop}:${value}!important}`)
  }
  el.setAttribute(attr, key)
}

function flush() {
  frame = 0
  if (!dark) return queue.clear()
  const els = new Set()
  queue.forEach(root => {
    if (!root.isConnected || root.closest(KEEP)) return
    els.add(root)
    root.querySelectorAll('*').forEach(e => els.add(e))
  })
  queue.clear()
  const list = [...els].filter(e => !e.closest(KEEP) && !/^(IMG|VIDEO|CANVAS|IFRAME|STYLE|SCRIPT)$/.test(e.tagName))
  document.documentElement.setAttribute('data-dk-reading', '')
  list.forEach(e => ATTRS.forEach(a => e.removeAttribute(a)))
  // read everything first, then write, so children are judged on their original colours
  const found = list.map(e => {
    const s = getComputedStyle(e)
    return [e, surface(parse(s.backgroundColor)), ink(parse(s.color)), parseFloat(s.borderTopWidth) || parseFloat(s.borderBottomWidth) ? line(parse(s.borderTopColor)) || line(parse(s.borderBottomColor)) : null, gradient(s.backgroundImage)]
  })
  found.forEach(([e, bg, fg, border, grad]) => {
    if (grad) {
      mark(e, 'data-dkg', 'background-image', 'none')
      bg = grad
    }
    mark(e, 'data-dkb', 'background-color', bg)
    mark(e, 'data-dkf', 'color', fg)
    mark(e, 'data-dkl', 'border-color', border)
  })
  void document.body.offsetHeight
  document.documentElement.removeAttribute('data-dk-reading')
}

function add(el) {
  queue.add(el)
  if (!frame) frame = requestAnimationFrame(flush)
}

const observer = new MutationObserver(changes => changes.forEach(c => {
  if (c.type === 'attributes') add(c.target)
  else c.addedNodes.forEach(n => n.nodeType === 1 && add(/^(STYLE|LINK)$/.test(n.tagName) ? document.body : n))
}))

function apply(choice) {
  dark = choice === 'dark' || (choice === 'system' && media.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
  observer.disconnect()
  if (!dark) {
    ATTRS.forEach(a => document.querySelectorAll(`[${a}]`).forEach(e => e.removeAttribute(a)))
    return
  }
  if (!sheet.isConnected) {
    document.head.appendChild(sheet)
    rules.clear()
    // banners must not inherit the light text used around them
    sheet.sheet.insertRule(`html[data-theme="dark"] :is(${KEEP}){color:#17211b;color-scheme:light}`)
    sheet.sheet.insertRule('html[data-dk-reading] * { transition: none !important }')
    sheet.sheet.insertRule('html[data-theme="dark"] :is(.hero-banner-wrap, .soko-hero-section, :has(> .hero-banner-wrap)) { background: #101612 !important }', sheet.sheet.cssRules.length)
  }
  observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style'] })
  add(document.body)
}

export function setTheme(choice) {
  try { localStorage.setItem(KEY, choice) } catch { /* storage blocked: applies until reload */ }
  apply(choice)
}

apply(getTheme())
let resizeTimer
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer)
  resizeTimer = setTimeout(() => dark && add(document.body), 150)
})
media.addEventListener('change', () => apply(getTheme()))
