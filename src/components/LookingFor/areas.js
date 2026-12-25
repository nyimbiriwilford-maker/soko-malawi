export const areasOf = (r) => (r.cities?.length ? r.cities.filter(Boolean) : [r.city].filter(Boolean))
