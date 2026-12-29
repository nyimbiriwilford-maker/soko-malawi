/**
 * Single source of truth for what each listing type asks for.
 * Category-specific values are saved in listings.attributes (jsonb).
 * To add a field, add it here. No database migration is needed.
 */

export const CATEGORIES = [
  { key: 'Vehicles',    emoji: '🚗', hint: 'Cars, bikes, parts' },
  { key: 'Property',    emoji: '🏠', hint: 'Houses, land, rentals' },
  { key: 'Electronics', emoji: '📱', hint: 'Phones, laptops, TVs' },
  { key: 'Furniture',   emoji: '🛋️', hint: 'Home and office' },
  { key: 'Clothing',    emoji: '👗', hint: 'Fashion and shoes' },
  { key: 'Agriculture', emoji: '🌾', hint: 'Livestock and farm' },
  { key: 'Food',        emoji: '🍲', hint: 'Produce and catering' },
  { key: 'Services',    emoji: '🛠️', hint: 'Skills you offer' },
]

export const SUBCATEGORIES = {
  Vehicles:    ['Cars', 'Motorcycles', 'Trucks & Vans', 'Auto Parts', 'Bicycles', 'Other Vehicles'],
  Property:    ['Houses for Sale', 'Houses for Rent', 'Land & Plots', 'Commercial Property', 'Apartments', 'Short Stays'],
  Electronics: ['Phones & Tablets', 'Laptops & Computers', 'TVs & Audio', 'Cameras', 'Accessories', 'Other Electronics'],
  Furniture:   ['Sofas & Chairs', 'Beds & Mattresses', 'Tables & Desks', 'Cabinets & Shelves', 'Office Furniture', 'Other Furniture'],
  Clothing:    ["Men's Wear", "Women's Wear", "Kids' Wear", 'Shoes', 'Bags & Accessories', 'Traditional Wear'],
  Agriculture: ['Livestock', 'Farm Equipment', 'Seeds & Fertilizer', 'Crops & Produce', 'Poultry', 'Other Agriculture'],
  Food:        ['Fresh Produce', 'Packaged Foods', 'Beverages', 'Baked Goods', 'Catering', 'Other Food'],
  Services:    ['Home Services', 'Beauty & Wellness', 'Repairs & Maintenance', 'Events & Rentals', 'Professional Services', 'Other Services'],
}

export const CONDITIONS = [
  { key: 'new',       label: 'Brand New' },
  { key: 'like_new',  label: 'Like New' },
  { key: 'used_good', label: 'Used - Good' },
  { key: 'used_fair', label: 'Used - Fair' },
  { key: 'for_parts', label: 'For Parts' },
]

export const MAX_CUSTOM = 8
export const MAX_CUSTOM_LABEL = 30
export const MAX_CUSTOM_VALUE = 100

/* ── field helpers ── */
const text   = (key, label, o = {}) => ({ key, label, type: 'text', ...o })
const num    = (key, label, o = {}) => ({ key, label, type: 'number', ...o })
const chips  = (key, label, options, o = {}) => ({ key, label, type: 'chips', options, ...o })
const multi  = (key, label, options, o = {}) => ({ key, label, type: 'multi', options, ...o })
const pick   = (key, label, options, o = {}) => ({ key, label, type: 'select', options, ...o })
const list   = (key, label, suggestions, o = {}) => ({ key, label, type: 'text', suggestions, ...o })
const date   = (key, label, o = {}) => ({ key, label, type: 'date', ...o })
const req = { required: true }

const THIS_YEAR = new Date().getFullYear()

/* ── shared fields ── */
const carMakes = ['Toyota', 'Nissan', 'Mazda', 'Honda', 'Mitsubishi', 'Suzuki', 'Subaru', 'Isuzu', 'Ford', 'Volkswagen', 'Mercedes-Benz', 'BMW', 'Hyundai', 'Kia', 'Land Rover']
const year         = num('year', 'Year', { ...req, min: 1950, max: THIS_YEAR + 1, placeholder: 'e.g. 2012', plain: true })
const colour       = text('colour', 'Colour', { placeholder: 'e.g. Silver' })
const usage        = chips('usage', 'Used in', ['Foreign used', 'Locally used'], { usedOnly: true })
const registration = chips('registration', 'Registration', ['Registered', 'Not registered'])
const mileage      = num('mileage', 'Mileage', { suffix: 'km', min: 0, placeholder: 'e.g. 85000' })
const transmission = chips('transmission', 'Transmission', ['Automatic', 'Manual'], req)
const fuel         = chips('fuel', 'Fuel', ['Petrol', 'Diesel', 'Hybrid', 'Electric'], req)
const engine       = num('engine_cc', 'Engine size', { suffix: 'cc', min: 0, placeholder: 'e.g. 1500', plain: true })
const drive        = chips('drive', 'Drive', ['2WD', '4WD / AWD'])
const duty         = chips('duty', 'Duty', ['Duty paid', 'Not paid'])

const size = (unitOptions) => [
  num('size', 'Size', { ...req, min: 0, placeholder: 'e.g. 30' }),
  chips('size_unit', 'Size unit', unitOptions, req),
]
const water       = chips('water', 'Water', ['Water board', 'Borehole', 'Communal', 'None'])
const electricity = chips('electricity', 'Electricity', ['ESCOM', 'Solar', 'ESCOM + Solar', 'None'])
const titleType   = chips('title_type', 'Title', ['Freehold', 'Leasehold', 'Customary', 'In process'])
const house = [
  chips('bedrooms', 'Bedrooms', ['1', '2', '3', '4', '5+'], req),
  chips('bathrooms', 'Bathrooms', ['1', '2', '3', '4+']),
  chips('furnished', 'Furnishing', ['Furnished', 'Semi-furnished', 'Unfurnished']),
  water, electricity,
  multi('features', 'Features', ['Wall fence', 'Parking', 'Garden', 'Servant quarters', 'Kitchen cabinets', 'Geyser', 'Security guard']),
]
const rental = [
  chips('advance', 'Advance required', ['1 month', '3 months', '6 months', '12 months']),
  date('available_from', 'Available from'),
]

const supply = (units) => [
  pick('unit', 'Sold per', units, req),
  num('quantity', 'Quantity available', { min: 0, placeholder: 'e.g. 20' }),
  num('min_order', 'Minimum order', { min: 0, placeholder: 'e.g. 1' }),
  chips('delivery', 'Delivery', ['Pickup only', 'Can deliver']),
]

const electronicsBrand = (suggestions) => [
  list('brand', 'Brand', suggestions, req),
  text('model', 'Model', { ...req, placeholder: 'e.g. Galaxy A15' }),
]

const serviceFields = [
  text('service_area', 'Areas you serve', { ...req, placeholder: 'e.g. Lilongwe, Area 25 to Kanengo' }),
  chips('experience', 'Experience', ['Under 1 year', '1–3 years', '3–5 years', '5+ years']),
  multi('days', 'Days available', ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']),
]

/* ── per-subcategory definitions ──
   fields     : what the Details step asks
   condition  : ask for item condition
   priceLabel : wording on the Price step
   priceUnit  : shown after the price (saved as attributes.price_unit)
   unitFrom   : take the price unit from this field instead
   bulk       : allow quantity price tiers
   booking    : allow hourly / daily / weekly rates
   photos     : suggested shots
*/
const DEF = {
  'Cars': {
    condition: true, titleHint: 'e.g. Toyota Vitz 2012, silver', priceLabel: 'Asking price',
    photos: ['Front', 'Back', 'Both sides', 'Dashboard', 'Seats', 'Engine'],
    fields: [
      list('make', 'Make', carMakes, req),
      text('model', 'Model', { ...req, placeholder: 'e.g. Vitz, Hilux, X-Trail' }),
      year, { ...mileage, required: true }, transmission, fuel, usage, engine,
      pick('body_type', 'Body type', ['Hatchback', 'Sedan', 'SUV', 'Station wagon', 'Pickup', 'Minibus', 'Coupe']),
      colour, drive, registration, duty,
    ],
  },
  'Trucks & Vans': {
    condition: true, titleHint: 'e.g. Isuzu Elf 3 tonne, 2008', priceLabel: 'Asking price',
    photos: ['Front', 'Back', 'Both sides', 'Load area', 'Dashboard', 'Engine'],
    fields: [
      list('make', 'Make', carMakes, req),
      text('model', 'Model', { ...req, placeholder: 'e.g. Canter, Hiace, Elf' }),
      year, { ...mileage, required: true }, transmission, fuel, usage, engine,
      num('load_capacity', 'Load capacity', { suffix: 'tonnes', min: 0 }),
      num('seats', 'Seats', { min: 1 }),
      colour, drive, registration, duty,
    ],
  },
  'Motorcycles': {
    condition: true, titleHint: 'e.g. TVS HLX 125, 2022', priceLabel: 'Asking price',
    photos: ['Left side', 'Right side', 'Dashboard', 'Engine', 'Tyres'],
    fields: [
      list('make', 'Make', ['TVS', 'Bajaj', 'Honda', 'Yamaha', 'Lifan', 'Haojue', 'Suzuki'], req),
      text('model', 'Model', { ...req, placeholder: 'e.g. HLX 125, Boxer' }),
      year, { ...engine, required: true }, mileage, usage, registration, colour,
    ],
  },
  'Auto Parts': {
    condition: true, titleHint: 'e.g. Toyota Vitz headlight, left', priceLabel: 'Price per item',
    photos: ['The part', 'Part number', 'Any damage'],
    fields: [
      text('part_type', 'Part', { ...req, placeholder: 'e.g. Headlight, gearbox' }),
      text('fits', 'Fits which vehicle', { placeholder: 'e.g. Toyota Vitz 2005–2010' }),
      text('part_number', 'Part number'),
    ],
  },
  'Bicycles': {
    condition: true, titleHint: 'e.g. Humber bicycle, strong frame', priceLabel: 'Asking price',
    photos: ['Full side view', 'Wheels', 'Chain and gears'],
    fields: [
      chips('bike_type', 'Type', ['Ordinary', 'Mountain', 'Road', 'Kids'], req),
      text('brand', 'Brand', { placeholder: 'e.g. Humber, Phoenix' }),
      text('frame_size', 'Frame or wheel size', { placeholder: 'e.g. 26 inch' }),
    ],
  },

  'Houses for Sale': {
    titleHint: 'e.g. 3 bedroom house in Area 49', priceLabel: 'Sale price',
    photos: ['Front', 'Sitting room', 'Bedrooms', 'Kitchen', 'Bathroom', 'Yard'],
    fields: [...house, num('plot_size', 'Plot size', { suffix: 'm²', min: 0 }), titleType],
  },
  'Houses for Rent': {
    titleHint: 'e.g. 2 bedroom house in Chilinde', priceLabel: 'Monthly rent', priceUnit: 'per month',
    photos: ['Front', 'Sitting room', 'Bedrooms', 'Kitchen', 'Bathroom', 'Yard'],
    fields: [...house, ...rental],
  },
  'Apartments': {
    titleHint: 'e.g. 2 bedroom apartment in Area 43',
    priceLabel: (a) => (a.offer === 'For sale' ? 'Sale price' : 'Monthly rent'),
    priceUnit: (a) => (a.offer === 'For sale' ? '' : 'per month'),
    photos: ['Building', 'Sitting room', 'Bedrooms', 'Kitchen', 'Bathroom'],
    fields: [chips('offer', 'Offer', ['For rent', 'For sale'], req), ...house, ...rental.map((f) => ({ ...f, showIf: (a) => a.offer !== 'For sale' }))],
  },
  'Land & Plots': {
    titleHint: 'e.g. 30 x 40 plot in Area 46', priceLabel: 'Sale price',
    photos: ['Whole plot', 'Boundaries', 'Access road', 'Title document (hide ID numbers)'],
    fields: [
      ...size(['m²', 'acres', 'hectares']), titleType,
      chips('land_use', 'Use', ['Residential', 'Commercial', 'Farming', 'Industrial']),
      chips('road_access', 'Road access', ['Tarmac', 'Gravel', 'Footpath']),
      water, electricity,
    ],
  },
  'Commercial Property': {
    titleHint: 'e.g. Shop space in Old Town',
    priceLabel: (a) => (a.offer === 'For rent' ? 'Monthly rent' : 'Sale price'),
    priceUnit: (a) => (a.offer === 'For rent' ? 'per month' : ''),
    photos: ['Street view', 'Inside', 'Parking', 'Toilets'],
    fields: [
      chips('offer', 'Offer', ['For rent', 'For sale'], req),
      chips('property_type', 'Type', ['Shop', 'Office', 'Warehouse', 'Lodge', 'Other'], req),
      ...size(['m²', 'acres']), water, electricity,
      multi('features', 'Features', ['Parking', 'Wall fence', 'Security guard', 'Storage']),
    ],
  },
  'Short Stays': {
    titleHint: 'e.g. Self-catering room near Lake Malawi', priceLabel: 'Price per night', priceUnit: 'per night', booking: true,
    photos: ['Room', 'Bathroom', 'Outside', 'Kitchen'],
    fields: [
      chips('guests', 'Guests', ['1', '2', '3–4', '5+'], req),
      chips('bedrooms', 'Bedrooms', ['1', '2', '3', '4+']),
      multi('amenities', 'Amenities', ['Wi-Fi', 'Hot water', 'Breakfast', 'Parking', 'TV', 'Air conditioning', 'Kitchen', 'Backup power']),
    ],
  },

  'Phones & Tablets': {
    condition: true, bulk: true, titleHint: 'e.g. Samsung Galaxy A15, 128GB', priceLabel: 'Price',
    photos: ['Screen on', 'Back', 'Sides', 'About phone page', 'Box and charger'],
    fields: [
      ...electronicsBrand(['Samsung', 'Apple', 'Tecno', 'Itel', 'Infinix', 'Xiaomi', 'Huawei', 'Nokia', 'Oppo']),
      chips('storage', 'Storage', ['32GB', '64GB', '128GB', '256GB', '512GB+'], req),
      chips('ram', 'RAM', ['2GB', '3GB', '4GB', '6GB', '8GB', '12GB+']),
      num('battery_health', 'Battery health', { suffix: '%', min: 0, max: 100 }),
      chips('sim', 'SIM', ['Single SIM', 'Dual SIM']),
      chips('network', 'Network', ['3G', '4G', '5G']),
      colour,
    ],
  },
  'Laptops & Computers': {
    condition: true, bulk: true, titleHint: 'e.g. HP EliteBook 840, i5, 8GB', priceLabel: 'Price',
    photos: ['Screen on', 'Keyboard', 'Back', 'Ports', 'System information page'],
    fields: [
      ...electronicsBrand(['HP', 'Dell', 'Lenovo', 'Apple', 'Acer', 'Asus', 'Toshiba']),
      text('processor', 'Processor', { placeholder: 'e.g. Core i5 8th gen' }),
      chips('ram', 'RAM', ['4GB', '8GB', '16GB', '32GB+'], req),
      chips('storage', 'Storage', ['128GB', '256GB', '512GB', '1TB+'], req),
      chips('drive_type', 'Drive type', ['SSD', 'HDD']),
      text('screen', 'Screen size', { placeholder: 'e.g. 14 inch' }),
    ],
  },
  'TVs & Audio': {
    condition: true, bulk: true, titleHint: 'e.g. Hisense 43 inch smart TV', priceLabel: 'Price',
    photos: ['Turned on', 'Back and ports', 'Remote'],
    fields: [
      list('brand', 'Brand', ['Hisense', 'Samsung', 'LG', 'Sony', 'TCL', 'Skyworth'], req),
      text('model', 'Model'),
      text('screen', 'Screen size', { placeholder: 'e.g. 43 inch' }),
      multi('features', 'Features', ['Smart TV', 'Bluetooth', 'Remote included', 'Decoder included']),
    ],
  },
  'Cameras': {
    condition: true, titleHint: 'e.g. Canon EOS 700D with lens', priceLabel: 'Price',
    photos: ['Front', 'Back screen', 'Lens', 'Accessories'],
    fields: [...electronicsBrand(['Canon', 'Nikon', 'Sony', 'Fujifilm']), text('lens', 'Lens'), text('included', "What's included")],
  },
  'Accessories': {
    condition: true, bulk: true, titleHint: 'e.g. Original Samsung fast charger', priceLabel: 'Price per item',
    photos: ['The item', 'Packaging'],
    fields: [text('brand', 'Brand'), text('fits', 'Works with', { placeholder: 'e.g. iPhone 11 and above' })],
  },

  'Services': {
    titleHint: 'e.g. Plumbing and drain repairs', priceLabel: 'Your rate', unitFrom: 'rate_unit', booking: true,
    photos: ['Your past work', 'Before and after', 'You at work'],
    fields: [chips('rate_unit', 'Charged', ['per hour', 'per day', 'per job'], req), ...serviceFields],
  },
}

const clothingFields = (sizes) => [
  chips('size', 'Size', sizes, req),
  text('brand', 'Brand'),
  colour,
]
const furniture = {
  condition: true, bulk: true, titleHint: 'e.g. 5 seater sofa set', priceLabel: 'Price (item or set)',
  photos: ['Front', 'Side', 'Close-up of material', 'Any damage'],
  fields: [
    pick('material', 'Material', ['Wood', 'Metal', 'Fabric', 'Leather', 'Plastic', 'Glass', 'Mixed']),
    text('dimensions', 'Dimensions', { placeholder: 'e.g. 2m x 1m' }),
    num('pieces', 'Number of pieces', { min: 1 }),
    colour,
  ],
}
const clothing = (sizes, extra = []) => ({
  condition: true, bulk: true, titleHint: 'e.g. Navy blue suit, barely worn', priceLabel: 'Price per item',
  photos: ['Front', 'Back', 'Label', 'Being worn'],
  fields: [...extra, ...clothingFields(sizes)],
})
const LETTER_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Free size']
const gender = chips('gender', 'For', ['Men', 'Women', 'Unisex', 'Kids'])

Object.assign(DEF, {
  'Sofas & Chairs': furniture,
  'Beds & Mattresses': { ...furniture, titleHint: 'e.g. Queen size bed with mattress', fields: [chips('bed_size', 'Bed size', ['Single', 'Double', 'Queen', 'King'], req), ...furniture.fields] },
  'Tables & Desks': furniture,
  'Cabinets & Shelves': furniture,
  'Office Furniture': furniture,
  'Other Furniture': furniture,

  "Men's Wear": clothing(LETTER_SIZES),
  "Women's Wear": clothing(LETTER_SIZES),
  "Kids' Wear": clothing(['0–1 yr', '2–3 yrs', '4–6 yrs', '7–9 yrs', '10–13 yrs']),
  'Shoes': clothing(['36', '37', '38', '39', '40', '41', '42', '43', '44', '45', '46'], [gender]),
  'Bags & Accessories': { ...clothing([], []), fields: [gender, text('brand', 'Brand'), text('material', 'Material'), colour] },
  'Traditional Wear': clothing(LETTER_SIZES, [gender]),

  'Livestock': {
    titleHint: 'e.g. Boer goats, 1 year old', priceLabel: 'Price per head', priceUnit: 'per head',
    photos: ['Whole animal', 'Side view', 'The group'],
    fields: [
      list('animal', 'Animal', ['Goat', 'Cattle', 'Pig', 'Sheep', 'Rabbit'], req),
      text('breed', 'Breed'), text('age', 'Age', { placeholder: 'e.g. 8 months' }),
      chips('sex', 'Sex', ['Male', 'Female', 'Mixed']),
      num('quantity', 'Quantity available', { ...req, min: 1 }),
      chips('vaccinated', 'Vaccinated', ['Yes', 'No']),
    ],
  },
  'Poultry': {
    bulk: true, titleHint: 'e.g. Local chickens, fully grown', priceLabel: 'Price per bird', priceUnit: 'per bird',
    photos: ['The birds', 'Close-up', 'Housing'],
    fields: [
      list('animal', 'Bird', ['Local chicken', 'Broiler', 'Layer', 'Duck', 'Guinea fowl', 'Turkey'], req),
      text('age', 'Age', { placeholder: 'e.g. 6 weeks' }),
      num('quantity', 'Quantity available', { ...req, min: 1 }),
      chips('delivery', 'Delivery', ['Pickup only', 'Can deliver']),
    ],
  },
  'Farm Equipment': {
    condition: true, titleHint: 'e.g. Treadle pump', priceLabel: 'Price', photos: ['Whole item', 'Working parts', 'Any damage'],
    fields: [text('brand', 'Brand'), text('model', 'Model'), chips('power', 'Power', ['Manual', 'Petrol', 'Diesel', 'Electric', 'Solar', 'Ox-drawn'])],
  },
  'Seeds & Fertilizer': {
    bulk: true, unitFrom: 'unit', titleHint: 'e.g. Certified hybrid maize seed', priceLabel: 'Price per unit',
    photos: ['Packaging', 'Label with expiry date'],
    fields: [text('product', 'Product or variety', req), ...supply(['per kg', 'per packet', 'per 10 kg bag', 'per 25 kg bag', 'per 50 kg bag']), date('expiry', 'Expiry date')],
  },
  'Crops & Produce': {
    bulk: true, unitFrom: 'unit', titleHint: 'e.g. Dry white maize, this season', priceLabel: 'Price per unit',
    photos: ['The produce', 'Close-up', 'Bags or storage'],
    fields: [list('crop', 'Crop', ['Maize', 'Rice', 'Beans', 'Groundnuts', 'Soya', 'Potatoes', 'Cassava'], req), ...supply(['per kg', 'per pail', 'per 50 kg bag', 'per tonne']), date('harvest', 'Harvest date')],
  },
})

const food = (units, hint) => ({
  bulk: true, unitFrom: 'unit', titleHint: hint, priceLabel: 'Price per unit',
  photos: ['The food', 'Packaging', 'Portion size'],
  fields: [...supply(units), date('expiry', 'Best before')],
})
Object.assign(DEF, {
  'Fresh Produce': food(['per kg', 'per bunch', 'per basket', 'per pail', 'per 50 kg bag'], 'e.g. Fresh tomatoes from Dedza'),
  'Packaged Foods': food(['per packet', 'per carton', 'per kg', 'per bottle'], 'e.g. Pure honey, 500g'),
  'Beverages': food(['per bottle', 'per crate', 'per litre', 'per carton'], 'e.g. Fresh juice, 1 litre'),
  'Baked Goods': food(['per item', 'per dozen', 'per cake', 'per tray'], 'e.g. Birthday cakes made to order'),
  'Catering': food(['per plate', 'per person', 'per event'], 'e.g. Wedding catering, Lilongwe'),
  'Other Food': food(['per item', 'per kg', 'per packet', 'per plate'], 'e.g. Dried fish from Mangochi'),
})

const GENERIC = { condition: true, titleHint: 'What are you selling?', priceLabel: 'Price', photos: ['Front', 'Back', 'Close-up', 'Any damage'], fields: [] }

export function getListingType(category, subcategory) {
  if (!category) return GENERIC
  if (category === 'Services') return DEF.Services
  const def = DEF[subcategory]
  if (def) return def
  return { ...GENERIC, bulk: category !== 'Vehicles' }
}

const resolve = (v, a) => (typeof v === 'function' ? v(a) : v)

export const priceLabelFor = (type, a) => resolve(type.priceLabel, a) || 'Price'
export const priceUnitFor = (type, a) => (type.unitFrom ? a[type.unitFrom] : resolve(type.priceUnit, a)) || ''

/** Fields that apply right now (respects showIf and "used only"). */
export function visibleFields(type, a, condition) {
  return type.fields.filter((f) => (!f.showIf || f.showIf(a)) && !(f.usedOnly && condition === 'new'))
}

const isEmpty = (v) => v === undefined || v === null || (Array.isArray(v) ? v.length === 0 : String(v).trim() === '')

export function fieldErrors(type, a, condition) {
  const errs = {}
  for (const f of visibleFields(type, a, condition)) {
    const v = a[f.key]
    if (isEmpty(v)) {
      if (f.required) errs[f.key] = `${f.label} is required.`
      continue
    }
    if (f.type === 'number') {
      const n = Number(v)
      if (Number.isNaN(n)) errs[f.key] = `${f.label} must be a number.`
      else if (f.min !== undefined && n < f.min) errs[f.key] = `${f.label} must be at least ${f.min}.`
      else if (f.max !== undefined && n > f.max) errs[f.key] = `${f.label} cannot be more than ${f.max}.`
    }
  }
  return errs
}

/** What gets written to listings.attributes: only fields of the chosen type. */
export function buildAttributes(type, a, condition) {
  const out = {}
  for (const f of visibleFields(type, a, condition)) {
    if (isEmpty(a[f.key])) continue
    out[f.key] = f.type === 'number' ? Number(a[f.key]) : a[f.key]
  }
  const unit = priceUnitFor(type, a)
  if (unit) out.price_unit = unit
  const custom = (a.custom || [])
    .map((c) => ({ label: c.label.trim(), value: c.value.trim() }))
    .filter((c) => c.label && c.value)
    .slice(0, MAX_CUSTOM)
  if (custom.length) out.custom = custom
  return out
}

function formatValue(f, v) {
  if (Array.isArray(v)) return v.join(', ')
  if (f.type === 'date') {
    const d = new Date(`${v}T00:00:00`)
    return Number.isNaN(d.getTime()) ? v : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  }
  const shown = f.type === 'number' && !f.plain ? Number(v).toLocaleString() : String(v)
  return f.suffix ? `${shown} ${f.suffix}` : shown
}

/** [{ key, label, value }] for the preview and the listing page. */
export function attributeRows(listing) {
  const a = listing?.attributes || {}
  const type = getListingType(listing?.category, listing?.subcategory)
  const rows = type.fields
    .filter((f) => !isEmpty(a[f.key]) && f.key !== 'rate_unit' && f.key !== 'unit')
    .map((f) => ({ key: f.key, label: f.label, value: formatValue(f, a[f.key]) }))
  for (const [i, c] of (a.custom || []).entries()) {
    rows.push({ key: `custom-${i}`, label: c.label, value: c.value })
  }
  return rows
}

export const CUSTOM_SUGGESTIONS = {
  Vehicles: ['Service history', 'Reason for selling', 'Extras', 'Accident history'],
  Property: ['Nearest landmark', 'Distance to main road', 'Viewing times'],
  Electronics: ['Warranty', "What's included", 'Reason for selling'],
  Furniture: ['Reason for selling', 'Delivery', 'Age'],
  Clothing: ['Fabric', 'Measurements', 'Delivery'],
  Agriculture: ['Delivery', 'Season', 'Storage'],
  Food: ['Ingredients', 'Notice needed', 'Delivery area'],
  Services: ['Qualifications', 'Guarantee', 'Response time'],
}
