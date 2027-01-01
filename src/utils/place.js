// A place is stored as "City" (Malawi) or "City, Country" (elsewhere).
export function splitPlace(value) {
  const v = String(value || '')
  const i = v.lastIndexOf(', ')
  const city = (i < 0 ? v : v.slice(0, i)).replace(/ District$/, '')
  return { city, country: i < 0 ? 'Malawi' : v.slice(i + 2) }
}

export function joinPlace(city, country) {
  if (!city && (!country || country === 'Malawi')) return ''
  return country === 'Malawi' ? city : `${city}, ${country}`
}
