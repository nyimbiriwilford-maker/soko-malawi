/**
 * SokoMW - SearchPage.jsx
 * Modern multi-pillar search: Marketplace, Shops, Looking For, Services.
 * Reads `?q=` from URL; filters + live overlay; Lucide-style icon system.
 */

import React, {
  useEffect, useState, useMemo, useCallback, useRef,
} from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { isListingFeatured, isJobListing, rotateFeaturedFairly } from '../utils/homeUtils'
import SokoNav from '../components/SokoNav'
import NotifyMeModal from '../components/NotifyMeModal'

/* -----------------------------------------------------------------------------
   DESIGN TOKENS
----------------------------------------------------------------------------- */
const T = {
  green:   '#0F9D58',
  greenD:  '#0a7a44',
  greenDk: '#063d23',
  greenL:  '#e8f5ee',
  amber:   '#F9AB00',
  amberD:  '#c88a00',
  amberL:  '#fff8e6',
  blue:    '#1A73E8',
  blueD:   '#1557b0',
  blueL:   '#e8f0fe',
  red:     '#ea4335',
  violet:  '#7c5cff',
  violetL: '#efeaff',
  gray50:  '#f8f9fa',
  gray100: '#f1f3f4',
  gray200: '#e8eaed',
  gray300: '#dadce0',
  gray400: '#bdc1c6',
  gray500: '#9aa0a6',
  gray600: '#80868b',
  gray700: '#5f6368',
  gray800: '#3c4043',
  gray900: '#202124',
  white:   '#ffffff',
  shadow:   '0 1px 3px rgba(0,0,0,0.08), 0 4px 16px rgba(0,0,0,0.04)',
  shadowMd: '0 4px 12px rgba(0,0,0,0.1), 0 8px 28px rgba(0,0,0,0.06)',
  shadowLg: '0 8px 24px rgba(0,0,0,0.12), 0 16px 48px rgba(0,0,0,0.08)',
  radius:   '20px',
  radiusSm: '14px',
  font:        "'Inter', 'DM Sans', system-ui, sans-serif",
  fontDisplay: "'Sora', 'Inter', system-ui, sans-serif",
}

/* -----------------------------------------------------------------------------
   MODERN ICONS - Lucide-style (stroke 1.75, round caps)
----------------------------------------------------------------------------- */
const sw = 1.75
const Icon = {
  search:   (s=18) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="11" cy="11" r="7.5"/><path d="m20 20-3.5-3.5"/></svg>,
  bell:     (s=18) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6.5 8.5a5.5 5.5 0 0 1 11 0c0 6 2.5 7.5 2.5 7.5H4s2.5-1.5 2.5-7.5"/><path d="M10 19a2 2 0 0 0 4 0"/></svg>,
  bellOff:  (s=18) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M8.7 3A6 6 0 0 1 18 8c0 2.8.7 4.8 1.4 6.2M6.3 6.3C6.1 6.8 6 7.4 6 8c0 7-3 9-3 9h13.5"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/><path d="m2 2 20 20"/></svg>,
  mail:     (s=14) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>,
  pause:    (s=14) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" aria-hidden><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>,
  play:     (s=14) => <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5.5v13l11-6.5L8 5.5z"/></svg>,
  sliders:  (s=15) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M2 14h4M10 8h4M18 16h4"/></svg>,
  tag:      (s=15) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 2H2v10l9.3 9.3a1 1 0 0 0 1.4 0l7.6-7.6a1 1 0 0 0 0-1.4L12 2z"/><circle cx="7" cy="7" r="1.2" fill="currentColor" stroke="none"/></svg>,
  cash:     (s=15) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/></svg>,
  award:    (s=15) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="8" r="5.5"/><path d="M8.2 13.9 7 22l5-2.5L17 22l-1.2-8.1"/></svg>,
  shield:   (s=15) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>,
  map:      (s=15) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/></svg>,
  target:   (s=15) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/></svg>,
  crosshair:(s=15) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="12" r="8"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>,
  spinner:  (s=15) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" style={{ animation:'spin .8s linear infinite' }} aria-hidden><path d="M12 3a9 9 0 0 1 9 9"/></svg>,
  chat:     (s=18) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z"/></svg>,
  user:     (s=18) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0 1 16 0"/></svg>,
  users:    (s=18) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="3.5"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a3.5 3.5 0 0 1 0 6.74"/></svg>,
  plus:     (s=16) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M12 5v14M5 12h14"/></svg>,
  heart:    (s=16, fill='none') => <svg width={s} height={s} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M19.5 12.6 12 20l-7.5-7.4a4.6 4.6 0 0 1 6.5-6.5l1 1 1-1a4.6 4.6 0 0 1 6.5 6.5z"/></svg>,
  verify:   (s=14) => <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden><path fill="#16a34a" d="M12 0a4 4 0 0 1 3.2 1.6 4 4 0 0 1 3.6 1 4 4 0 0 1 1 3.6A4 4 0 0 1 21.4 9.4a4 4 0 0 1 0 5.2A4 4 0 0 1 19.8 17.8a4 4 0 0 1-1 3.6 4 4 0 0 1-3.6 1A4 4 0 0 1 12 24a4 4 0 0 1-3.2-1.6 4 4 0 0 1-3.6-1 4 4 0 0 1-1-3.6A4 4 0 0 1 2.6 14.6a4 4 0 0 1 0-5.2A4 4 0 0 1 4.2 6.2a4 4 0 0 1 1-3.6 4 4 0 0 1 3.6-1A4 4 0 0 1 12 0Z"/><path d="m7.5 12.5 3 3 6-7" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round"/></svg>,
  clock:    (s=13) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>,
  pin:      (s=13) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="2.5"/></svg>,
  chevR:    (s=16) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m9 18 6-6-6-6"/></svg>,
  chevL:    (s=16) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m15 18-6-6 6-6"/></svg>,
  x:        (s=14) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M18 6 6 18M6 6l12 12"/></svg>,
  check:    (s=14) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 6 9 17l-5-5"/></svg>,
  grid:     (s=16) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/></svg>,
  list:     (s=16) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>,
  shop:     (s=14) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m2 7 4-4h12l4 4"/><path d="M3 7v13a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V7"/><path d="M16 11a4 4 0 0 1-8 0"/></svg>,
  chevDown: (s=12) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6"/></svg>,
  fire:     (s=12) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 12c1-3 2.5-4.5 3.5-6.5A7 7 0 0 1 19 12a7 7 0 1 1-14 0c0-2 1-4 3-6 0 2 1 3 2 4 1-2 2-3 2-4.5 1.5 1.5 2 3.5 2 5.5z"/></svg>,
  filter:   (s=16) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M22 3H2l8 9.5V19l4 2v-8.5L22 3z"/></svg>,
  briefcase:(s=16) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/><path d="M2 13h20"/></svg>,
  wrench:   (s=16) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.1-3.1a5.5 5.5 0 0 1-7.3 7.3l-6.1 6.1a2.1 2.1 0 0 1-3-3l6.1-6.1a5.5 5.5 0 0 1 7.3-7.3l-3.1 3.1z"/></svg>,
  handshake:(s=14) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m11 17 2 2a1 1 0 1 0 3-3"/><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.9-3.9a2 2 0 0 0-2.8 0L12 11"/><path d="M2 15l6 6"/><path d="M7 8 3.5 4.5a1 1 0 0 1 0-1.4l1.1-1.1a1 1 0 0 1 1.4 0L9 5"/></svg>,
  star:     (s=13, fill='#F9AB00') => <svg width={s} height={s} viewBox="0 0 24 24" fill={fill} stroke={fill === 'none' ? 'currentColor' : fill} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17.3 6.6 19.8l1-6.1L3.2 9.4l6.1-.9L12 3z"/></svg>,
  eye:      (s=14) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>,
  phone:    (s=14) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.1-8.7A2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>,
  package:  (s=18) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m16.5 9.4-9-5.2M21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="M3.3 7 12 12l8.7-5M12 22V12"/></svg>,
  home:     (s=16) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m3 11 9-8 9 8"/><path d="M5 10v10a1 1 0 0 0 1 1h3v-6h6v6h3a1 1 0 0 0 1-1V10"/></svg>,
  sparkles: (s=16) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m12 3 1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5L12 3z"/><path d="M5 3v4M19 17v4M3 5h4M17 19h4"/></svg>,
  truck:    (s=14) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.6a1 1 0 0 0-.3-.7l-3.4-3.4A1 1 0 0 0 17.6 9H14"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/></svg>,
  layers:   (s=15) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m12 2 10 5.5-10 5.5L2 7.5 12 2z"/><path d="m2 12.5 10 5.5 10-5.5"/><path d="m2 17.5 10 5.5 10-5.5"/></svg>,
}

/* -----------------------------------------------------------------------------
   HELPERS
----------------------------------------------------------------------------- */
function formatPrice(n) {
  if (!n && n !== 0) return ''
  return `MK ${n.toLocaleString()}`
}

function distanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLon = (lon2 - lon1) * Math.PI / 180
  const a = Math.sin(dLat/2) ** 2 + Math.cos(lat1 * Math.PI/180) * Math.cos(lat2 * Math.PI/180) * Math.sin(dLon/2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function timeAgo(ts) {
  if (!ts) return ''
  const min = Math.floor((Date.now() - new Date(ts)) / 60000)
  const days = Math.floor(min / 1440)
  const say = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'} ago`
  if (min < 1) return 'Just now'
  if (min < 60) return say(min, 'min')
  if (days < 1) return say(Math.floor(min / 60), 'hour')
  if (days < 7) return say(days, 'day')
  if (days < 30) return say(Math.floor(days / 7), 'week')
  if (days < 365) return say(Math.floor(days / 30), 'month')
  return say(Math.floor(days / 365), 'year')
}

function cardPlace(l) {
  const area = (l.area || l.city || '').trim()
  const district = (l.district || '').trim()
  if (!area || !district) return area || district || 'Malawi'
  return area.toLowerCase().includes(district.toLowerCase()) ? area : `${area}, ${district}`
}

/* -----------------------------------------------------------------------------
   SEARCH TABS - one per SokoMW pillar. Each tab queries its own table;
   counts are fetched in parallel up front so badges populate without
   forcing a tab switch.
----------------------------------------------------------------------------- */
const SEARCH_TABS = [
  { key: 'listings',   label: 'Marketplace',         icon: Icon.home },
  { key: 'shops',      label: 'Shops',               icon: Icon.shop },
  { key: 'lookingfor', label: 'People Looking For',  icon: Icon.users },
  { key: 'services',   label: 'Services',            icon: Icon.wrench },
]

/* -----------------------------------------------------------------------------
   CATEGORIES (nested for sidebar checkbox tree)
----------------------------------------------------------------------------- */
const CATEGORY_TREE = [
  { key: 'Electronics', label: 'Electronics', children: [
    { key: 'Phones & Tablets',    label: 'Phones & Tablets' },
    { key: 'Laptops & Computers', label: 'Laptops & Computers' },
    { key: 'TVs & Audio',         label: 'TVs & Audio' },
    { key: 'Cameras',             label: 'Cameras' },
    { key: 'Accessories',         label: 'Accessories' },
    { key: 'Other Electronics',   label: 'Other' },
  ]},
  { key: 'Furniture', label: 'Furniture', children: [
    { key: 'Sofas & Chairs',      label: 'Sofas & Chairs' },
    { key: 'Beds & Mattresses',   label: 'Beds & Mattresses' },
    { key: 'Tables & Desks',      label: 'Tables & Desks' },
    { key: 'Cabinets & Shelves',  label: 'Cabinets & Shelves' },
    { key: 'Office Furniture',    label: 'Office Furniture' },
    { key: 'Other Furniture',     label: 'Other' },
  ]},
  { key: 'Clothing', label: 'Fashion', children: [
    { key: "Men's Wear",          label: "Men's Wear" },
    { key: "Women's Wear",        label: "Women's Wear" },
    { key: "Kids' Wear",          label: "Kids' Wear" },
    { key: 'Shoes',                label: 'Shoes' },
    { key: 'Bags & Accessories',  label: 'Bags & Accessories' },
    { key: 'Traditional Wear',    label: 'Traditional Wear' },
  ]},
  { key: 'Vehicles', label: 'Vehicles', children: [
    { key: 'Cars',        label: 'Cars' },
    { key: 'Motorcycles', label: 'Motorcycles' },
    { key: 'Trucks & Vans', label: 'Trucks & Vans' },
    { key: 'Auto Parts',  label: 'Auto Parts' },
    { key: 'Bicycles',    label: 'Bicycles' },
    { key: 'Other Vehicles', label: 'Other' },
  ]},
  { key: 'Property', label: 'Property', children: [
    { key: 'Houses for Sale', label: 'Houses for Sale' },
    { key: 'Houses for Rent', label: 'Houses for Rent' },
    { key: 'Land & Plots',    label: 'Land & Plots' },
    { key: 'Commercial Property', label: 'Commercial Property' },
    { key: 'Apartments',      label: 'Apartments' },
    { key: 'Short Stays',     label: 'Short Stays' },
  ]},
  { key: 'Agriculture', label: 'Agriculture', children: [
    { key: 'Livestock',        label: 'Livestock' },
    { key: 'Farm Equipment',   label: 'Farm Equipment' },
    { key: 'Seeds & Fertilizer', label: 'Seeds & Fertilizer' },
    { key: 'Crops & Produce',  label: 'Crops & Produce' },
    { key: 'Poultry',          label: 'Poultry' },
    { key: 'Other Agriculture', label: 'Other' },
  ]},
  { key: 'Food', label: 'Food', children: [
    { key: 'Fresh Produce',   label: 'Fresh Produce' },
    { key: 'Packaged Foods',  label: 'Packaged Foods' },
    { key: 'Beverages',       label: 'Beverages' },
    { key: 'Baked Goods',     label: 'Baked Goods' },
    { key: 'Catering',        label: 'Catering' },
    { key: 'Other Food',      label: 'Other' },
  ]},
  { key: 'Services', label: 'Services', children: [
    { key: 'Home Services',           label: 'Home Services' },
    { key: 'Beauty & Wellness',       label: 'Beauty & Wellness' },
    { key: 'Repairs & Maintenance',   label: 'Repairs & Maintenance' },
    { key: 'Events & Rentals',        label: 'Events & Rentals' },
    { key: 'Professional Services',   label: 'Professional Services' },
    { key: 'Other Services',          label: 'Other' },
  ]},
  { key: 'Other', label: 'Other' },
]

const SUBCAT_PARENT = CATEGORY_TREE.reduce((map, node) => {
  (node.children || []).forEach(child => { map[child.key] = node.key })
  return map
}, {})

const CONDITIONS = [
  { key: 'new',        label: 'Brand New' },
  { key: 'like_new',   label: 'Like New' },
  { key: 'used_good',  label: 'Used - Good' },
  { key: 'used_fair',  label: 'Used - Fair' },
  { key: 'for_parts',  label: 'For Parts' },
]

const AVAILABILITY_OPTIONS = [
  { key: 'in_stock',      label: 'In Stock' },
  { key: 'made_to_order', label: 'Made to Order' },
  { key: 'not_available', label: 'Not Available' },
]

const ALL_DISTRICTS = [
  'All Districts','Lilongwe','Blantyre','Mzuzu','Zomba','Kasungu',
  'Mangochi','Salima','Dedza','Ntchisi','Dowa','Karonga',
  'Nkhata Bay','Rumphi','Mzimba','Nkhotakota','Ntcheu',
  'Balaka','Machinga','Chiradzulu','Thyolo','Mulanje','Phalombe',
  'Chikwawa','Nsanje','Mwanza','Neno','Likoma',
]

/* -----------------------------------------------------------------------------
   GLOBAL STYLES
----------------------------------------------------------------------------- */
function GlobalStyles() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700;800&family=Inter:wght@400;500;600;700&display=swap');
      *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
      body { background: #f8f9fa; }
      .sp-root {
        font-family: ${T.font}; background: #f8f9fa; color: ${T.gray900};
        min-height: 100vh; min-height: 100dvh;
        overflow-x: clip; width: 100%;
      }
      @media (max-width: 900px) {
        .sp-root {
          padding-bottom: calc(72px + env(safe-area-inset-bottom, 0px));
        }
      }
      .sp-root button { font-family: inherit; -webkit-tap-highlight-color: transparent; }
      .sp-root input, .sp-root select, .sp-root textarea {
        font-family: inherit;
        font-size: 16px; /* prevents iOS focus zoom */
      }
      .sp-page {
        max-width: 1400px; margin: 0 auto; padding: 0 20px;
        width: 100%; box-sizing: border-box;
      }
      .sp-scroll::-webkit-scrollbar { display: none; }
      .sp-scroll { -ms-overflow-style: none; scrollbar-width: none; }

      /* Thin visible scrollbar for the sticky filter sidebar */

      @keyframes fadeUp   { from { opacity:0; transform:translateY(14px); } to { opacity:1; transform:translateY(0); } }
      @keyframes shimmer  { 0% { background-position:-600px 0; } 100% { background-position:600px 0; } }
      @keyframes badgePop { 0% { transform:scale(.7); opacity:0; } 70% { transform:scale(1.1); } 100% { transform:scale(1); opacity:1; } }
      @keyframes spin { from { transform:rotate(0deg); } to { transform:rotate(360deg); } }




      @keyframes spin { from { transform:rotate(0deg); } to { transform:rotate(360deg); } }

      .skeleton {
        background: linear-gradient(90deg,#f0f0f0 25%,#e8e8e8 50%,#f0f0f0 75%);
        background-size: 600px 100%; animation: shimmer 1.4s infinite; border-radius:10px;
      }

      /* nav */
      .sp-nav-glass {
        position: sticky; top:0; z-index:100;
        backdrop-filter: blur(20px) saturate(1.8); -webkit-backdrop-filter: blur(20px) saturate(1.8);
        background: rgba(255,255,255,.96); border-bottom:1px solid rgba(0,0,0,.07);
        box-shadow: 0 1px 0 rgba(0,0,0,.04), 0 4px 20px rgba(0,0,0,.04);
        padding-top: env(safe-area-inset-top, 0px);
      }
      .sp-nav-desktop { display: flex; }
      .sp-nav-mobile  { display: none; }
      .sp-nav-pillars { display: block; }
      .sp-search-field {
        flex:1; display:flex; align-items:center;
        background:${T.gray100}; border:1.5px solid transparent; border-radius:50px;
        padding:4px 4px 4px 14px; min-height:42px; min-width:0;
        transition: border-color .2s, background .2s, box-shadow .2s;
      }
      .sp-search-field.is-focused {
        background:#fff; border-color:${T.green};
        box-shadow: 0 0 0 3px rgba(15,157,88,0.10);
      }
      .sp-search-field input {
        flex:1; border:none; background:transparent; outline:none;
        font-size:16px; color:${T.gray900}; min-width:0; width:100%;
      }
      .sp-search-go {
        flex-shrink:0; background:${T.green}; color:#fff; border:none; border-radius:50px;
        height:34px; padding:0 16px; font-size:13.5px; font-weight:700; cursor:pointer;
      }
      .sp-search-go-icon {
        display:none; flex-shrink:0; width:36px; height:36px; border-radius:50%;
        background:${T.green}; color:#fff; border:none; align-items:center; justify-content:center; cursor:pointer;
      }
      @media (max-width:900px) {
        .sp-search-go { display: none !important; }
        .sp-search-go-icon { display: flex !important; }
        .sp-search-field {
          min-height: 44px;
          padding: 4px 4px 4px 12px;
          border-radius: 14px;
        }
      }

      /* Results grid - marketplace product cards */
      .sp-results-grid.grid-modern {
        display:grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap:16px;
      }
      @media (max-width:1100px) {
        .sp-results-grid.grid-modern { grid-template-columns: repeat(3, minmax(0, 1fr)); gap:14px; }
      }
      @media (max-width:900px) {
        .sp-results-grid.grid-modern { grid-template-columns: repeat(2, minmax(0, 1fr)); gap:12px; }
      }

      /* filter sidebar */
      .sp-sidebar { width: 250px; flex-shrink: 0; }

      .sp-chips { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:12px; }
      .sp-chips button { display:inline-flex; align-items:center; gap:6px; height:32px; padding:0 12px; border-radius:50px; border:1px solid ${T.gray200}; background:#fff; font-size:12.5px; font-weight:600; color:${T.gray800}; cursor:pointer; }
      .sp-chips button.clear { border:none; background:none; color:${T.red}; }

      /* generic row card (jobs / services / shops / requests) */
      .sp-row-card {
        background:#fff; border-radius:14px; border:1px solid ${T.gray100};
        box-shadow:${T.shadow}; padding:14px 16px; display:flex; align-items:center; gap:14px;
        cursor:pointer; transition: transform .2s, box-shadow .2s, border-color .2s;
        animation: fadeUp .4s ease both;
      }
      .sp-row-card:hover { transform:translateY(-3px); box-shadow:${T.shadowMd}; border-color:${T.gray200}; }

      /* pagination */
      .sp-page-btn {
        width:36px; height:36px; border-radius:8px; border:1.5px solid ${T.gray200};
        background:#fff; display:flex; align-items:center; justify-content:center;
        font-size:13.5px; font-weight:600; color:${T.gray700}; cursor:pointer;
        transition:all .15s;
      }
      .sp-page-btn:hover { border-color:${T.green}; color:${T.green}; background:${T.greenL}; }
      .sp-page-btn.active { background:${T.green}; border-color:${T.green}; color:#fff; }
      .sp-page-btn:disabled { opacity:.4; cursor:not-allowed; }

      /* sort/view bar */
      .sp-sort-select {
        appearance:none; border:1.5px solid ${T.gray200}; border-radius:10px;
        padding:8px 32px 8px 12px; font-size:13px; font-weight:600;
        color:${T.gray800}; background:#fff; cursor:pointer;
        background-image: url("data:image/svg+xml,%3Csvg width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%235f6368' stroke-width='2.5' stroke-linecap='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E");
        background-repeat: no-repeat; background-position: right 10px center;
        outline:none; transition:border-color .15s;
      }
      .sp-sort-select:hover { border-color:${T.green}; }

      /* mobile filter drawer */
      @keyframes slideInLeft { from { transform:translateX(-100%); } to { transform:translateX(0); } }
      @keyframes slideInUp { from { transform:translateY(100%); } to { transform:translateY(0); } }
      @media (max-width:900px) {
      }

      @media(max-width:900px) {
        .sp-sidebar { display:none !important; }
        .sp-mobile-filter-btn { display:inline-flex !important; }
        .sp-results-grid.grid-4 { grid-template-columns:repeat(2,1fr) !important; }
        .sp-page { padding: 0 14px !important; }
        .sp-nav-desktop { display: none !important; }
        .sp-nav-mobile  { display: flex !important; }
        .sp-main-cols { gap: 0 !important; padding-top: 12px !important; padding-bottom: 24px !important; }
        .sp-live-grid { grid-template-columns: 1fr !important; }
      }
      @media(max-width:540px) {
        .sp-results-grid.grid-4,
        .sp-results-grid.grid-modern {
          grid-template-columns: repeat(2, minmax(0,1fr)) !important;
          gap: 8px !important;
        }
        .sp-results-grid.list-mode { grid-template-columns:1fr !important; }
        .sp-page-btn { width: 40px; height: 40px; }
        .sp-row-card { padding: 12px !important; gap: 10px !important; }
        /* Compact product card body on phones */
      }
      .sp-head { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:16px 0 8px; }
      .sp-head h1 { font-size:20px; font-weight:700; letter-spacing:-.3px; min-width:0; overflow-wrap:anywhere; }
      .sp-head h1 span { color:${T.greenD}; }
      .sp-bell { flex:0 0 40px; height:40px; border-radius:50%; border:1px solid ${T.gray200}; background:#fff; color:${T.gray800}; display:flex; align-items:center; justify-content:center; cursor:pointer; }
      .sp-ptabs { display:flex; gap:22px; overflow-x:auto; scrollbar-width:none; border-bottom:1px solid ${T.gray200}; }
      .sp-ptab { flex-shrink:0; background:none; border:none; border-bottom:2px solid transparent; padding:10px 0; font-size:14px; font-weight:600; color:${T.gray600}; cursor:pointer; }
      .sp-ptab.active { color:${T.greenD}; border-bottom-color:${T.green}; }
      .sp-ptab em { font-style:normal; font-weight:500; margin-left:6px; color:${T.gray500}; }
      .sp-controls { display:flex; justify-content:space-between; gap:10px; margin-bottom:12px; }
      .sp-control { align-items:center; justify-content:center; gap:6px; height:40px; padding:0 16px; border-radius:10px; border:1px solid ${T.gray200}; background:#fff; font-size:13px; font-weight:600; cursor:pointer; }
      .sp-control b { background:${T.green}; color:#fff; border-radius:50px; font-size:11px; padding:1px 7px; }
      .sp-root select.sp-sort { margin-left:auto; height:40px; font-size:13px; }
      .sp-pc { background:#fff; border:1px solid ${T.gray200}; border-radius:12px; overflow:hidden; cursor:pointer; min-width:0; transition:box-shadow .2s; }
      .sp-pc:hover { box-shadow:${T.shadowMd}; }
      .sp-pc-img { position:relative; aspect-ratio:1/1; background:${T.gray100}; color:${T.gray400}; display:flex; align-items:center; justify-content:center; }
      .sp-pc-img img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
      .sp-pc-tag { position:absolute; top:8px; left:8px; background:#fff; color:${T.gray900}; border-radius:6px; padding:3px 8px; font-size:11px; font-weight:700; }
      .sp-pc-tag.sale { background:${T.red}; color:#fff; }
      .sp-pc-price.sale { color:${T.red}; white-space:normal; }
      .sp-pc-price em { display:inline-block; margin-left:6px; font-size:12px; font-style:normal; font-weight:700; }
      .sp-pc-price s { display:inline-block; margin-left:6px; font-size:11px; font-weight:500; color:${T.gray500}; }
      .sp-pc-heart { position:absolute; top:8px; right:8px; width:34px; height:34px; border-radius:50%; border:none; background:rgba(255,255,255,.94); color:${T.gray700}; display:flex; align-items:center; justify-content:center; cursor:pointer; }
      .sp-pc-meta svg { flex-shrink:0; }
      @media (max-width:600px) {
        .sp-pc-heart { width:28px; height:28px; top:6px; right:6px; }
        .sp-pc-heart svg { width:14px; height:14px; }
      }
      .sp-pc-price.sale { display:flex; flex-wrap:wrap; align-items:baseline; column-gap:6px; }
      .sp-pc-was { display:inline-flex; align-items:baseline; gap:5px; white-space:nowrap; }
      .sp-pc-was s, .sp-pc-was em { margin-left:0 !important; }
      .sp-pc-heart.on { color:${T.red}; }
      .sp-pc-time { position:absolute; left:8px; bottom:8px; background:rgba(0,0,0,.62); color:#fff; border-radius:6px; padding:3px 8px; font-size:11px; font-weight:600; }
      .sp-pc-body { padding:10px 12px 12px; }
      .sp-pc-price { font-size:clamp(13px, 3.8vw, 16px); font-weight:800; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      .sp-pc-title { font-size:13.5px; color:${T.gray800}; margin:2px 0 6px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      .sp-pc-meta { display:flex; align-items:center; gap:4px; font-size:12px; color:${T.gray600}; }
      .sp-pc-meta span { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; text-transform:capitalize; }
      .sp-pc-meta i { display:flex; flex-shrink:0; }
      @media (min-width:600px) and (max-width:900px) {
        .sp-results-grid.grid-modern { grid-template-columns:repeat(3, minmax(0,1fr)) !important; gap:12px !important; }
      }
      .fs-wrap { position:fixed; inset:0; z-index:10000; display:flex; align-items:flex-end; justify-content:center; }
      .fs-shade { position:absolute; inset:0; background:rgba(0,0,0,.45); }
      .fs-sheet { position:relative; display:flex; flex-direction:column; width:100%; max-width:560px; max-height:88vh; max-height:88dvh; background:#fff; border-radius:20px 20px 0 0; animation:slideInUp .25s ease; }
      .fs-top { display:flex; align-items:center; justify-content:space-between; padding:8px 8px; border-bottom:1px solid ${T.gray200}; }
      .fs-top h2 { font-size:16px; font-weight:700; }
      .fs-top button { min-width:56px; height:44px; background:none; border:none; display:flex; align-items:center; justify-content:center; color:${T.gray800}; cursor:pointer; }
      .fs-top .fs-reset { font-size:13.5px; font-weight:700; color:${T.greenD}; }
      .fs-body { overflow-y:auto; overscroll-behavior:contain; padding:0 16px; }
      .fs-body section { padding:16px 0; }
      .fs-body section + section { border-top:1px solid ${T.gray100}; }
      .fs-body h3 { font-size:14px; font-weight:700; margin-bottom:10px; }
      .fs-body h4 { font-size:12px; font-weight:600; color:${T.gray600}; margin:14px 0 8px; }
      .fs-row { display:flex; gap:8px; }
      .fs-row + .fs-chips { margin-top:10px; }
      .fs-row select, .fs-row input { flex:1; min-width:0; width:100%; height:44px; padding:0 12px; border:1px solid ${T.gray200}; border-radius:10px; background:#fff; color:${T.gray900}; }
      .fs-chips { display:flex; flex-wrap:wrap; gap:8px; }
      .fs-chip { min-height:44px; padding:0 14px; border-radius:50px; border:1px solid ${T.gray200}; background:#fff; color:${T.gray800}; font-size:13px; font-weight:600; white-space:nowrap; cursor:pointer; }
      .fs-chip.on { background:${T.greenL}; border-color:${T.green}; color:${T.greenD}; }
      .fs-more { min-height:44px; padding:0 8px; background:none; border:none; color:${T.greenD}; font-size:13px; font-weight:700; cursor:pointer; }
      .fs-foot { padding:12px 16px calc(12px + env(safe-area-inset-bottom, 0px)); border-top:1px solid ${T.gray200}; }
      .fs-foot button { width:100%; height:48px; border:none; border-radius:12px; background:${T.green}; color:#fff; font-size:15px; font-weight:700; cursor:pointer; }
      .fs-side { width:264px; align-self:flex-start; position:sticky; top:90px; max-height:calc(100vh - 110px); display:flex; flex-direction:column; background:#fff; border:1px solid ${T.gray200}; border-radius:14px; overflow:hidden; }
      .fs-side-top { display:flex; align-items:center; justify-content:space-between; padding:14px 16px; border-bottom:1px solid ${T.gray200}; }
      .fs-side-top h2 { font-size:15px; font-weight:700; }
      .fs-side-top button { background:none; border:none; color:${T.greenD}; font-size:13px; font-weight:700; cursor:pointer; }
      .fs-side .fs-row { flex-wrap:wrap; }
      .fs-side .fs-row select { flex:1 1 100%; }
      .fs-side .fs-row input { flex:1 1 0; }
      .fs-side .fs-row select, .fs-side .fs-row input { height:38px; font-size:13px; }
      .fs-side .fs-chip { min-height:32px; padding:0 11px; font-size:12.5px; }
      .fs-side .fs-row .fs-chip { width:100%; }
      .fs-side .fs-cats { flex-direction:column; gap:2px; }
      .fs-side .fs-cats > .fs-chip { border:none; border-radius:8px; text-align:left; min-height:34px; }
      .fs-side .fs-cats > .fs-chip:hover { background:${T.gray50}; }
      .fs-side .fs-cats > .fs-chip.on { background:${T.greenL}; }
      .fs-side .fs-subs { padding:4px 0 8px 12px; }
    `}</style>
  )
}

function ShopResultCard({ shop, delay, onClick }) {
  return (
    <div className="sp-row-card" style={{ animationDelay:`${delay}s` }} onClick={onClick}>
      <div style={{ width:52, height:52, borderRadius:'50%', flexShrink:0, overflow:'hidden', background:`linear-gradient(135deg, ${T.green}, ${T.greenD})`, display:'flex', alignItems:'center', justifyContent:'center', color:'#fff', fontWeight:800, fontSize:19 }}>
        {shop.logo_url ? <img src={shop.logo_url} alt="" style={{ width:'100%', height:'100%', objectFit:'cover' }} /> : (shop.name?.[0] || 'S').toUpperCase()}
      </div>
      <div style={{ flex:1, minWidth:0 }}>
        <div style={{ display:'flex', alignItems:'center', gap:5 }}>
          <span style={{ fontSize:14, fontWeight:700, color:T.gray900 }}>{shop.name}</span>
          {shop.is_verified && Icon.verify(13)}
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:10, fontSize:11.5, color:T.gray600, marginTop:2 }}>
          <span>{shop.category || 'Shop'}</span>
          <span style={{ display:'flex', alignItems:'center', gap:3 }}>{Icon.pin(11)} {shop.city || 'Malawi'}</span>
          {shop.rating > 0 && <span style={{ display:'flex', alignItems:'center', gap:3 }}>{Icon.star(11)} {shop.rating}</span>}
        </div>
      </div>
      {Icon.chevR(16)}
    </div>
  )
}

/* -----------------------------------------------------------------------------
   SERVICE RESULT CARD - Services tab
----------------------------------------------------------------------------- */
function ServiceResultCard({ service, delay, onClick }) {
  return (
    <div className="sp-row-card" style={{ animationDelay:`${delay}s` }} onClick={onClick}>
      <div style={{ width:42, height:42, borderRadius:10, background:T.violetL, color:T.violet, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>{Icon.wrench(18)}</div>
      <div style={{ flex:1, minWidth:0 }}>
        <div style={{ fontSize:14, fontWeight:700, color:T.gray900 }}>{service.name}</div>
        <div style={{ display:'flex', alignItems:'center', gap:10, fontSize:11.5, color:T.gray600, marginTop:2, flexWrap:'wrap' }}>
          {service.category && <span>{service.category}</span>}
          <span style={{ display:'flex', alignItems:'center', gap:3 }}>{Icon.pin(11)} {service.city || 'Malawi'}</span>
          <span style={{ display:'flex', alignItems:'center', gap:3 }}>{Icon.clock(11)} {timeAgo(service.created_at)}</span>
        </div>
      </div>
      {Icon.chevR(16)}
    </div>
  )
}

/* -----------------------------------------------------------------------------
   REQUEST RESULT CARD - People Looking For tab
----------------------------------------------------------------------------- */
function RequestResultCard({ request, delay, onClick }) {
  return (
    <div className="sp-row-card" style={{ animationDelay:`${delay}s` }} onClick={onClick}>
      <div style={{ width:42, height:42, borderRadius:10, background:T.violetL, color:T.violet, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>{Icon.handshake(18)}</div>
      <div style={{ flex:1, minWidth:0 }}>
        <div style={{ display:'flex', alignItems:'center', gap:5 }}>
          <span style={{ fontSize:14, fontWeight:700, color:T.gray900, overflow:'hidden', display:'-webkit-box', WebkitLineClamp:1, WebkitBoxOrient:'vertical' }}>{request.title}</span>
          {request.urgency === 'urgent' && (
            <span style={{ background:T.red, color:'#fff', borderRadius:50, padding:'2px 7px', fontSize:9.5, fontWeight:800, flexShrink:0 }}>URGENT</span>
          )}
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:10, fontSize:11.5, color:T.gray600, marginTop:2, flexWrap:'wrap' }}>
          <span style={{ color:T.green, fontWeight:700 }}>{request.budget ? `MK ${Number(request.budget).toLocaleString()}` : 'Negotiable'}</span>
          <span style={{ display:'flex', alignItems:'center', gap:3 }}>{Icon.pin(11)} {(request.cities?.[0] || request.city) || 'Malawi'}</span>
          <span style={{ display:'flex', alignItems:'center', gap:3 }}>{Icon.clock(11)} {timeAgo(request.created_at)}</span>
        </div>
      </div>
      {Icon.chevR(16)}
    </div>
  )
}

/* -----------------------------------------------------------------------------
   SKELETON CARDS
----------------------------------------------------------------------------- */
function SkeletonCard() {
  return (
    <div style={{ background:'#fff', borderRadius:16, overflow:'hidden', border:`1px solid ${T.gray100}` }}>
      <div className="skeleton" style={{ width:'100%', aspectRatio:'4/3' }} />
      <div style={{ padding:'12px', display:'flex', flexDirection:'column', gap:8 }}>
        <div className="skeleton" style={{ height:16, width:'42%', borderRadius:6 }} />
        <div className="skeleton" style={{ height:13, width:'88%', borderRadius:6 }} />
        <div className="skeleton" style={{ height:13, width:'60%', borderRadius:6 }} />
        <div className="skeleton" style={{ height:32, width:'100%', borderRadius:10, marginTop:4 }} />
      </div>
    </div>
  )
}

function SkeletonRowCard() {
  return (
    <div style={{ background:'#fff', borderRadius:14, border:`1px solid ${T.gray100}`, padding:'14px 16px', display:'flex', alignItems:'center', gap:14 }}>
      <div className="skeleton" style={{ width:48, height:48, borderRadius:10, flexShrink:0 }} />
      <div style={{ flex:1, display:'flex', flexDirection:'column', gap:7 }}>
        <div className="skeleton" style={{ height:14, width:'40%' }} />
        <div className="skeleton" style={{ height:11, width:'65%' }} />
      </div>
    </div>
  )
}

/* -----------------------------------------------------------------------------
   EMPTY STATE — Premium No Results
----------------------------------------------------------------------------- */
const SUGGESTIONS = [
  'Different spelling or keywords',
  'Browse popular categories below',
  'View latest products just added',
]

const POPULAR_CATEGORIES = [
  { key:'Phones & Tablets', label:'Phones & Tablets', icon:'📱' },
  { key:"Men's Wear", label:"Men's Wear", icon:'👔' },
  { key:'Shoes', label:'Shoes', icon:'👟' },
  { key:'Cars', label:'Cars', icon:'🚗' },
  { key:'Furniture', label:'Furniture', icon:'🛋️' },
  { key:'Electronics', label:'Electronics', icon:'💻' },
]

function EmptyState({ query, onClearFilters, onNotify, label, user, latestProducts, navigate }) {
  const keyword = query || 'your search'
  const [imgErrors, setImgErrors] = useState({})

  return (
    <div>
      {/* — Empty result card — */}
      <div style={{ display:'flex', flexDirection:'column', padding:'40px 24px', textAlign:'center', background:'#fff', borderRadius:20, border:`1px solid ${T.gray100}`, boxShadow:T.shadow, marginBottom:16 }}>
        <div style={{ width:64, height:64, borderRadius:16, background:T.gray50, border:`1px solid ${T.gray100}`, display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 16px', color:T.gray500 }}>
          {Icon.search(26)}
        </div>
        <div style={{ fontFamily:T.fontDisplay, fontSize:17, fontWeight:800, color:T.gray900, marginBottom:6, letterSpacing:'-0.3px' }}>
          No products found for &ldquo;{keyword}&rdquo;
        </div>
        <div style={{ fontSize:13, color:T.gray600, marginBottom:18, maxWidth:360, lineHeight:1.5, margin:'0 auto 18px' }}>
          We couldn&rsquo;t find what you&rsquo;re looking for.
        </div>

        {/* — Notify Me quick action — */}
        <button type="button" onClick={onNotify}
          style={{
            width:'100%', border:'none', background:'#0F9D58', borderRadius:12,
            padding:'12px 18px', fontSize:14, fontWeight:800, color:'#fff',
            cursor:'pointer', fontFamily:'inherit', marginBottom:14,
            display:'flex', alignItems:'center', justifyContent:'center', gap:8,
            boxShadow:'0 2px 8px rgba(15,157,88,0.25)',
          }}>
          <span style={{ fontSize:18 }}>🔔</span>
          Notify me when &ldquo;{keyword}&rdquo; is available
        </button>

        <div style={{ fontSize:12, fontWeight:700, color:'#9CA3AF', marginBottom:8, textAlign:'center' }}>Or try:</div>

        <ul style={{ margin:'0 auto 14px', padding:0, listStyle:'none', textAlign:'left', display:'inline-block' }}>
          {SUGGESTIONS.map((s, i) => (
            <li key={i} style={{ display:'flex', alignItems:'center', gap:8, fontSize:12.5, color:T.gray700, lineHeight:2.2 }}>
              <span style={{ width:18, height:18, borderRadius:'50%', background:T.greenL, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0, color:T.green, fontSize:11, fontWeight:800 }}>{i + 1}</span>
              {s}
            </li>
          ))}
        </ul>

        <div style={{ display:'flex', flexWrap:'wrap', gap:8, justifyContent:'center', marginBottom:16 }}>
          <button type="button" onClick={() => navigate('/search')}
            style={{ border:'1px solid #D1D5DB', background:'#fff', borderRadius:10, padding:'9px 16px', fontSize:12, fontWeight:700, color:'#374151', cursor:'pointer', fontFamily:'inherit', display:'inline-flex', alignItems:'center', gap:6 }}>
            {Icon.grid(13)} Explore Categories
          </button>
          <button type="button" onClick={() => navigate('/search?sort=newest')}
            style={{ border:'1px solid #D1D5DB', background:'#fff', borderRadius:10, padding:'9px 16px', fontSize:12, fontWeight:700, color:'#374151', cursor:'pointer', fontFamily:'inherit', display:'inline-flex', alignItems:'center', gap:6 }}>
            {Icon.clock(13)} Latest Products
          </button>
          <button type="button" onClick={onClearFilters}
            style={{ border:'1px solid #D1D5DB', background:'#fff', borderRadius:10, padding:'9px 16px', fontSize:12, fontWeight:700, color:'#374151', cursor:'pointer', fontFamily:'inherit', display:'inline-flex', alignItems:'center', gap:6 }}>
            {Icon.sliders(13)} Clear Filters
          </button>
        </div>
      </div>

      {/* — Popular categories — */}
      <div style={{ marginBottom:16 }}>
        <div style={{ fontSize:14, fontWeight:800, color:T.gray900, marginBottom:10, letterSpacing:'-0.2px' }}>Popular categories</div>
        <div style={{ display:'flex', flexWrap:'wrap', gap:8 }}>
          {POPULAR_CATEGORIES.map(cat => (
            <button key={cat.key} type="button" onClick={() => navigate(`/search?category=${encodeURIComponent(cat.key)}`)}
              style={{ display:'inline-flex', alignItems:'center', gap:6, background:'#fff', border:`1px solid ${T.gray200}`, borderRadius:12, padding:'8px 14px', fontSize:12, fontWeight:700, color:T.gray800, cursor:'pointer', fontFamily:'inherit', transition:'all 0.15s' }}>
              <span style={{ fontSize:16 }}>{cat.icon}</span>
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* — Latest products — */}
      {latestProducts.length > 0 && (
        <div>
          <div style={{ fontSize:14, fontWeight:800, color:T.gray900, marginBottom:10, letterSpacing:'-0.2px' }}>Latest products</div>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(150px, 1fr))', gap:10 }}>
            {latestProducts.slice(0, 6).map(item => (
              <button key={item.id} type="button" onClick={() => navigate(`/listing/${item.id}`)}
                style={{ border:'none', background:'#fff', borderRadius:14, overflow:'hidden', cursor:'pointer', fontFamily:'inherit', textAlign:'left', boxShadow:'0 1px 3px rgba(0,0,0,0.06), 0 4px 12px rgba(0,0,0,0.04)', padding:0 }}>
                <div style={{ width:'100%', aspectRatio:'4/3', background:T.gray100, position:'relative', overflow:'hidden' }}>
                  {item.images?.[0] && !imgErrors[item.id] ? (
                    <img src={item.images[0]} alt="" loading="lazy"
                      onError={() => setImgErrors(p => ({ ...p, [item.id]: true }))}
                      style={{ width:'100%', height:'100%', objectFit:'cover', display:'block' }} />
                  ) : (
                    <div style={{ width:'100%', height:'100%', display:'flex', alignItems:'center', justifyContent:'center', color:T.gray400, fontSize:24 }}>📦</div>
                  )}
                </div>
                <div style={{ padding:'8px 10px 10px' }}>
                  <div style={{ fontSize:12, fontWeight:700, color:T.gray900, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', marginBottom:3 }}>{item.title}</div>
                  {item.price != null && (
                    <div style={{ fontSize:13, fontWeight:800, color:T.green }}>MK {Number(item.price).toLocaleString()}</div>
                  )}
                  {item.city && (
                    <div style={{ fontSize:10, color:T.gray500, marginTop:2 }}>{item.city}</div>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/* -----------------------------------------------------------------------------
   SEE MORE - cumulative load (20 at a time), no numbered page grid
----------------------------------------------------------------------------- */
const PAGE_SIZE = 20

function SeeMoreButton({ onClick, loading, remaining }) {
  return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:8, padding:'28px 0 12px' }}>
      <button
        type="button"
        onClick={onClick}
        disabled={loading}
        className="sp-see-more"
        style={{
          minWidth: 200, minHeight: 46, padding: '12px 28px',
          borderRadius: 14, border: `1.5px solid ${T.gray200}`,
          background: '#fff', color: T.gray900,
          fontSize: 14, fontWeight: 800, fontFamily: 'inherit',
          cursor: loading ? 'wait' : 'pointer',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
          boxShadow: '0 1px 3px rgba(0,0,0,.06)',
          opacity: loading ? 0.7 : 1,
        }}
      >
        {loading ? (
          <>{Icon.spinner(15)} Loading...</>
        ) : (
          <>See more{remaining > 0 ? ` (${Math.min(PAGE_SIZE, remaining)})` : ''}</>
        )}
      </button>
      {remaining > 0 && !loading && (
        <div style={{ fontSize: 12, color: T.gray500, fontWeight: 600 }}>
          {remaining.toLocaleString()} more available
        </div>
      )}
    </div>
  )
}

/* -----------------------------------------------------------------------------
   MAIN SEARCH PAGE COMPONENT
----------------------------------------------------------------------------- */

/* -----------------------------------------------------------------------------
   LIVE SEARCH OVERLAY
----------------------------------------------------------------------------- */
function LiveSearchOverlay({ liveQuery, setLiveQuery, liveResults, liveLoading, onClose, onCommit, navigate }) {
  const inputRef = useRef(null)

  useEffect(() => {
    // Focus and place cursor at end so user can keep typing seamlessly
    const el = inputRef.current
    if (!el) return
    el.focus()
    const len = el.value.length
    el.setSelectionRange(len, len)
  }, [])

  // Sync any characters the user typed in the nav bar before overlay mounted
  useEffect(() => {
    if (window.__sokoSearchInput__ !== undefined && window.__sokoSearchInput__ !== liveQuery) {
      setLiveQuery(window.__sokoSearchInput__)
      window.__sokoSearchInput__ = undefined
    }
  }, [])

  const total = liveResults.listings.length + liveResults.shops.length + liveResults.services.length + liveResults.requests.length

  function MoreHint({ shown, total, label, onClick }) {
    const extra = total - shown
    if (extra <= 0) return null
    return (
      <button onClick={onClick} style={{ display:'block', width:'100%', textAlign:'left', padding:'6px 18px 10px', fontSize:12, fontWeight:700, color:T.green, background:'none', border:'none', cursor:'pointer' }}>
        +{extra} more {label} →
      </button>
    )
  }

  function commit(q) {
    if (!q.trim()) return
    onCommit(q.trim())
    onClose()
  }

  return (
    <div style={{ position:'fixed', inset:0, zIndex:400, display:'flex', flexDirection:'column' }}>
      {/* Backdrop */}
      <div onClick={onClose} style={{ position:'absolute', inset:0, background:'rgba(0,0,0,.45)', backdropFilter:'blur(4px)' }} />

      {/* Panel */}
      <div style={{ position:'relative', zIndex:1, background:'#fff', width:'100%', maxWidth:680, margin:'0 auto', borderRadius:'0 0 24px 24px', boxShadow:'0 12px 48px rgba(0,0,0,.22)', display:'flex', flexDirection:'column', maxHeight:'90vh' }}>

        {/* Search input row */}
        <div style={{ display:'flex', alignItems:'center', gap:10, padding:'14px 14px', borderBottom:`1px solid ${T.gray100}`, paddingTop:'calc(14px + env(safe-area-inset-top, 0px))' }}>
          <span style={{ color:T.green, display:'flex', flexShrink:0 }}>{Icon.search(20)}</span>
          <input
            ref={inputRef}
            value={liveQuery}
            onChange={e => setLiveQuery(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') commit(liveQuery); if (e.key === 'Escape') onClose() }}
            placeholder="Search listings, shops..."
            enterKeyHint="search"
            autoComplete="off"
            style={{ flex:1, border:'none', outline:'none', fontSize:16, fontWeight:500, color:T.gray900, background:'transparent', minWidth:0 }}
          />
          {liveQuery && (
            <button type="button" onClick={() => setLiveQuery('')} aria-label="Clear" style={{ background:T.gray200, border:'none', borderRadius:'50%', width:28, height:28, display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer', color:T.gray600, flexShrink:0 }}>{Icon.x(12)}</button>
          )}
          <button type="button" onClick={onClose} style={{ background:'none', border:'none', cursor:'pointer', color:T.gray700, fontSize:14, fontWeight:700, flexShrink:0, padding:'8px 6px', minHeight:40 }}>Cancel</button>
        </div>

        {/* Results scroll area */}
        <div style={{ overflowY:'auto', flex:1 }}>
          {!liveQuery.trim() && (
            <div style={{ padding:'32px 20px', textAlign:'center', color:T.gray500, fontSize:14 }}>
              Start typing to search across all of SokoMW...
            </div>
          )}

          {liveQuery.trim() && liveLoading && (
            <div style={{ padding:'28px 20px', display:'flex', flexDirection:'column', gap:10 }}>
              {[1,2,3,4].map(i => (
                <div key={i} style={{ display:'flex', alignItems:'center', gap:12 }}>
                  <div className="skeleton" style={{ width:44, height:44, borderRadius:10, flexShrink:0 }} />
                  <div style={{ flex:1, display:'flex', flexDirection:'column', gap:6 }}>
                    <div className="skeleton" style={{ height:13, width:'55%' }} />
                    <div className="skeleton" style={{ height:11, width:'35%' }} />
                  </div>
                </div>
              ))}
            </div>
          )}

          {liveQuery.trim() && !liveLoading && total === 0 && (
            <div style={{ padding:'40px 20px', textAlign:'center' }}>
              <div style={{ width:48, height:48, borderRadius:14, background:T.gray50, color:T.gray500, display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 12px' }}>{Icon.search(22)}</div>
              <div style={{ fontSize:15, fontWeight:700, color:T.gray800, marginBottom:6 }}>No results for "{liveQuery}"</div>
              <div style={{ fontSize:13, color:T.gray500 }}>Try different keywords or check the spelling</div>
            </div>
          )}

          {liveQuery.trim() && !liveLoading && total > 0 && (
            <div style={{ padding:'8px 0 16px' }}>

              {/* Listings */}
              {liveResults.listings.length > 0 && (
                <Section label="Marketplace" iconNode={Icon.home(14)}>
                  <div className="sp-live-grid" style={{ display:'grid', gridTemplateColumns:'repeat(2,1fr)', gap:10, padding:'0 14px' }}>
                    {liveResults.listings.map(l => (
                      <div key={l.id} onClick={() => { navigate('/listing/'+l.id); onClose() }}
                        style={{ display:'flex', gap:10, alignItems:'center', cursor:'pointer', padding:'8px 10px', borderRadius:12, transition:'background .15s' }}
                        onMouseEnter={e => e.currentTarget.style.background = T.gray50}
                        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                      >
                        <div style={{ width:48, height:48, borderRadius:10, overflow:'hidden', background:T.gray100, flexShrink:0, color:T.gray400, display:'flex', alignItems:'center', justifyContent:'center' }}>
                          {l.images?.[0]
                            ? <img src={l.images[0]} alt="" style={{ width:'100%', height:'100%', objectFit:'cover' }} />
                            : Icon.package(20)
                          }
                        </div>
                        <div style={{ minWidth:0 }}>
                          <div style={{ fontSize:13, fontWeight:600, color:T.gray900, overflow:'hidden', whiteSpace:'nowrap', textOverflow:'ellipsis' }}>{l.title}</div>
                          <div style={{ fontSize:12, color:T.green, fontWeight:700 }}>{formatPrice(l.price)}</div>
                          <div style={{ fontSize:11, color:T.gray500 }}>{l.city || 'Malawi'}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                <MoreHint shown={liveResults.listings.length} total={liveResults.listingsTotal} label="listings" onClick={() => commit(liveQuery)} />
                </Section>
              )}

              {/* Shops */}
              {liveResults.shops.length > 0 && (
                <Section label="Shops" iconNode={Icon.shop(14)}>
                  {liveResults.shops.map(s => (
                    <LiveRow key={s.id} onClick={() => { navigate('/shop/'+s.slug); onClose() }}
                      avatar={s.logo_url ? <img src={s.logo_url} alt="" style={{ width:'100%', height:'100%', objectFit:'cover', borderRadius:'50%' }} /> : <span style={{ color:T.gray600, display:'flex' }}>{Icon.shop(18)}</span>}
                      title={s.name} sub={[s.category, s.city].filter(Boolean).join(' - ')}
                    />
                  ))}
                  <MoreHint shown={liveResults.shops.length} total={liveResults.shopsTotal} label="shops" onClick={() => { commit(liveQuery) }} />
                </Section>
              )}

              {/* Services */}
              {liveResults.services.length > 0 && (
                <Section label="Services" iconNode={Icon.wrench(14)}>
                  {liveResults.services.map(s => (
                    <LiveRow key={s.id} onClick={() => { navigate('/services/' + s.id); onClose() }}
                      avatar={<span style={{ color:T.violet, display:'flex' }}>{Icon.wrench(18)}</span>}
                      title={s.name} sub={[s.category, s.city].filter(Boolean).join(' - ')}
                    />
                  ))}
                  <MoreHint shown={liveResults.services.length} total={liveResults.servicesTotal} label="services" onClick={() => { navigate('/services'); onClose() }} />
                </Section>
              )}

              {/* Buyer requests */}
              {liveResults.requests.length > 0 && (
                <Section label="People Looking For" iconNode={Icon.users(14)}>
                  {liveResults.requests.map(r => (
                    <LiveRow key={r.id} onClick={() => { navigate('/looking-for'); onClose() }}
                      avatar={<span style={{ color:T.violet, display:'flex' }}>{Icon.users(18)}</span>}
                      title={r.title} sub={r.budget ? `MK ${Number(r.budget).toLocaleString()}` : 'Negotiable'}
                    />
                  ))}
                  <MoreHint shown={liveResults.requests.length} total={liveResults.requestsTotal} label="requests" onClick={() => { navigate('/looking-for'); onClose() }} />
                </Section>
              )}

              {/* See all results */}
              <div style={{ padding:'12px 14px 4px' }}>
                <button onClick={() => commit(liveQuery)}
                  style={{ width:'100%', background:T.greenL, color:T.green, border:`1.5px solid ${T.green}`, borderRadius:12, padding:'12px 0', fontSize:14, fontWeight:700, cursor:'pointer' }}>
                  See all results for "{liveQuery}" →
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function Section({ label, icon, iconNode, children }) {
  return (
    <div style={{ marginTop:8 }}>
      <div style={{ display:'flex', alignItems:'center', gap:8, padding:'8px 18px 6px', fontSize:11.5, fontWeight:800, color:T.gray500, textTransform:'uppercase', letterSpacing:'0.06em' }}>
        <span style={{ display:'flex', color:T.gray600 }}>{iconNode || icon}</span>{label}
      </div>
      {children}
    </div>
  )
}

function LiveRow({ onClick, avatar, title, sub }) {
  return (
    <div onClick={onClick}
      style={{ display:'flex', alignItems:'center', gap:12, padding:'9px 18px', cursor:'pointer', transition:'background .15s' }}
      onMouseEnter={e => e.currentTarget.style.background = T.gray50}
      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
    >
      <div style={{ width:40, height:40, borderRadius:10, background:T.gray100, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0, overflow:'hidden' }}>{avatar}</div>
      <div style={{ minWidth:0 }}>
        <div style={{ fontSize:13.5, fontWeight:600, color:T.gray900, overflow:'hidden', whiteSpace:'nowrap', textOverflow:'ellipsis' }}>{title}</div>
        {sub && <div style={{ fontSize:12, color:T.gray500, marginTop:1 }}>{sub}</div>}
      </div>
      <span style={{ marginLeft:'auto', color:T.gray400, flexShrink:0 }}>{Icon.chevR(14)}</span>
    </div>
  )
}

/* -----------------------------------------------------------------------------
FACEBOOK-STYLE LISTING CARD
----------------------------------------------------------------------------- */
function FBListingCard({ listing, onClick, liked, onToggleSave }) {
  const [imgErr, setImgErr] = useState(false)
  const km = listing._distanceKm
  const saleEnds = listing.flash_sale_expires_at || listing.flash_sale_ends_at
  const sale = Number(listing.flash_sale_price) > 0 && (!saleEnds || new Date(saleEnds) > new Date())

  // redraw the card the moment the flash sale ends
  const [, setExpired] = useState(0)
  useEffect(() => {
    if (!sale || !saleEnds) return
    const wait = Math.min(new Date(saleEnds) - Date.now() + 500, 2147483647)
    const timer = setTimeout(() => setExpired(n => n + 1), wait)
    return () => clearTimeout(timer)
  })
  const off = sale && listing.price > 0 ? Math.round((1 - listing.flash_sale_price / listing.price) * 100) : 0
  const distance = km == null ? '' : km < 1 ? `${Math.round(km * 1000)}m · ` : `${km.toFixed(1)}km · `

  return (
    <div className="sp-pc" onClick={onClick}>
      <div className="sp-pc-img">
        {listing.images?.[0] && !imgErr
          ? <img src={listing.images[0]} alt={listing.title} loading="lazy" onError={() => setImgErr(true)} />
          : Icon.package(36)}
        {isListingFeatured(listing) && <span className="sp-pc-tag">Featured</span>}
        <button type="button" className={`sp-pc-heart${liked ? ' on' : ''}`} aria-label={liked ? 'Remove from saved' : 'Save listing'}
          onClick={e => { e.stopPropagation(); onToggleSave() }}>
          {Icon.heart(16, liked ? 'currentColor' : 'none')}
        </button>
        <span className="sp-pc-time">{timeAgo(listing.created_at)}</span>
      </div>
      <div className="sp-pc-body">
        <div className={`sp-pc-price${sale ? ' sale' : ''}`}>
          {formatPrice(sale ? listing.flash_sale_price : listing.price)}
          {off > 0 && <span className="sp-pc-was"><s>{formatPrice(listing.price)}</s><em>-{off}%</em></span>}
        </div>
        <div className="sp-pc-title">{listing.title}</div>
        <div className="sp-pc-meta">
          {Icon.pin(12)}<span>{distance}{cardPlace(listing)}</span>
        </div>
      </div>
    </div>
  )
}

const PRICE_PRESETS = [
  ['Under 50K', '', '50000'],
  ['50K–500K', '50000', '500000'],
  ['500K–5M', '500000', '5000000'],
  ['Over 5M', '5000000', ''],
]

function FilterBody({
  list = false, checkedCats, setCats, priceMin, priceMax, setPrice, district, setDistrict,
  conditions, onToggleCondition, nearMe, setNearMe, locating,
}) {
  const [min, setMin] = useState(priceMin)
  const [max, setMax] = useState(priceMax)
  const [allCats, setAllCats] = useState(false)
  useEffect(() => { setMin(priceMin); setMax(priceMax) }, [priceMin, priceMax])

  const commit = () => { if (min !== priceMin || max !== priceMax) setPrice(min, max) }
  const onEnter = e => { if (e.key === 'Enter') e.currentTarget.blur() }
  const keysOf = node => [node.key, ...(node.children || []).map(c => c.key)]
  const isOn = node => keysOf(node).some(k => checkedCats.has(k))
  const without = keys => new Set([...checkedCats].filter(k => !keys.includes(k)))

  function toggleMain(node) {
    const next = without(keysOf(node))
    if (!isOn(node)) next.add(node.key)
    setCats(next)
  }
  function toggleSub(node, key) {
    const next = new Set(checkedCats)
    next.delete(node.key)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    if (!node.children.some(c => next.has(c.key))) next.add(node.key)
    setCats(next)
  }
  const chip = (label, on, onClick, key = label) => (
    <button key={key} type="button" className={`fs-chip${on ? ' on' : ''}`} aria-pressed={on} onClick={onClick}>{label}</button>
  )
  const subs = node => node.children?.length > 0 && isOn(node) && (
    <div key={node.key + '-subs'} className="fs-subs">
      {!list && <h4>{node.label}</h4>}
      <div className="fs-chips">
        {chip('All', checkedCats.has(node.key), () => setCats(without(keysOf(node)).add(node.key)))}
        {node.children.map(c => chip(c.label, checkedCats.has(c.key), () => toggleSub(node, c.key), c.key))}
      </div>
    </div>
  )
  const shown = list || allCats ? CATEGORY_TREE : CATEGORY_TREE.filter((n, i) => i < 5 || isOn(n))

  return (
    <>
      <section>
        <h3>Location</h3>
        <div className="fs-row">
          <select value={district} onChange={e => setDistrict(e.target.value)} aria-label="District">
            {ALL_DISTRICTS.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
          {chip(locating ? 'Finding...' : 'Near me', nearMe, () => !locating && setNearMe(), 'near')}
        </div>
      </section>

      <section>
        <h3>Category</h3>
        <div className="fs-chips fs-cats">
          {shown.map(n => (
            <React.Fragment key={n.key}>
              {chip(n.label, isOn(n), () => toggleMain(n))}
              {list && subs(n)}
            </React.Fragment>
          ))}
          {!list && <button type="button" className="fs-more" onClick={() => setAllCats(v => !v)}>{allCats ? 'Less' : 'More'}</button>}
        </div>
        {!list && CATEGORY_TREE.map(subs)}
      </section>

      <section>
        <h3>Price (MK)</h3>
        <div className="fs-row">
          <input type="number" inputMode="numeric" placeholder="Min" aria-label="Minimum price" value={min} onChange={e => setMin(e.target.value)} onBlur={commit} onKeyDown={onEnter} />
          <input type="number" inputMode="numeric" placeholder="Max" aria-label="Maximum price" value={max} onChange={e => setMax(e.target.value)} onBlur={commit} onKeyDown={onEnter} />
        </div>
        <div className="fs-chips">
          {PRICE_PRESETS.map(([label, lo, hi]) => {
            const on = priceMin === lo && priceMax === hi
            return chip(label, on, () => (on ? setPrice('', '') : setPrice(lo, hi)))
          })}
        </div>
      </section>

      <section>
        <h3>Condition</h3>
        <div className="fs-chips">
          {CONDITIONS.filter(c => c.key !== 'for_parts').map(c => chip(c.label, conditions.has(c.key), () => onToggleCondition(c.key)))}
        </div>
      </section>
    </>
  )
}

function FilterSheet({ onClearAll, onClose, total, loading, ...filters }) {
  useEffect(() => {
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = before }
  }, [])

  return (
    <div className="fs-wrap" role="dialog" aria-modal="true" aria-label="Filters">
      <div className="fs-shade" onClick={onClose} />
      <div className="fs-sheet">
        <header className="fs-top">
          <button type="button" onClick={onClose} aria-label="Close filters">{Icon.x(20)}</button>
          <h2>Filters</h2>
          <button type="button" className="fs-reset" onClick={onClearAll}>Reset</button>
        </header>
        <div className="fs-body">
          <FilterBody {...filters} />
        </div>
        <footer className="fs-foot">
          <button type="button" onClick={onClose}>
            {loading ? 'Searching...' : `Show ${total.toLocaleString()} result${total === 1 ? '' : 's'}`}
          </button>
        </footer>
      </div>
    </div>
  )
}

export default function SearchPage() {
  const navigate = useNavigate()
const [searchParams, setSearchParams] = useSearchParams()
const queryParam = searchParams.get('q') || ''
const categoryParam = searchParams.get('category') || ''
const categoryParamList = categoryParam ? categoryParam.split(',').filter(Boolean) : []
const locationParam = searchParams.get('location') || ''

  const [search, setSearch]       = useState(queryParam)
  const [user, setUser]           = useState(null)
  const [notifCount, setNotifCount] = useState(0)

  // -- Active tab --
  const [activeTab, setActiveTab] = useState('listings')
  const [tabCounts, setTabCounts] = useState({ listings: null, shops: null, lookingfor: null, services: null })

  // -- Results state --
  const [allResults, setAllResults] = useState([])
  const [loading, setLoading]       = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [totalCount, setTotalCount] = useState(0)
  /** Cumulative page: page 1 = 20, page 2 = 40, etc. (See more, not numbered grid) */
  const [page, setPage]             = useState(1)

  // -- Filter state (Marketplace tab only) --
  const [checkedCats, setCheckedCats]   = useState(() => new Set(categoryParamList))
  const [priceMin, setPriceMin]         = useState('')
  const [priceMax, setPriceMax]         = useState('')
  const [district, setDistrict]         = useState(() => locationParam || 'All Districts')
  const [conditions, setConditions]     = useState(new Set())
  const [delivery, setDelivery]         = useState(new Set())
  const [verifiedOnly, setVerifiedOnly] = useState(false)
  const [featuredOnly, setFeaturedOnly] = useState(false)
  const [nearMe, setNearMe]             = useState(false)
  const [locating, setLocating]         = useState(false)
  const [userCoords, setUserCoords]     = useState(null) // { lat, lng }
  const [sortBy, setSortBy]             = useState('relevance')
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false)
  
  const [notifyOpen, setNotifyOpen]             = useState(false)
  const [latestProducts, setLatestProducts]       = useState([])
  const [searchOpen, setSearchOpen]             = useState(!!searchParams.get('focus'))
  const [liveQuery, setLiveQuery]               = useState(searchParams.get('focus') ? (searchParams.get('q') || '') : '')
  const [liveResults, setLiveResults]           = useState({ listings:[], listingsTotal:0, shops:[], shopsTotal:0, services:[], servicesTotal:0, requests:[], requestsTotal:0 })
  const [liveLoading, setLiveLoading]           = useState(false)
  const liveRef                                 = useRef(null)

  // -- Applied (committed) filters - only change on "Apply" --
  const [applied, setApplied] = useState(() => ({
    cats: new Set(categoryParamList), priceMin:'', priceMax:'',
    district: locationParam || 'All Districts',
    conditions: new Set(), delivery: new Set(), verifiedOnly: false,
    featuredOnly: false, nearMe: false, userCoords: null,
  }))
  // Incrementing this guarantees the search useEffect re-fires even when
  // applied looks structurally identical (e.g. clearing already-empty filters)
  const [searchTick, setSearchTick] = useState(0)

  const [savedIds, setSavedIds] = useState(() => new Set())

  useEffect(() => {
    if (!user?.id) return
    supabase.from('listing_saves').select('listing_id').eq('user_id', user.id)
      .then(({ data }) => setSavedIds(new Set((data || []).map(r => r.listing_id))))
  }, [user?.id])

  function setSavedFlag(id, on) {
    setSavedIds(prev => {
      const next = new Set(prev)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  }

  async function toggleSave(id) {
    if (!user?.id) { navigate('/login'); return }
    const was = savedIds.has(id)
    setSavedFlag(id, !was)
    const { data, error } = await supabase.rpc('toggle_listing_save', { p_listing_id: id })
    if (error) setSavedFlag(id, was)
    else if (typeof data === 'boolean') setSavedFlag(id, data)
  }

  /* Sync URL → search input */
  useEffect(() => { setSearch(queryParam) }, [queryParam])

  /* Sync URL → category & location filters. */
  const urlFiltersSynced = useRef(false)
  const lastLocation = useRef(locationParam)
  useEffect(() => {
    if (!urlFiltersSynced.current) { urlFiltersSynced.current = true; return }
    const newCats = new Set(categoryParamList)
    setCheckedCats(newCats)
    const moved = lastLocation.current !== locationParam
    lastLocation.current = locationParam
    if (moved) setDistrict(locationParam || 'All Districts')
    setApplied(prev => ({ ...prev, cats: newCats, ...(moved && { district: locationParam || 'All Districts' }) }))
    setPage(1)
    setSearchTick(t => t + 1)
  }, [categoryParam, locationParam])

  /* Auth */
  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        setUser(user)
        supabase.from('notifications').select('*', { count:'exact', head:true }).eq('user_id', user.id).eq('read', false)
          .then(({ count }) => setNotifCount(count || 0))
      }
    })
  }, [])

  /* Near Me - request geolocation once when toggled on, then search
     immediately once coordinates resolve (no extra "Apply" click needed) */
  const geoAttempted = useRef(false)
  useEffect(() => {
    if (!nearMe) { geoAttempted.current = false; return }
    if (userCoords) return // already have it
    if (geoAttempted.current) return // already tried + failed this session, don't retry in a loop
    if (!navigator.geolocation) {
      console.error('Geolocation not supported')
      setNearMe(false)
      return
    }
    geoAttempted.current = true
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude }
        setUserCoords(coords)
        setLocating(false)
        // Search immediately now that we have real coordinates
        setPage(1)
        setApplied(prev => ({ ...prev, nearMe: true, userCoords: coords }))
        setSearchTick(t => t + 1)
        doSearch(activeTab, { cats: checkedCats, priceMin, priceMax, district, conditions, delivery, verifiedOnly, featuredOnly, nearMe: true, userCoords: coords }, sortBy, 1)
      },
      (err) => {
        console.error('Geolocation error:', err.message)
        setLocating(false)
        setNearMe(false)
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    )
  }, [nearMe, userCoords])

  /* Live search - fires 300 ms after the user stops typing */
  useEffect(() => {
    if (!liveQuery.trim()) {
      setLiveResults({ listings:[], shops:[], services:[], requests:[] })
      return
    }
    const timer = setTimeout(async () => {
      setLiveLoading(true)
      const q = liveQuery.trim()
      const safe = async (fn) => { try { return await fn() } catch { return [] } }
      const LIMITS = { listings: 4, shops: 3, services: 3, requests: 3 }

      const [
        listingsRes, shopsRes, servicesRes, requestsRes,
      ] = await Promise.all([
        safe(async () => {
          const { data, count } = await supabase.from('listings')
            .select('id,title,price,images,city,created_at,featured,is_featured,featured_until', { count: 'exact' })
            .eq('status','published').ilike('title',`%${q}%`)
            .order('featured_until', { ascending: false, nullsFirst: false })
            .order('created_at',  { ascending: false })
            .limit(LIMITS.listings)
          return { data: (data || []).filter(l => !isJobListing(l)), count: count || 0 }
        }),
        safe(async () => {
          const { data, count } = await supabase.from('shops')
            .select('id,name,slug,logo_url,city,category', { count: 'exact' })
            .eq('is_active',true).ilike('name',`%${q}%`).limit(LIMITS.shops)
          return { data: data || [], count: count || 0 }
        }),
        safe(async () => {
          const { data, count } = await supabase.from('services')
            .select('id,name,category,city', { count: 'exact' })
            .eq('status','active').ilike('name',`%${q}%`).limit(LIMITS.services)
          return { data: data || [], count: count || 0 }
        }),
        safe(async () => {
          const { data, count } = await supabase.from('buyer_requests')
            .select('id,title,budget,city', { count: 'exact' })
            .not('status','eq','fulfilled').ilike('title',`%${q}%`).limit(LIMITS.requests)
          return { data: data || [], count: count || 0 }
        }),
      ])
      setLiveResults({
        listings:      listingsRes.data,  listingsTotal:  listingsRes.count,
        shops:         shopsRes.data,     shopsTotal:     shopsRes.count,
        services:      servicesRes.data,  servicesTotal:  servicesRes.count,
        requests:      requestsRes.data,  requestsTotal:  requestsRes.count,
      })
      setLiveLoading(false)
    }, 300)
    return () => clearTimeout(timer)
  }, [liveQuery])

  /* Reset to page 1 whenever the query or active tab changes */
  useEffect(() => { setPage(1) }, [queryParam, activeTab])

  /* Search whenever query, tab, filters, sort, or page change.
     Pass current values as args so doSearch never reads stale closure state.
     Runs even with an empty query so Marketplace can be browsed/filtered
     (e.g. Near Me) without requiring a typed search term. */
  useEffect(() => {
    doSearch(activeTab, applied, sortBy, page)
  }, [queryParam, activeTab, applied, sortBy, page, searchTick])

  /* Fetch lightweight counts for every tab whenever the query changes, so
     tab badges are populated without forcing the user to click each tab. */
  useEffect(() => {
    if (!queryParam) {
      setTabCounts({ listings: null, shops: null, lookingfor: null, services: null })
      return
    }
    fetchAllTabCounts(queryParam)
  }, [queryParam])

  async function fetchAllTabCounts(q) {
    const safe = async (fn) => { try { return await fn() } catch { return 0 } }

    const [listingsC, shopsC, lookingforC, servicesC] = await Promise.all([
      safe(async () => {
        const { count } = await supabase.from('listings').select('id', { count:'exact', head:true }).eq('status', 'published').ilike('title', `%${q}%`)
        return count || 0
      }),
      safe(async () => {
        const { count } = await supabase.from('shops').select('id', { count:'exact', head:true }).eq('is_active', true).ilike('name', `%${q}%`)
        return count || 0
      }),
      safe(async () => {
        const { count } = await supabase.from('buyer_requests').select('id', { count:'exact', head:true }).not('status', 'eq', 'fulfilled').ilike('title', `%${q}%`)
        return count || 0
      }),
      safe(async () => {
        const { count } = await supabase.from('services').select('id', { count:'exact', head:true }).eq('status', 'active').ilike('name', `%${q}%`)
        return count || 0
      }),
    ])

    setTabCounts({ listings: listingsC, shops: shopsC, lookingfor: lookingforC, services: servicesC })
  }

  /* -- doSearch: dispatches to the right table for the active tab --
     Cumulative pages: page N shows first N * PAGE_SIZE results (See more). */
  async function doSearch(tab, filters, currentSort, currentPage) {
    if (currentPage <= 1) setLoading(true)
    else setLoadingMore(true)
    try {
      if (tab === 'listings')        await searchListings(filters, currentSort, currentPage)
      else if (tab === 'shops')      await searchShops(currentSort, currentPage)
      else if (tab === 'lookingfor') await searchLookingFor(currentSort, currentPage)
      else if (tab === 'services')   await searchServices(currentSort, currentPage)
    } catch (err) {
      console.error('Search error:', err)
      if (currentPage <= 1) {
        setAllResults([])
        setTotalCount(0)
      }
    }
    setLoading(false)
    setLoadingMore(false)
  }

  /* -- Marketplace listings -- */
  async function searchListings(filters, currentSort, currentPage) {
    let query = supabase
      .from('listings')
      .select('id, title, price, flash_sale_price, flash_sale_expires_at, flash_sale_ends_at, images, area, city, district, category, subcategory, condition, featured, is_featured, featured_until, created_at, seller_id, shop_id, description, latitude, longitude, precise_location, contact_methods, whatsapp_number, call_number', { count: 'exact' })
      .eq('status', 'published')

    // Only filter by title when there's an actual search term - an empty
    // query means "browse everything" (needed for Near Me / filter-only browsing)
    if (queryParam) query = query.ilike('title', `%${queryParam}%`)

    if (filters.cats.size > 0) {
      const topLevelKeys = new Set(CATEGORY_TREE.map(n => n.key))
      const checkedTop = [...filters.cats].filter(k => topLevelKeys.has(k))
      const checkedSub = [...filters.cats].filter(k => !topLevelKeys.has(k))
      const orParts = []
      if (checkedTop.length > 0) orParts.push(`category.in.(${checkedTop.join(',')})`)
      if (checkedSub.length > 0) orParts.push(`subcategory.in.(${checkedSub.join(',')})`)
      if (orParts.length > 0) query = query.or(orParts.join(','))
    }
    if (filters.priceMin)      query = query.gte('price', Number(filters.priceMin))
    if (filters.priceMax)      query = query.lte('price', Number(filters.priceMax))
    if (filters.district && filters.district !== 'All Districts')
      query = query.or(`district.ilike.%${filters.district}%,city.ilike.%${filters.district}%`)
    if (filters.conditions.size > 0) query = query.in('condition', [...filters.conditions])
    // Phase 2.2: featured_until > now() is the source of truth
    if (filters.featuredOnly)  query = query.gt('featured_until', new Date().toISOString())

    query = query.order('created_at', { ascending: false }).limit(200)

    const { data: allData, error } = await query
    if (error) throw error

    let rows = (allData || []).filter(l => !isJobListing(l))

    // Near Me - compute distance and sort by it, overriding other sort modes
    if (filters.nearMe && filters.userCoords) {
      rows = rows
        .map(l => ({
          ...l,
          _distanceKm: (l.latitude && l.longitude)
            ? distanceKm(filters.userCoords.lat, filters.userCoords.lng, l.latitude, l.longitude)
            : null,
          _isPrecise: !!l.precise_location,
        }))
        .sort((a, b) => {
          if (a._distanceKm == null) return 1
          if (b._distanceKm == null) return -1
          return a._distanceKm - b._distanceKm
        })
    }

    // Pin fair-rotated featured first (Phase 3.2); skip when Near Me (distance wins)
    const featured = filters.nearMe
      ? []
      : rotateFeaturedFairly(rows.filter(l => isListingFeatured(l)), {
          intervalMs: 30_000,
          maxPerSeller: 2,
        })
    const regular  = filters.nearMe ? rows : rows.filter(l => !isListingFeatured(l))

    let sortedRegular = [...regular]
    if (!filters.nearMe) {
      switch (currentSort) {
        case 'price_asc':  sortedRegular.sort((a, b) => (a.price || 0) - (b.price || 0)); break
        case 'price_desc': sortedRegular.sort((a, b) => (b.price || 0) - (a.price || 0)); break
        default:           sortedRegular.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      }
    }

    let merged = [...featured, ...sortedRegular]

    // Enrich sellers/shops for the cumulative window (and full pool if filtering verified)
    const enrichIds = filters.verifiedOnly ? merged : merged.slice(0, currentPage * PAGE_SIZE)
    const shopIds   = [...new Set(enrichIds.map(l => l.shop_id).filter(Boolean))]
    const sellerIds = [...new Set(enrichIds.map(l => l.seller_id).filter(Boolean))]

    const [shopsRes, profilesRes] = await Promise.all([
      shopIds.length > 0
        ? supabase.from('shops').select('id, name, logo_url, is_verified, rating, review_count').in('id', shopIds)
        : Promise.resolve({ data: [] }),
      sellerIds.length > 0
        ? supabase.from('profiles').select('id, full_name, avatar_url, is_verified').in('id', sellerIds)
        : Promise.resolve({ data: [] }),
    ])

    const shopMap    = Object.fromEntries((shopsRes.data || []).map(s => [s.id, s]))
    const profileMap = Object.fromEntries((profilesRes.data || []).map(p => [p.id, p]))

    const enrich = (l) => {
      const shop    = l.shop_id   ? shopMap[l.shop_id]       : null
      const profile = l.seller_id ? profileMap[l.seller_id]  : null
      return {
        ...l,
        shop_is_verified:   shop?.is_verified ?? false,
        seller_verified:    profile?.is_verified ?? false,
        shop_name:          shop?.name || null,
        shop_logo_url:      shop?.logo_url || null,
        seller_name:        profile?.full_name || null,
        seller_avatar_url:  profile?.avatar_url || null,
        shop_rating:        shop?.rating ?? null,
        shop_review_count:  shop?.review_count ?? null,
        rating:             shop?.rating ?? null,
        review_count:       shop?.review_count ?? null,
      }
    }

    if (filters.verifiedOnly) {
      merged = merged.map(enrich).filter(l => l.seller_verified || l.shop_is_verified)
    }

    // Cumulative: first page*PAGE_SIZE rows (See more raises page)
    const results = (filters.verifiedOnly ? merged : merged.map(enrich))
      .slice(0, currentPage * PAGE_SIZE)

    setAllResults(results)
    setTotalCount(filters.verifiedOnly ? merged.length : merged.length)
  }

  /* -- Shops tab - searches shops.name, scoped to active shops -- */
  async function searchShops(currentSort, currentPage) {
    let query = supabase
      .from('shops')
      .select('id, name, slug, category, logo_url, cover_url, city, rating, review_count, listing_count, is_verified, follower_count', { count: 'exact' })
      .eq('is_active', true)
      .ilike('name', `%${queryParam}%`)

    switch (currentSort) {
      case 'newest': query = query.order('id', { ascending: false }); break
      default:       query = query.order('follower_count', { ascending: false, nullsFirst: false })
    }

    // Cumulative fetch: first page*PAGE_SIZE rows
    query = query.range(0, currentPage * PAGE_SIZE - 1)

    const { data, count, error } = await query
    if (error) throw error

    setAllResults(data || [])
    setTotalCount(count || 0)
  }

  /* -- People Looking For tab - searches buyer_requests.title -- */
  async function searchLookingFor(currentSort, currentPage) {
    let query = supabase
      .from('buyer_requests')
      .select('id, title, description, category, city, cities, created_at, budget, offer_count, urgency, image_url', { count: 'exact' })
      .not('status', 'eq', 'fulfilled')
      .ilike('title', `%${queryParam}%`)

    switch (currentSort) {
      case 'price_asc':  query = query.order('budget', { ascending: true });  break
      case 'price_desc': query = query.order('budget', { ascending: false }); break
      default:            query = query.order('created_at', { ascending: false })
    }

    query = query.range(0, currentPage * PAGE_SIZE - 1)

    const { data, count, error } = await query
    if (error) throw error

    setAllResults(data || [])
    setTotalCount(count || 0)
  }

  async function searchServices(currentSort, currentPage) {
    let query = supabase
      .from('services')
      .select('id, name, category, city, created_at', { count: 'exact' })
      .eq('status', 'active')
      .ilike('name', `%${queryParam}%`)
      .order('created_at', { ascending: false })

    query = query.range(0, currentPage * PAGE_SIZE - 1)

    const { data, count, error } = await query
    if (error) throw error

    setAllResults(data || [])
    setTotalCount(count || 0)
  }

  function handleSearchSubmit() {
    if (!search.trim()) return
    setPage(1)
    setSearchParams({ q: search.trim() })
  }

  function handleKey(e) { if (e.key === 'Enter') handleSearchSubmit() }

  function toggleCat(key) {
    const next = new Set(checkedCats)
    next.has(key) ? next.delete(key) : next.add(key)
    setCheckedCats(next)
    setSearchParams(prev => {
      const params = new URLSearchParams(prev)
      if (next.size > 0) params.set('category', [...next].join(','))
      else params.delete('category')
      return params
    }, { replace: true })
    applyFiltersInstant({ cats: next })
  }

  function setCats(next) {
    setCheckedCats(next)
    setSearchParams(prev => {
      const params = new URLSearchParams(prev)
      if (next.size > 0) params.set('category', [...next].join(','))
      else params.delete('category')
      return params
    }, { replace: true })
    applyFiltersInstant({ cats: next })
  }

  function setPrice(min, max) {
    setPriceMin(min)
    setPriceMax(max)
    applyFiltersInstant({ priceMin: min, priceMax: max })
  }

  function toggleCondition(key) {
    setConditions(prev => {
      const next = new Set(prev)
      next.has(key) ? next.delete(key) : next.add(key)
      applyFiltersInstant({ conditions: next })
      return next
    })
  }

  function toggleDelivery(key) {
    setDelivery(prev => {
      const next = new Set(prev)
      next.has(key) ? next.delete(key) : next.add(key)
      applyFiltersInstant({ delivery: next })
      return next
    })
  }

  // Reset pending UI state AND commit empty filters so the search re-runs
  const EMPTY_FILTERS = {
    cats: new Set(), priceMin: '', priceMax: '', district: 'All Districts',
    conditions: new Set(), delivery: new Set(), verifiedOnly: false,
    featuredOnly: false, nearMe: false, userCoords: null,
  }

  function clearAll() {
    // Reset UI controls
    setCheckedCats(new Set())
    setPriceMin('')
    setPriceMax('')
    setDistrict('All Districts')
    setConditions(new Set())
    setDelivery(new Set())
    setVerifiedOnly(false)
    setFeaturedOnly(false)
    setNearMe(false)
    setPage(1)
    if (searchParams.has('category') || searchParams.has('location')) {
      setSearchParams(prev => {
        const params = new URLSearchParams(prev)
        params.delete('category')
        params.delete('location')
        return params
      }, { replace: true })
    }
    // Commit clean filters to state
    setApplied(EMPTY_FILTERS)
    // Bump tick so the useEffect always re-fires even if applied was already empty
    setSearchTick(t => t + 1)
    // Also call doSearch directly so results clear immediately without
    // waiting for the React state flush
    doSearch(activeTab, EMPTY_FILTERS, sortBy, 1)
  }

  

  // Instant-apply variant for simple toggle filters (Near Me, Featured,
  // Verified) - takes explicit overrides so it doesn't depend on React
  // state having flushed yet, and searches immediately without requiring
  // the person to also click "Apply Filters".
  function applyFiltersInstant(overrides) {
    const next = {
      cats: new Set(checkedCats),
      priceMin, priceMax, district,
      conditions: new Set(conditions),
      delivery: new Set(delivery),
      verifiedOnly, featuredOnly, nearMe, userCoords,
      ...overrides,
    }
    setPage(1)
    setApplied(next)
    setSearchTick(t => t + 1)
    doSearch(activeTab, next, sortBy, 1)
  }

  function clearFiltersAndSearch() {
    clearAll()
    setSearch('')
    setSearchParams({}, { replace: true })
  }

  useEffect(() => {
    if (allResults.length > 0 || loading) return
    let cancelled = false
    ;(async () => {
      const { data } = await supabase
        .from('listings')
        .select('id, title, price, images, city, district, category, condition, featured, is_featured, created_at, seller_id, description')
        .eq('status', 'published')
        .order('created_at', { ascending: false })
        .limit(12)
      if (!cancelled) setLatestProducts(data || [])
    })()
    return () => { cancelled = true }
  }, [allResults.length, loading])

  function handleTabChange(tabKey) {
    if (tabKey === activeTab) return
    setActiveTab(tabKey)
    setAllResults([])
    setTotalCount(0)
    setPage(1)
  }

  function resultHref(tab, item) {
    switch (tab) {
      case 'listings':   return '/listing/' + item.id
      case 'shops':      return '/shop/' + item.slug
      case 'lookingfor': return '/looking-for'
      case 'services':   return '/services/' + item.id
      default:           return '/'
    }
  }

  const hasMore = allResults.length < totalCount
  const remaining = Math.max(0, totalCount - allResults.length)
  const showFilterSidebar = activeTab === 'listings'
  const filterCount = applied.cats.size + applied.conditions.size + applied.delivery.size
    + (applied.priceMin || applied.priceMax ? 1 : 0)
    + (applied.district !== 'All Districts' ? 1 : 0)
    + (applied.verifiedOnly ? 1 : 0) + (applied.nearMe ? 1 : 0)

  // Toggle handlers that update local state AND search immediately -
  // used for Near Me / Featured / Verified, which feel better as instant
  // switches rather than requiring a separate "Apply" tap.
  function toggleNearMeInstant() {
    const next = !nearMe
    setNearMe(next)
    // If turning on and we don't have coords yet, the geolocation effect
    // will fire and call applyFiltersInstant itself once coords resolve
    // (see Patch 3) - don't search yet with stale/no coords.
    if (!next || userCoords) {
      applyFiltersInstant({ nearMe: next, userCoords: next ? userCoords : null })
    }
  }
  function toggleFeaturedInstant() {
    const next = !featuredOnly
    setFeaturedOnly(next)
    applyFiltersInstant({ featuredOnly: next })
  }
  function toggleVerifiedInstant() {
    const next = !verifiedOnly
    setVerifiedOnly(next)
    applyFiltersInstant({ verifiedOnly: next })
  }

  function handlePriceMinChange(val) {
    setPriceMin(val)
    applyFiltersInstant({ priceMin: val })
  }
  function handlePriceMaxChange(val) {
    setPriceMax(val)
    applyFiltersInstant({ priceMax: val })
  }
  function handleDistrictChange(val) {
    setDistrict(val)
    applyFiltersInstant({ district: val })
  }

  const filterProps = {
    checkedCats, onToggleCat: toggleCat, onClearAll: clearAll,
    priceMin, setPriceMin: handlePriceMinChange, priceMax, setPriceMax: handlePriceMaxChange,
    district, setDistrict: handleDistrictChange,
    conditions, onToggleCondition: toggleCondition,
    delivery, onToggleDelivery: toggleDelivery,
    verifiedOnly, setVerifiedOnly: toggleVerifiedInstant,
    featuredOnly, setFeaturedOnly: toggleFeaturedInstant,
    nearMe, setNearMe: toggleNearMeInstant, locating,
  }

  const resultsLabel = {
    listings: 'listings', shops: 'shops', lookingfor: 'requests', services: 'services',
  }[activeTab]

  // Keep live overlay in sync with shared SokoNav search input
  function handleNavSearch(val) {
    setSearch(val)
    setLiveQuery(val)
    if (val?.trim()) setSearchOpen(true)
    try { window.__sokoSearchInput__ = val } catch { /* ignore */ }
  }

  // Open live overlay when nav focuses search (?focus=1)
  useEffect(() => {
    if (searchParams.get('focus') === '1') {
      setSearchOpen(true)
      setLiveQuery(searchParams.get('q') || search || '')
    }
  }, [searchParams])

  return (
    <div className="sp-root">
      <GlobalStyles />

      <SokoNav
        user={user}
        notifCount={notifCount}
        search={search}
        setSearch={handleNavSearch}
        navigate={navigate}
        activeDistrict={district}
        onDistrictChange={(d) => {
          setDistrict(d)
          setPage(1)
          applyFiltersInstant({ district: d })
        }}
        activePillar="marketplace"
        hidePillars
        ctaLabel="Sell Now"
        onCta={() => navigate('/post')}
        onFocusChange={(focused) => {
          if (focused) {
            setLiveQuery(search)
            setSearchOpen(true)
          }
        }}
      />

      {searchOpen && (
        <LiveSearchOverlay
          liveQuery={liveQuery}
          setLiveQuery={(q) => {
            setLiveQuery(q)
            setSearch(q)
          }}
          liveResults={liveResults}
          liveLoading={liveLoading}
          onClose={() => {
            setSearchOpen(false)
            // If they typed something, commit it as the real search
            if (liveQuery.trim()) {
              setSearch(liveQuery.trim())
              setSearchParams({ q: liveQuery.trim() })
            } else {
              // Drop focus flag from URL when closing empty
              const next = new URLSearchParams(searchParams)
              next.delete('focus')
              setSearchParams(next, { replace: true })
            }
          }}
          onCommit={q => {
            setSearch(q)
            setSearchParams({ q })
            setSearchOpen(false)
          }}
          navigate={navigate}
        />
      )}

      <div className="sp-page">

        <div className="sp-head">
          <h1>
            {loading ? 'Searching...' : `${totalCount.toLocaleString()} ${totalCount === 1 ? resultsLabel.slice(0, -1) : resultsLabel}`}
            {queryParam ? <> for <span>“{queryParam}”</span></> : categoryParam ? <> in <span>{categoryParam}</span></> : null}
          </h1>
          <button type="button" className="sp-bell" onClick={() => setNotifyOpen(true)} aria-label="Notify me about new results" title="Notify me">
            {Icon.bell(18)}
          </button>
        </div>

        <div className="sp-ptabs">
          {SEARCH_TABS.map(t => (
            <button key={t.key} type="button" className={`sp-ptab${activeTab === t.key ? ' active' : ''}`} onClick={() => handleTabChange(t.key)}>
              {t.label}
              {tabCounts[t.key] != null && <em>{tabCounts[t.key]}</em>}
            </button>
          ))}
        </div>

        <div className="sp-main-cols" style={{ display:'flex', gap:22, alignItems:'flex-start', paddingTop:18, paddingBottom:40 }}>

          {/* -- LEFT SIDEBAR - desktop only, Marketplace tab -- */}
          {showFilterSidebar && (
            <aside className="sp-sidebar fs-side">
              <div className="fs-side-top">
                <h2>Filters</h2>
                {filterCount > 0 && <button type="button" onClick={clearAll}>Reset</button>}
              </div>
              <div className="fs-body">
                <FilterBody {...filterProps} setCats={setCats} setPrice={setPrice} list />
              </div>
            </aside>
          )}

          {/* -- RIGHT COLUMN -- */}
          <div style={{ flex:1, minWidth:0 }}>

            <div className="sp-controls">
              {showFilterSidebar && (
                <button type="button" className="sp-mobile-filter-btn sp-control" style={{ display:'none' }} onClick={() => setMobileFilterOpen(true)}>
                  {Icon.filter(15)} Filters
                  {filterCount > 0 && <b>{filterCount}</b>}
                </button>
              )}
              <select className="sp-sort-select sp-sort" value={sortBy} onChange={e => { setSortBy(e.target.value); setPage(1) }} aria-label="Sort results">
                <option value="relevance">Relevance</option>
                <option value="newest">Newest first</option>
                {activeTab === 'listings' && <option value="price_asc">Price: Low to High</option>}
                {activeTab === 'listings' && <option value="price_desc">Price: High to Low</option>}
                {activeTab === 'lookingfor' && <option value="price_asc">Budget: Low to High</option>}
                {activeTab === 'lookingfor' && <option value="price_desc">Budget: High to Low</option>}
              </select>
            </div>

            {showFilterSidebar && filterCount > 0 && (
              <div className="sp-chips">
                {[
                  ...[...applied.cats].map(c => [c, () => toggleCat(c)]),
                  ...[...applied.conditions].map(c => [CONDITIONS.find(x => x.key === c)?.label || c, () => toggleCondition(c)]),
                  ...[...applied.delivery].map(d => [d, () => toggleDelivery(d)]),
                  ...(applied.priceMin || applied.priceMax ? [[
                    applied.priceMin && applied.priceMax ? `MK ${Number(applied.priceMin).toLocaleString()} to ${Number(applied.priceMax).toLocaleString()}`
                      : applied.priceMin ? `From MK ${Number(applied.priceMin).toLocaleString()}` : `Up to MK ${Number(applied.priceMax).toLocaleString()}`,
                    () => { setPriceMin(''); setPriceMax(''); applyFiltersInstant({ priceMin: '', priceMax: '' }) },
                  ]] : []),
                  ...(applied.district !== 'All Districts' ? [[applied.district, () => handleDistrictChange('All Districts')]] : []),
                  ...(applied.nearMe ? [['Near me', toggleNearMeInstant]] : []),
                ].map(([label, remove]) => (
                  <button key={label} type="button" onClick={remove} aria-label={`Remove filter ${label}`}>
                    {label} {Icon.x(12)}
                  </button>
                ))}
                <button type="button" className="clear" onClick={clearAll}>Clear all</button>
              </div>
            )}

            {/* -- Results -- */}
            {loading ? (
              activeTab === 'listings' ? (
                <div className="sp-results-grid grid-modern">
                  {Array.from({ length: Math.min(PAGE_SIZE, 12) }).map((_, i) => <SkeletonCard key={i} />)}
                </div>
              ) : (
                <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
                  {Array.from({ length: 5 }).map((_, i) => <SkeletonRowCard key={i} />)}
                </div>
              )
            ) : allResults.length === 0 ? (
              <EmptyState query={queryParam} onClearFilters={clearFiltersAndSearch} onNotify={() => setNotifyOpen(true)} user={user} latestProducts={latestProducts} navigate={navigate} label={resultsLabel} />
            ) : activeTab === 'listings' ? (
              <div className="sp-results-grid grid-modern">
                {allResults.map((l) => (
                  <FBListingCard key={l.id} listing={l} liked={savedIds.has(l.id)} onToggleSave={() => toggleSave(l.id)} onClick={() => navigate(resultHref('listings', l))} />
                ))}
              </div>
            ) : activeTab === 'shops' ? (
              <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
                {allResults.map((s, i) => (
                  <ShopResultCard key={s.id} shop={s} delay={i * 0.04} onClick={() => navigate(resultHref('shops', s))} />
                ))}
              </div>
            ) : activeTab === 'lookingfor' ? (
              <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
                {allResults.map((r, i) => (
                  <RequestResultCard key={r.id} request={r} delay={i * 0.04} onClick={() => navigate(resultHref('lookingfor', r))} />
                ))}
              </div>
            ) : (
              <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
                {allResults.map((s, i) => (
                  <ServiceResultCard key={s.id} service={s} delay={i * 0.04} onClick={() => navigate(resultHref('services', s))} />
                ))}
              </div>
            )}

            {/* -- See more (20 at a time) - no numbered page grid -- */}
            {!loading && allResults.length > 0 && hasMore && (
              <SeeMoreButton
                loading={loadingMore}
                remaining={remaining}
                onClick={() => setPage(p => p + 1)}
              />
            )}
          </div>
        </div>
      </div>

      {/* -- Notify Me modal -- */}
      {notifyOpen && (
        <NotifyMeModal query={queryParam} user={user} onClose={() => setNotifyOpen(false)} />
      )}

      {mobileFilterOpen && showFilterSidebar && (
        <FilterSheet {...filterProps} setCats={setCats} setPrice={setPrice}
          onClose={() => setMobileFilterOpen(false)} total={totalCount} loading={loading} />
      )}

    </div>
  )
}

