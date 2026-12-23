/*
 * Fills a demo account with realistic projects, books, transactions, groups,
 * categories and budgets, so the app can be shown to someone.
 *
 *   DEMO_EMAIL=... DEMO_PASSWORD=... node scripts/seed-demo.mjs
 *
 * The account is created if it doesn't exist. Running it again WIPES that
 * account's projects, groups and budgets and builds them fresh, with dates
 * relative to today. Credentials come from the environment, never the repo.
 */
import { readFileSync } from 'node:fs'
import { initializeApp } from 'firebase/app'
import { createUserWithEmailAndPassword, getAuth, signInWithEmailAndPassword, updateProfile } from 'firebase/auth'
import { collection, doc, getDocs, getFirestore, setDoc, writeBatch } from 'firebase/firestore'

const email = process.env.DEMO_EMAIL
const password = process.env.DEMO_PASSWORD
if (!email || !password) { console.error('Set DEMO_EMAIL and DEMO_PASSWORD.'); process.exit(1) }

// .env of the frontend
const env = Object.fromEntries(readFileSync(new URL('../.env', import.meta.url), 'utf8').split(/\r?\n/)
  .map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, '')]))

const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN, projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET, messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID, appId: env.VITE_FIREBASE_APP_ID,
})
const auth = getAuth(app)
const db = getFirestore(app)

// ── sign in (or create) ─────────────────────────────────────────────────────
let cred
let created = false
try { cred = await signInWithEmailAndPassword(auth, email, password) } catch (err) {
  if (!['auth/user-not-found', 'auth/invalid-credential', 'auth/invalid-login-credentials'].includes(err.code)) throw err
  try { cred = await createUserWithEmailAndPassword(auth, email, password); created = true } catch (e2) {
    console.error(`Could not sign in or create the account (${e2.code}). If it exists, check the password.`); process.exit(1)
  }
}
const uid = cred.user.uid
if (created) await updateProfile(cred.user, { displayName: 'Demo User' })
console.log(`${created ? 'Created' : 'Signed in as'} ${email}`)

// ── helpers ─────────────────────────────────────────────────────────────────
let seed = 20260101
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 }
const between = (a, b) => a + rnd() * (b - a)
const pick = (arr) => arr[Math.floor(rnd() * arr.length)]
const round = (n, step = 1) => Math.round(n / step) * step
const money = (n) => Math.round(n * 100) / 100
const DAY = 86400000
const now = Date.now()
const at = (daysAgo, hour = 12, min = 0) => {
  const d = new Date(now - daysAgo * DAY)
  d.setHours(hour, min, 0, 0)
  return Math.min(d.getTime(), now - 60000)
}
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null))
const idsUsed = new Set()
const newId = (col) => { let id; do { id = doc(col).id } while (idsUsed.has(id)); idsUsed.add(id); return id }

async function wipe() {
  const ops = []
  const projects = await getDocs(collection(db, 'users', uid, 'projects'))
  for (const p of projects.docs) {
    const books = await getDocs(collection(p.ref, 'books'))
    for (const b of books.docs) {
      for (const sub of ['entries', 'templates']) (await getDocs(collection(b.ref, sub))).docs.forEach((d) => ops.push(d.ref))
      ops.push(b.ref)
    }
    ops.push(p.ref)
  }
  ;(await getDocs(collection(db, 'users', uid, 'trips'))).docs.forEach((d) => ops.push(d.ref))
  for (let i = 0; i < ops.length; i += 400) {
    const batch = writeBatch(db)
    ops.slice(i, i + 400).forEach((r) => batch.delete(r))
    await batch.commit()
  }
  return ops.length
}

// ── the demo story ──────────────────────────────────────────────────────────
const categories = [
  { name: 'Food & Dining', subcategories: ['Groceries', 'Restaurants', 'Swiggy / Zomato', 'Coffee & Snacks'] },
  { name: 'Transport', subcategories: ['Fuel', 'Cab / Auto', 'Metro / Bus', 'Parking & Tolls'] },
  { name: 'Bills & Utilities', subcategories: ['Electricity', 'Internet', 'Mobile Recharge', 'Water & Gas'] },
  { name: 'Shopping', subcategories: ['Clothes', 'Electronics', 'Home & Kitchen'] },
  { name: 'Health', subcategories: ['Doctor', 'Medicines', 'Gym & Fitness'] },
  { name: 'Entertainment', subcategories: ['Movies', 'Subscriptions', 'Outings'] },
  { name: 'Travel', subcategories: ['Flights & Trains', 'Hotels', 'Local Travel', 'Activities'] },
  { name: 'Education', subcategories: ['Courses', 'Books'] },
  { name: 'Rent', subcategories: [] },
  { name: 'Salary', subcategories: [] },
  { name: 'Freelance Income', subcategories: ['Design', 'Development', 'Consulting'] },
  { name: 'Investments', subcategories: ['Mutual Funds', 'Recurring Deposit', 'Gold'] },
  { name: 'Gifts & Family', subcategories: [] },
  { name: 'General', subcategories: [] },
]

const budgets = {
  'Food & Dining': { soft: 12000, hard: 15000, warnAt: 80 },
  'Transport': { soft: 4500, hard: 6000, warnAt: 80 },
  'Entertainment': { soft: 3000, hard: 4000, warnAt: 75 },
  'Shopping': { soft: 6000, hard: 8000, warnAt: 80 },
  'Bills & Utilities': { soft: 5000, hard: 6500, warnAt: 85 },
}

const MONTHS = 4 // today back about four months
const entriesFor = {
  household() {
    const list = []
    const add = (daysAgo, type, description, category, subcategory, amount, mode = 'UPI', extra = {}) =>
      list.push({ type, description, category, subcategory, amount: money(amount), mode, timestamp: at(daysAgo, 9 + Math.floor(rnd() * 12), Math.floor(rnd() * 60)), ...extra })
    for (let m = 0; m < MONTHS; m++) {
      const base = m * 30
      add(base + 28 > 118 ? 118 : base + 28, 'income', 'Salary credited', 'Salary', '', 78000 + (m === 0 ? 4000 : 0), 'UPI', { notes: 'Monthly salary · HDFC Bank ••4821' })
      add(base + 26, 'expense', 'House rent', 'Rent', '', 18000, 'UPI')
      add(base + 25, 'expense', 'Electricity bill', 'Bills & Utilities', 'Electricity', round(between(1400, 2600)), 'UPI')
      add(base + 24, 'expense', 'Broadband – ACT Fibernet', 'Bills & Utilities', 'Internet', 1180, 'UPI')
      add(base + 24, 'expense', 'Jio recharge', 'Bills & Utilities', 'Mobile Recharge', 749, 'UPI')
      add(base + 22, 'expense', 'Gas cylinder', 'Bills & Utilities', 'Water & Gas', 1050, 'Cash')
      add(base + 20, 'expense', 'Netflix & Spotify', 'Entertainment', 'Subscriptions', 649 + 119, 'UPI')
      add(base + 19, 'expense', 'Gym membership', 'Health', 'Gym & Fitness', 1500, 'UPI')
      add(base + 15, 'expense', 'Mutual fund SIP', 'Investments', 'Mutual Funds', 10000, 'UPI', { isSavings: true })
      add(base + 14, 'expense', 'Recurring deposit', 'Investments', 'Recurring Deposit', 5000, 'UPI', { isSavings: true })
      for (let w = 0; w < 4; w++) {
        const d = base + 3 + w * 7
        add(d, 'expense', pick(['BigBasket groceries', 'DMart – monthly stock', 'Reliance Fresh', 'Vegetables & fruits']), 'Food & Dining', 'Groceries', round(between(900, 3200), 10), pick(['UPI', 'UPI', 'Cash']))
        add(d + 1, 'expense', pick(['Swiggy order', 'Zomato – dinner', 'Swiggy Instamart']), 'Food & Dining', 'Swiggy / Zomato', round(between(250, 780), 10), 'UPI')
        add(d + 2, 'expense', pick(['Petrol – Indian Oil', 'Petrol – HP', 'Fuel top-up']), 'Transport', 'Fuel', round(between(600, 1500), 50), pick(['UPI', 'Cash']))
        if (rnd() > 0.45) add(d + 3, 'expense', pick(['Uber ride', 'Ola auto', 'Rapido bike']), 'Transport', 'Cab / Auto', round(between(90, 420), 10), 'UPI')
        if (rnd() > 0.55) add(d + 4, 'expense', pick(['Filter coffee', 'Chai & samosa', 'Starbucks']), 'Food & Dining', 'Coffee & Snacks', round(between(60, 380), 10), pick(['UPI', 'Cash']))
      }
      if (rnd() > 0.35) add(base + 9, 'expense', pick(['Dinner at Paradise', 'Family lunch – Barbeque Nation', 'Pizza night']), 'Food & Dining', 'Restaurants', round(between(900, 2600), 50), 'UPI')
      if (rnd() > 0.5) add(base + 11, 'expense', pick(['Movie – PVR', 'Movie night tickets']), 'Entertainment', 'Movies', round(between(400, 900), 50), 'UPI')
      if (rnd() > 0.5) add(base + 6, 'expense', pick(['Amazon – kitchen items', 'Myntra – clothes', 'Flipkart order']), 'Shopping', pick(['Clothes', 'Home & Kitchen']), round(between(700, 3800), 10), 'UPI')
      if (rnd() > 0.6) add(base + 8, 'expense', 'Pharmacy – medicines', 'Health', 'Medicines', round(between(180, 900), 10), 'Cash')
      if (rnd() > 0.75) add(base + 12, 'expense', 'Birthday gift', 'Gifts & Family', '', round(between(800, 2500), 100), 'UPI')
    }
    add(5, 'income', 'Cashback & refund – Amazon', 'General', '', 649, 'UPI', { notes: 'Refund for returned item' })
    return list
  },
  savings() {
    const list = []
    const add = (daysAgo, type, description, category, subcategory, amount, mode = 'UPI', extra = {}) =>
      list.push({ type, description, category, subcategory, amount: money(amount), mode, timestamp: at(daysAgo, 11, Math.floor(rnd() * 60)), isSavings: true, ...extra })
    add(118, 'income', 'Opening – emergency fund', 'Investments', 'Recurring Deposit', 60000)
    for (let m = 0; m < MONTHS; m++) {
      add(m * 30 + 15, 'income', 'Monthly SIP – Nifty 50 index fund', 'Investments', 'Mutual Funds', 10000)
      add(m * 30 + 14, 'income', 'Recurring deposit instalment', 'Investments', 'Recurring Deposit', 5000)
    }
    add(40, 'income', 'Digital gold – Akshaya Tritiya', 'Investments', 'Gold', 8000)
    add(22, 'income', 'FD interest credited', 'Investments', 'Recurring Deposit', 1840, 'UPI', { notes: 'Quarterly interest' })
    return list
  },
  clients() {
    const list = []
    const add = (daysAgo, type, description, category, subcategory, amount, mode = 'UPI', extra = {}) =>
      list.push({ type, description, category, subcategory, amount: money(amount), mode, timestamp: at(daysAgo, 10 + Math.floor(rnd() * 8), Math.floor(rnd() * 60)), ...extra })
    const clients = [['Brightpath Edu', 'Design'], ['Nimbus Logistics', 'Development'], ['Studio Verve', 'Design'], ['GreenLeaf Organics', 'Consulting'], ['Kiran Textiles', 'Development']]
    for (let m = 0; m < MONTHS; m++) {
      for (let i = 0; i < 2 + Math.floor(rnd() * 2); i++) {
        const [c, sub] = pick(clients)
        add(m * 30 + 2 + i * 8 + Math.floor(rnd() * 4), 'income', `Invoice – ${c}`, 'Freelance Income', sub, round(between(12000, 42000), 500), 'UPI', { notes: `INV-${2026}${String(m + 1).padStart(2, '0')}${i + 1}` })
      }
    }
    return list
  },
  business() {
    const list = []
    const add = (daysAgo, description, category, subcategory, amount, mode = 'UPI') =>
      list.push({ type: 'expense', description, category, subcategory, amount: money(amount), mode, timestamp: at(daysAgo, 14, Math.floor(rnd() * 60)) })
    for (let m = 0; m < MONTHS; m++) {
      add(m * 30 + 5, 'Figma & Adobe subscription', 'Entertainment', 'Subscriptions', 2350)
      add(m * 30 + 6, 'Coworking desk – 91springboard', 'Bills & Utilities', 'Internet', 6500)
      add(m * 30 + 12, 'Domain & hosting renewal', 'Bills & Utilities', 'Internet', round(between(600, 1800), 10))
      if (rnd() > 0.5) add(m * 30 + 17, 'Online course – UX research', 'Education', 'Courses', round(between(1500, 5000), 100))
      if (rnd() > 0.5) add(m * 30 + 20, 'Client meeting – cab & coffee', 'Transport', 'Cab / Auto', round(between(300, 900), 10))
    }
    return list
  },
  goa() {
    const list = []
    const add = (daysAgo, description, category, subcategory, amount, mode = 'UPI') =>
      list.push({ type: 'expense', description, category, subcategory, amount: money(amount), mode, timestamp: at(daysAgo, 9 + Math.floor(rnd() * 12), Math.floor(rnd() * 60)), trip: true })
    add(36, 'Flights – Hyderabad to Goa (4 pax)', 'Travel', 'Flights & Trains', 21600)
    add(34, 'Resort booking – Calangute (3 nights)', 'Travel', 'Hotels', 18900)
    add(30, 'Airport cab – Dabolim', 'Travel', 'Local Travel', 1200)
    add(30, 'Scooter rental (2 days)', 'Travel', 'Local Travel', 1400, 'Cash')
    add(29, 'Dinner – Fisherman’s Wharf', 'Food & Dining', 'Restaurants', 4200)
    add(29, 'Beach shack lunch', 'Food & Dining', 'Restaurants', 1850, 'Cash')
    add(28, 'Water sports – Baga', 'Travel', 'Activities', 3600)
    add(28, 'Sunset cruise – Mandovi', 'Travel', 'Activities', 2800)
    add(27, 'Seafood dinner – Britto’s', 'Food & Dining', 'Restaurants', 3900)
    add(27, 'Souvenirs & beachwear', 'Shopping', 'Clothes', 2700, 'Cash')
    add(26, 'Fuel for scooters', 'Transport', 'Fuel', 450, 'Cash')
    add(26, 'Return cab to airport', 'Travel', 'Local Travel', 1200)
    return list
  },
}

// ── write ───────────────────────────────────────────────────────────────────
const removed = await wipe()
if (removed) console.log(`Cleared ${removed} old documents`)

await setDoc(doc(db, 'users', uid), {
  profile: { displayName: 'Demo User', email, provider: 'password', emailVerified: true, createdAt: now - 120 * DAY, bio: 'ArthaLedger demo account', language: 'en' },
  categories,
  budgets,
}, { merge: true })

const plan = [
  { name: 'Home & Family', icon: 'home', description: 'Everyday household money', books: [
    { name: 'Monthly Household', description: 'Salary, rent, bills and daily spends', opening: 15000, make: entriesFor.household },
    { name: 'Savings & Investments', description: 'SIPs, deposits and gold', opening: 0, make: entriesFor.savings },
  ] },
  { name: 'Freelance Business', icon: 'briefcase', description: 'Client work and business costs', books: [
    { name: 'Client Payments', description: 'Invoices received', opening: 0, make: entriesFor.clients },
    { name: 'Business Expenses', description: 'Tools, coworking and learning', opening: 0, make: entriesFor.business },
  ] },
  { name: 'Travel', icon: 'plane', description: 'Trips and holidays', books: [
    { name: 'Goa Trip', description: 'Family holiday', opening: 0, make: entriesFor.goa },
  ] },
]

const tripLinks = []
let totalEntries = 0
for (const [pi, p] of plan.entries()) {
  const pref = doc(collection(db, 'users', uid, 'projects'))
  await setDoc(pref, clean({ name: p.name, description: p.description, icon: p.icon, createdAt: now - (120 - pi) * DAY, updatedAt: now }))
  for (const [bi, b] of p.books.entries()) {
    const bref = doc(collection(pref, 'books'))
    const raw = b.make().sort((x, y) => x.timestamp - y.timestamp)
    const col = collection(bref, 'entries')
    let running = b.opening
    const rows = raw.map((e) => {
      running = money(running + (e.type === 'income' ? e.amount : -e.amount))
      const id = newId(col)
      return { id, e, balanceAfter: running }
    })
    // a book can't go negative in a demo: top up with an opening balance if needed
    const low = Math.min(...rows.map((r) => r.balanceAfter), 0)
    const opening = low < 0 ? b.opening + Math.ceil(-low / 1000) * 1000 : b.opening
    const shift = opening - b.opening
    await setDoc(bref, { name: b.name, description: b.description, createdAt: now - (118 - bi) * DAY, updatedAt: now, openingBalance: 0 })
    if (opening) {
      // the opening balance is simply the first entry, as the app records it
      const id = newId(col)
      const ts = (rows[0]?.e.timestamp || now) - DAY
      rows.unshift({ id, e: { type: 'income', description: 'Opening balance', category: 'General', subcategory: '', amount: opening, mode: 'Cash', timestamp: ts, notes: '' }, balanceAfter: opening })
      rows.slice(1).forEach((r) => { r.balanceAfter = money(r.balanceAfter + shift + (b.opening ? 0 : 0)) })
      // recompute exactly, oldest first
      let run = 0
      rows.forEach((r) => { run = money(run + (r.e.type === 'income' ? r.e.amount : -r.e.amount)); r.balanceAfter = run })
    }
    for (let i = 0; i < rows.length; i += 400) {
      const batch = writeBatch(db)
      rows.slice(i, i + 400).forEach(({ id, e, balanceAfter }) => {
        batch.set(doc(col, id), clean({
          amount: e.amount, type: e.type, description: e.description, category: e.category || 'General', subcategory: e.subcategory || '',
          mode: e.mode || 'UPI', enteredBy: 'Demo User', timestamp: e.timestamp, notes: e.notes || '', isSavings: Boolean(e.isSavings),
          createdAt: e.timestamp, balanceAfter,
        }))
        if (e.trip) tripLinks.push({ projectId: pref.id, bookId: bref.id, entryId: id })
      })
      await batch.commit()
    }
    totalEntries += rows.length
    console.log(`  ${p.name} / ${b.name}: ${rows.length} entries, balance ${rows[rows.length - 1]?.balanceAfter ?? 0}`)
  }
}

// groups (expense groups / trips) link entries from the books
const trips = [
  { name: 'Goa Trip – Family Holiday', description: 'Everything spent on the Goa holiday', links: tripLinks },
]
for (const t of trips) {
  const entries = Object.fromEntries(t.links.map((l) => [`${l.projectId}_${l.bookId}_${l.entryId}`, { ...l, addedAt: now - 20 * DAY }]))
  await setDoc(doc(collection(db, 'users', uid, 'trips')), { name: t.name, description: t.description, createdAt: now - 36 * DAY, entries })
}

console.log(`Done: ${plan.length} projects, ${totalEntries} transactions, ${trips.length} group(s). Sign in as ${email}.`)
process.exit(0)
