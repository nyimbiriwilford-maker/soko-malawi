import './theme.css'

const KEY = 'sokomw-theme'
const media = window.matchMedia('(prefers-color-scheme: dark)')

export function getTheme() {
  try { return localStorage.getItem(KEY) || 'light' } catch { return 'light' }
}

function apply(choice) {
  const dark = choice === 'dark' || (choice === 'system' && media.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
}

export function setTheme(choice) {
  try { localStorage.setItem(KEY, choice) } catch { /* storage blocked: applies until reload */ }
  apply(choice)
}

apply(getTheme())
media.addEventListener('change', () => apply(getTheme()))
