import dotenv from 'dotenv'
import express from 'express'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import cors from 'cors'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import QRCode from 'qrcode'
import { Server } from 'socket.io'
import { data, load, save, newId, newToken, istDateKey } from './store.js'
import { seedIfEmpty, CAFE } from './seed.js'
import {
  buildMessage,
  waLink,
  isCloudConfigured,
  sendReadyTemplate
} from './whatsapp.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.join(__dirname, '..', '.env') })
const DIST_DIR = path.join(__dirname, '..', '..', 'client', 'dist')
const SERVES_CLIENT = fs.existsSync(path.join(DIST_DIR, 'index.html'))
const IS_VERCEL = Boolean(process.env.VERCEL)
const JWT_SECRET = process.env.JWT_SECRET || 'apnabuzz-dev-secret-change-me'
if (!process.env.JWT_SECRET)
  console.warn(
    '[warn] JWT_SECRET is not set. Using a development secret. Set it in server/.env before going live.'
  )
if (!isCloudConfigured())
  console.log(
    '[info] WhatsApp Cloud API is not configured. Admin panel will use wa.me links for customer messages.'
  )

await load()
if (await seedIfEmpty())
  console.log(
    '[info] First start: seeded ApnaBuzz cafe, 10 tables, menu and offers.'
  )

const app = express()
const server = IS_VERCEL ? null : http.createServer(app)
const io = IS_VERCEL
  ? null
  : new Server(server, {
      cors: { origin: true, methods: ['GET', 'POST', 'PATCH', 'DELETE'] }
    })

app.use(cors())
app.use(express.json({ limit: '1mb' }))

// ---------- helpers ----------
const TRANSITIONS = {
  pending: ['accepted', 'rejected', 'cancelled'],
  accepted: ['preparing', 'cancelled'],
  preparing: ['ready'],
  ready: ['completed'],
  completed: [],
  rejected: [],
  cancelled: []
}
const ACTIVE_STATUSES = ['pending', 'accepted', 'preparing', 'ready']
const QR_BIG = {
  width: 720,
  margin: 2,
  color: { dark: '#0b0806', light: '#ffffff' }
}
const QR_SMALL = {
  width: 280,
  margin: 1,
  color: { dark: '#0b0806', light: '#ffffff' }
}

function publicBase (req) {
  const forced = (process.env.PUBLIC_URL || '').replace(/\/+$/, '')
  if (forced) return forced
  // When this server also serves the built app, QR links use the same domain the admin opened.
  if (SERVES_CLIENT) return `${req.protocol}://${req.get('host')}`
  const configured = (process.env.CLIENT_URL || '').replace(/\/+$/, '')
  return configured || `${req.protocol}://${req.get('host')}`
}
function tableUrl (req, table) {
  return `${publicBase(req)}/t/${encodeURIComponent(table.code)}`
}
function normalizePhone (raw) {
  let s = String(raw || '').replace(/[^\d+]/g, '')
  if (s.startsWith('00')) s = '+' + s.slice(2)
  if (!s.startsWith('+')) {
    if (/^\d{10}$/.test(s)) s = '+91' + s
    else if (/^91\d{10}$/.test(s)) s = '+' + s
    else if (/^\d{8,14}$/.test(s)) s = '+' + s
    else return null
  }
  return /^\+[1-9]\d{7,14}$/.test(s) ? s : null
}
function emitCafe (event, payload) {
  if (io) io.to('cafe').emit(event, payload)
}
function sign (user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: '12h' }
  )
}
function auth (req, res, next) {
  try {
    const token = String(req.headers.authorization || '').replace(
      /^Bearer /,
      ''
    )
    if (!token) return res.status(401).json({ message: 'Login required.' })
    req.user = jwt.verify(token, JWT_SECRET)
    next()
  } catch {
    return res
      .status(401)
      .json({ message: 'Session expired. Please login again.' })
  }
}
function publicCafe (cafe) {
  return cafe
    ? {
        name: cafe.name,
        tagline: cafe.tagline,
        address: cafe.address,
        phone: cafe.phone,
        whatsapp: cafe.whatsapp,
        mapsUrl: cafe.mapsUrl,
        hours: cafe.hours,
        currency: cafe.currency
      }
    : null
}
function sanitizeText (value, max) {
  return String(value ?? '')
    .trim()
    .slice(0, max)
}
function jsonError (res, status, message) {
  return res.status(status).json({ message })
}
function logWhatsApp (order, entry) {
  if (!Array.isArray(order.whatsappLog)) order.whatsappLog = []
  order.whatsappLog.unshift({ at: new Date().toISOString(), ...entry })
  order.whatsappLog = order.whatsappLog.slice(0, 8)
}

// ---------- socket.io ----------
if (io) {
  io.on('connection', socket => {
    socket.on('join-cafe', token => {
      try {
        jwt.verify(String(token || ''), JWT_SECRET)
        socket.join('cafe')
      } catch {
        /* ignore bad token */
      }
    })
    socket.on('join-order', trackingToken => {
      if (typeof trackingToken === 'string' && trackingToken.length >= 20)
        socket.join(`order:${trackingToken}`)
    })
  })
}

// ---------- health ----------
app.get('/api/health', (req, res) =>
  res.json({
    status: 'ok',
    service: 'ApnaBuzz API',
    time: new Date().toISOString(),
    whatsappCloud: isCloudConfigured()
  })
)

// ---------- auth ----------
app.post('/api/auth/login', (req, res) => {
  const db = data()
  const email = String(req.body?.email || '')
    .trim()
    .toLowerCase()
  const user = db.users.find(u => u.email === email)
  if (
    !user ||
    !bcrypt.compareSync(String(req.body?.password || ''), user.passwordHash)
  ) {
    return jsonError(res, 401, 'Invalid email or password.')
  }
  res.json({
    token: sign(user),
    user: { name: user.name, email: user.email, role: user.role }
  })
})

// ---------- public customer API ----------
app.get('/api/public/info', (req, res) => {
  const db = data()
  res.json({
    cafe: publicCafe(db.cafe || CAFE),
    offers: db.offers.filter(o => o.active),
    tables: db.tables
      .filter(t => t.active)
      .sort((a, b) => a.code.localeCompare(b.code))
      .map(t => ({ id: t.id, code: t.code, label: t.label, seats: t.seats })),
    today: istDateKey()
  })
})

app.get('/api/public/table/:code', (req, res) => {
  const db = data()
  const code = String(req.params.code || '')
    .trim()
    .toUpperCase()
  const table = db.tables.find(t => t.code === code && t.active)
  if (!table)
    return jsonError(
      res,
      404,
      'This table is not active. Please scan the QR code on your table or ask our staff.'
    )
  res.json({
    cafe: publicCafe(db.cafe || CAFE),
    table: {
      id: table.id,
      code: table.code,
      label: table.label,
      seats: table.seats
    },
    categories: db.categories
      .filter(c => c.active)
      .sort((a, b) => a.sortOrder - b.sortOrder),
    items: db.items.filter(i => i.available),
    offers: db.offers.filter(o => o.active),
    tables: db.tables
      .filter(t => t.active)
      .sort((a, b) => a.code.localeCompare(b.code))
      .map(t => ({ id: t.id, code: t.code, label: t.label, seats: t.seats })),
    today: istDateKey()
  })
})

app.post('/api/public/orders', (req, res) => {
  const db = data()
  const body = req.body || {}
  const code = String(body.tableCode || '')
    .trim()
    .toUpperCase()
  const items = Array.isArray(body.items) ? body.items : []
  if (!code || !items.length)
    return jsonError(res, 400, 'Table and at least one item are required.')
  const table = db.tables.find(t => t.code === code && t.active)
  if (!table)
    return jsonError(
      res,
      400,
      'This table is not active. Please scan the QR code on your table again.'
    )

  const idempotencyKey = sanitizeText(body.idempotencyKey, 80)
  if (idempotencyKey) {
    const existing = db.orders.find(o => o.idempotencyKey === idempotencyKey)
    if (existing) return res.json(existing)
  }
  if (items.length > 60)
    return jsonError(res, 400, 'Too many items in one order.')

  const normalized = []
  for (const line of items) {
    const item = db.items.find(i => i.id === String(line?.itemId))
    if (!item || !item.available)
      return jsonError(
        res,
        400,
        'One or more items are not available right now. Please refresh the menu.'
      )
    const qty = Number(line?.quantity)
    if (!Number.isInteger(qty) || qty < 1 || qty > 20)
      return jsonError(res, 400, 'Each item quantity must be between 1 and 20.')
    if (normalized.some(n => n.itemId === item.id))
      return jsonError(
        res,
        400,
        'Duplicate item in cart. Please refresh the menu.'
      )
    normalized.push({
      itemId: item.id,
      name: item.name,
      price: item.price,
      quantity: qty,
      emoji: item.emoji || '🍽️'
    })
  }

  const customerName = sanitizeText(body.customerName, 60).replace(/\s+/g, ' ')
  if (customerName.length < 2)
    return jsonError(res, 400, 'Please enter your name.')
  const customerPhone = normalizePhone(body.customerPhone)
  if (!customerPhone)
    return jsonError(
      res,
      400,
      'Please enter a valid mobile number, e.g. 98765 43210.'
    )

  const subtotal = normalized.reduce((sum, x) => sum + x.price * x.quantity, 0)
  const now = new Date()
  const day = istDateKey(now)
  db.counters[day] = (db.counters[day] || 0) + 1
  const tokenNumber = db.counters[day]

  const order = {
    id: newId(),
    orderNumber: `AB-${day.slice(2).replace(/-/g, '')}-${String(
      tokenNumber
    ).padStart(3, '0')}`,
    tokenNumber,
    tokenDate: day,
    tableId: table.id,
    tableCode: table.code,
    tableLabel: table.label,
    items: normalized,
    subtotal,
    total: subtotal,
    instructions: sanitizeText(body.instructions, 300),
    customerName,
    customerPhone,
    whatsappOptIn: body.whatsappOptIn === true,
    status: 'pending',
    statusHistory: [{ status: 'pending', at: now.toISOString() }],
    trackingToken: newToken(),
    idempotencyKey: idempotencyKey || null,
    whatsappLog: [],
    createdAt: now.toISOString(),
    updatedAt: now.toISOString()
  }
  db.orders.push(order)
  save()
  emitCafe('new-order', order)
  res.status(201).json(order)
})

app.get('/api/public/orders/:trackingToken', (req, res) => {
  const order = data().orders.find(
    o => o.trackingToken === req.params.trackingToken
  )
  if (!order) return jsonError(res, 404, 'Order not found.')
  res.json(order)
})

app.post('/api/public/reservations', (req, res) => {
  const db = data()
  const b = req.body || {}
  const name = sanitizeText(b.name, 60).replace(/\s+/g, ' ')
  if (name.length < 2) return jsonError(res, 400, 'Please enter your name.')
  const phone = normalizePhone(b.phone)
  if (!phone) return jsonError(res, 400, 'Please enter a valid mobile number.')
  const date = String(b.date || '').trim()
  const time = String(b.time || '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < istDateKey())
    return jsonError(res, 400, 'Please choose today or a future date.')
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
    return jsonError(res, 400, 'Please choose a time.')
  const guests = parseInt(b.guests, 10)
  if (!Number.isInteger(guests) || guests < 1 || guests > 30)
    return jsonError(res, 400, 'Guests must be between 1 and 30.')
  let tableId = null
  if (b.tableId) {
    const table = db.tables.find(t => t.id === String(b.tableId) && t.active)
    if (!table) return jsonError(res, 400, 'Selected table is not available.')
    tableId = table.id
  }
  const reservation = {
    id: newId(),
    code: 'R' + String(Math.floor(1000 + Math.random() * 9000)),
    name,
    phone,
    date,
    time,
    guests,
    tableId,
    note: sanitizeText(b.note, 200),
    status: 'pending',
    createdAt: new Date().toISOString()
  }
  db.reservations.push(reservation)
  save()
  emitCafe('reservation-new', reservation)
  res.status(201).json(reservation)
})

// ---------- admin API ----------
app.use('/api/admin', auth)

app.get('/api/admin/me', (req, res) => {
  const db = data()
  res.json({
    user: req.user,
    cafe: publicCafe(db.cafe || CAFE),
    today: istDateKey(),
    whatsappCloud: isCloudConfigured()
  })
})

app.get('/api/admin/orders', (req, res) => {
  const db = data()
  const orders = db.orders
    .slice()
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 500)
  res.json({ today: istDateKey(), orders })
})

app.patch('/api/admin/orders/:id/status', (req, res) => {
  const db = data()
  const order = db.orders.find(o => o.id === req.params.id)
  if (!order) return jsonError(res, 404, 'Order not found.')
  const next = String(req.body?.status || '')
  const allowed = TRANSITIONS[order.status] || []
  if (!allowed.includes(next))
    return jsonError(
      res,
      409,
      `Cannot change status from "${order.status}" to "${next}".`
    )
  order.status = next
  order.updatedAt = new Date().toISOString()
  order.statusHistory.push({ status: next, at: order.updatedAt })
  save()
  emitCafe('order-updated', order)
  if (io) io.to(`order:${order.trackingToken}`).emit('order-updated', order)
  res.json(order)

  // Automatic WhatsApp template when the order becomes ready and customer opted in.
  if (next === 'ready' && order.whatsappOptIn && isCloudConfigured()) {
    sendReadyTemplate(order)
      .then(result => {
        logWhatsApp(order, {
          status: 'ready',
          via: 'cloud',
          ok: result.sent,
          error: result.sent ? undefined : result.error,
          messageId: result.messageId
        })
        save()
        emitCafe('order-updated', order)
      })
      .catch(e => console.error('WhatsApp auto-send error:', e.message))
  }
})

// Build or send a WhatsApp update for the customer. Returns a wa.me link when Cloud API is not used.
app.post('/api/admin/orders/:id/notify', async (req, res) => {
  const db = data()
  const order = db.orders.find(o => o.id === req.params.id)
  if (!order) return jsonError(res, 404, 'Order not found.')
  const status = String(req.body?.status || order.status)
  const text = buildMessage(order, status)

  if (status === 'ready' && order.whatsappOptIn && isCloudConfigured()) {
    const result = await sendReadyTemplate(order)
    if (result.sent) {
      logWhatsApp(order, {
        status,
        via: 'cloud',
        ok: true,
        messageId: result.messageId
      })
      save()
      emitCafe('order-updated', order)
      return res.json({ sent: true, mode: 'cloud', order, text })
    }
    // Cloud failed: fall back to the ready-made wa.me link.
    logWhatsApp(order, { status, via: 'link', ok: true, error: result.error })
    save()
    emitCafe('order-updated', order)
    return res.json({
      sent: false,
      mode: 'link',
      link: waLink(order.customerPhone, text),
      text,
      cloudError: result.error
    })
  }

  logWhatsApp(order, { status, via: 'link', ok: true })
  save()
  emitCafe('order-updated', order)
  res.json({
    sent: false,
    mode: 'link',
    link: waLink(order.customerPhone, text),
    text
  })
})

// ----- tables & QR -----
app.get('/api/admin/tables', async (req, res, next) => {
  try {
    const db = data()
    const today = istDateKey()
    const tables = db.tables
      .slice()
      .sort((a, b) => a.code.localeCompare(b.code))
    const out = await Promise.all(
      tables.map(async t => {
        const url = tableUrl(req, t)
        const todays = db.orders.filter(
          o => o.tableId === t.id && o.tokenDate === today
        )
        return {
          ...t,
          url,
          qr: await QRCode.toDataURL(url, QR_SMALL),
          openOrders: todays.filter(o => ACTIVE_STATUSES.includes(o.status))
            .length,
          ordersToday: todays.length
        }
      })
    )
    res.json(out)
  } catch (e) {
    next(e)
  }
})

app.post('/api/admin/tables', async (req, res, next) => {
  try {
    const db = data()
    const label = sanitizeText(req.body?.label, 40)
    if (label.length < 2)
      return jsonError(res, 400, 'Table name is required, e.g. "Table 11".')
    let code = sanitizeText(req.body?.code, 10)
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
    if (!code) {
      const used = new Set(db.tables.map(t => t.code))
      let n = db.tables.length + 1
      while (used.has(`T${String(n).padStart(2, '0')}`)) n++
      code = `T${String(n).padStart(2, '0')}`
    }
    if (db.tables.some(t => t.code === code))
      return jsonError(res, 409, `Table code "${code}" already exists.`)
    if (db.tables.some(t => t.label.toLowerCase() === label.toLowerCase()))
      return jsonError(res, 409, `A table named "${label}" already exists.`)
    const seats = Math.min(30, Math.max(1, parseInt(req.body?.seats, 10) || 4))
    const table = {
      id: newId(),
      code,
      label,
      seats,
      active: true,
      createdAt: new Date().toISOString()
    }
    db.tables.push(table)
    save()
    const url = tableUrl(req, table)
    const qr = await QRCode.toDataURL(url, QR_BIG)
    emitCafe('tables-updated', {})
    res.status(201).json({ table: { ...table, url }, url, qr })
  } catch (e) {
    next(e)
  }
})

app.patch('/api/admin/tables/:id', (req, res) => {
  const db = data()
  const table = db.tables.find(t => t.id === req.params.id)
  if (!table) return jsonError(res, 404, 'Table not found.')
  const patch = req.body || {}
  if (patch.label !== undefined) {
    const label = sanitizeText(patch.label, 40)
    if (label.length < 2) return jsonError(res, 400, 'Table name is too short.')
    if (
      db.tables.some(
        t => t.id !== table.id && t.label.toLowerCase() === label.toLowerCase()
      )
    )
      return jsonError(res, 409, `A table named "${label}" already exists.`)
    table.label = label
  }
  if (patch.seats !== undefined)
    table.seats = Math.min(
      30,
      Math.max(1, parseInt(patch.seats, 10) || table.seats)
    )
  if (patch.active !== undefined) table.active = patch.active === true
  save()
  emitCafe('tables-updated', {})
  res.json(table)
})

app.delete('/api/admin/tables/:id', (req, res) => {
  const db = data()
  const table = db.tables.find(t => t.id === req.params.id)
  if (!table) return jsonError(res, 404, 'Table not found.')
  const open = db.orders.some(
    o => o.tableId === table.id && ACTIVE_STATUSES.includes(o.status)
  )
  if (open)
    return jsonError(
      res,
      409,
      'This table has open orders. Complete them before deleting the table.'
    )
  db.tables = db.tables.filter(t => t.id !== table.id)
  save()
  emitCafe('tables-updated', {})
  res.json({ ok: true })
})

app.get('/api/admin/tables/:id/qr', async (req, res, next) => {
  try {
    const table = data().tables.find(t => t.id === req.params.id)
    if (!table) return jsonError(res, 404, 'Table not found.')
    const url = tableUrl(req, table)
    const qr = await QRCode.toDataURL(url, QR_BIG)
    res.json({ url, qr, table })
  } catch (e) {
    next(e)
  }
})

// ----- menu -----
app.get('/api/admin/menu', (req, res) => {
  const db = data()
  res.json({
    categories: db.categories.slice().sort((a, b) => a.sortOrder - b.sortOrder),
    items: db.items.slice()
  })
})

app.post('/api/admin/categories', (req, res) => {
  const db = data()
  const name = sanitizeText(req.body?.name, 40)
  if (name.length < 2) return jsonError(res, 400, 'Category name is required.')
  if (db.categories.some(c => c.name.toLowerCase() === name.toLowerCase()))
    return jsonError(res, 409, 'This category already exists.')
  const category = {
    id: newId(),
    name,
    sortOrder: db.categories.length,
    active: true
  }
  db.categories.push(category)
  save()
  res.status(201).json(category)
})

app.patch('/api/admin/categories/:id', (req, res) => {
  const db = data()
  const category = db.categories.find(c => c.id === req.params.id)
  if (!category) return jsonError(res, 404, 'Category not found.')
  if (req.body?.name !== undefined) {
    const name = sanitizeText(req.body.name, 40)
    if (name.length < 2)
      return jsonError(res, 400, 'Category name is too short.')
    category.name = name
  }
  if (req.body?.active !== undefined) category.active = req.body.active === true
  if (req.body?.sortOrder !== undefined)
    category.sortOrder = Number(req.body.sortOrder) || 0
  save()
  res.json(category)
})

app.delete('/api/admin/categories/:id', (req, res) => {
  const db = data()
  if (!db.categories.some(c => c.id === req.params.id))
    return jsonError(res, 404, 'Category not found.')
  if (db.items.some(i => i.categoryId === req.params.id))
    return jsonError(
      res,
      409,
      'Move or delete the items in this category first.'
    )
  db.categories = db.categories.filter(c => c.id !== req.params.id)
  save()
  res.json({ ok: true })
})

app.post('/api/admin/items', (req, res) => {
  const db = data()
  const name = sanitizeText(req.body?.name, 80)
  const price = Number(req.body?.price)
  if (name.length < 2) return jsonError(res, 400, 'Item name is required.')
  if (!Number.isFinite(price) || price < 0 || price > 100000)
    return jsonError(res, 400, 'Enter a valid price.')
  const category = db.categories.find(
    c => c.id === String(req.body?.categoryId || '')
  )
  if (!category) return jsonError(res, 400, 'Please choose a valid category.')
  const item = {
    id: newId(),
    categoryId: category.id,
    name,
    description: sanitizeText(req.body?.description, 200),
    price: Math.round(price),
    emoji: sanitizeText(req.body?.emoji, 8) || '🍽️',
    veg: req.body?.veg !== false,
    available: req.body?.available !== false,
    featured: req.body?.featured === true
  }
  db.items.push(item)
  save()
  res.status(201).json(item)
})

app.patch('/api/admin/items/:id', (req, res) => {
  const db = data()
  const item = db.items.find(i => i.id === req.params.id)
  if (!item) return jsonError(res, 404, 'Item not found.')
  const b = req.body || {}
  if (b.name !== undefined) {
    const name = sanitizeText(b.name, 80)
    if (name.length < 2) return jsonError(res, 400, 'Item name is too short.')
    item.name = name
  }
  if (b.price !== undefined) {
    const price = Number(b.price)
    if (!Number.isFinite(price) || price < 0 || price > 100000)
      return jsonError(res, 400, 'Enter a valid price.')
    item.price = Math.round(price)
  }
  if (b.categoryId !== undefined) {
    const category = db.categories.find(c => c.id === String(b.categoryId))
    if (!category) return jsonError(res, 400, 'Please choose a valid category.')
    item.categoryId = category.id
  }
  if (b.description !== undefined)
    item.description = sanitizeText(b.description, 200)
  if (b.emoji !== undefined) item.emoji = sanitizeText(b.emoji, 8) || '🍽️'
  if (b.veg !== undefined) item.veg = b.veg === true
  if (b.available !== undefined) item.available = b.available === true
  if (b.featured !== undefined) item.featured = b.featured === true
  save()
  res.json(item)
})

app.delete('/api/admin/items/:id', (req, res) => {
  const db = data()
  if (!db.items.some(i => i.id === req.params.id))
    return jsonError(res, 404, 'Item not found.')
  db.items = db.items.filter(i => i.id !== req.params.id)
  save()
  res.json({ ok: true })
})

// ----- offers -----
app.get('/api/admin/offers', (req, res) => res.json(data().offers))

app.post('/api/admin/offers', (req, res) => {
  const db = data()
  const title = sanitizeText(req.body?.title, 60)
  if (title.length < 2) return jsonError(res, 400, 'Offer title is required.')
  const offer = {
    id: newId(),
    title,
    badge: sanitizeText(req.body?.badge, 20).toUpperCase() || 'OFFER',
    description: sanitizeText(req.body?.description, 140),
    code: sanitizeText(req.body?.code, 20).toUpperCase(),
    active: req.body?.active !== false,
    createdAt: new Date().toISOString()
  }
  db.offers.push(offer)
  save()
  res.status(201).json(offer)
})

app.patch('/api/admin/offers/:id', (req, res) => {
  const db = data()
  const offer = db.offers.find(o => o.id === req.params.id)
  if (!offer) return jsonError(res, 404, 'Offer not found.')
  const b = req.body || {}
  if (b.title !== undefined) {
    const title = sanitizeText(b.title, 60)
    if (title.length < 2)
      return jsonError(res, 400, 'Offer title is too short.')
    offer.title = title
  }
  if (b.badge !== undefined)
    offer.badge = sanitizeText(b.badge, 20).toUpperCase() || 'OFFER'
  if (b.description !== undefined)
    offer.description = sanitizeText(b.description, 140)
  if (b.code !== undefined) offer.code = sanitizeText(b.code, 20).toUpperCase()
  if (b.active !== undefined) offer.active = b.active === true
  save()
  res.json(offer)
})

app.delete('/api/admin/offers/:id', (req, res) => {
  const db = data()
  db.offers = db.offers.filter(o => o.id !== req.params.id)
  save()
  res.json({ ok: true })
})

// ----- reservations -----
app.get('/api/admin/reservations', (req, res) => {
  const db = data()
  const rows = db.reservations
    .slice()
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
  res.json({ today: istDateKey(), reservations: rows })
})

const RESERVATION_STATUSES = ['pending', 'confirmed', 'seated', 'cancelled']
app.patch('/api/admin/reservations/:id', (req, res) => {
  const db = data()
  const reservation = db.reservations.find(r => r.id === req.params.id)
  if (!reservation) return jsonError(res, 404, 'Reservation not found.')
  const b = req.body || {}
  if (b.status !== undefined) {
    if (!RESERVATION_STATUSES.includes(b.status))
      return jsonError(res, 400, 'Invalid reservation status.')
    reservation.status = b.status
  }
  if (b.tableId !== undefined) {
    if (b.tableId) {
      const table = db.tables.find(t => t.id === String(b.tableId))
      if (!table) return jsonError(res, 400, 'Table not found.')
      reservation.tableId = table.id
    } else reservation.tableId = null
  }
  if (
    ['confirmed', 'seated'].includes(reservation.status) &&
    reservation.tableId
  ) {
    const clash = db.reservations.find(
      r =>
        r.id !== reservation.id &&
        r.tableId === reservation.tableId &&
        r.date === reservation.date &&
        r.time === reservation.time &&
        ['confirmed', 'seated'].includes(r.status)
    )
    if (clash)
      return jsonError(
        res,
        409,
        `${
          db.tables.find(t => t.id === reservation.tableId)?.label ||
          'This table'
        } is already reserved at ${reservation.time} on ${reservation.date} (${
          clash.name
        }).`
      )
  }
  save()
  emitCafe('reservation-updated', reservation)
  res.json(reservation)
})

app.delete('/api/admin/reservations/:id', (req, res) => {
  const db = data()
  db.reservations = db.reservations.filter(r => r.id !== req.params.id)
  save()
  res.json({ ok: true })
})

// ---------- static client (production build) ----------
const distDir = DIST_DIR
// ---------- production frontend hosting ----------
if (SERVES_CLIENT && !IS_VERCEL) {
  app.use(express.static(DIST_DIR));

  app.get(/^\/(?!api\/|socket\.io\/).*/, (req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

// Backend root health check
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'ApnaBuzz API is running',
    status: 'healthy'
  });
});

app.use((err, req, res, next) => {
  console.error(err)
  res.status(500).json({ message: 'Unexpected server error.' })
})

const PORT = Number(process.env.PORT) > 0 ? Number(process.env.PORT) : 5000
if (!IS_VERCEL && server) {
  server.listen(PORT, () => {
    console.log(`ApnaBuzz API running on http://localhost:${PORT}`)
    if (SERVES_CLIENT)
      console.log(
        `ApnaBuzz app: http://localhost:${PORT}/  ·  Admin: http://localhost:${PORT}/admin`
      )
  })
}

export default app
