import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight, BellRing, CheckCircle2, ChefHat, Clock, Leaf, MapPin, MessageCircle, Minus, PartyPopper,
  Phone, Plus, ReceiptText, RefreshCw, Search, ShoppingBag, Sparkles, Table2, Trash2, X,
} from 'lucide-react';
import { api, getApiError, money, newSocket } from '../api.js';
import Logo from '../components/Logo.jsx';
import Reveal from '../components/Reveal.jsx';
import OffersStrip from '../components/OffersStrip.jsx';
import ReserveForm from '../components/ReserveForm.jsx';
import { HERO_FOOD_ITEMS, getFoodImage } from '../foodImages.js';

const STEPS = [
  { key: 'pending', label: 'Order mil gaya', hint: 'Cafe ne order receive kar liya hai', icon: ReceiptText },
  { key: 'accepted', label: 'Cafe ne accept kiya', hint: 'Order confirm ho gaya', icon: CheckCircle2 },
  { key: 'preparing', label: 'Kitchen mein ban raha hai', hint: 'Fresh food taiyaar ho raha hai', icon: ChefHat },
  { key: 'ready', label: 'Ready — counter se lein', hint: 'Counter par apna token number batayein', icon: BellRing },
  { key: 'completed', label: 'Complete', hint: 'Enjoy your meal!', icon: PartyPopper },
];

export default function Customer() {
  const { code: rawCode } = useParams();
  const code = decodeURIComponent(rawCode || '').toUpperCase();
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cart, setCart] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth < 720);
  const [activeCat, setActiveCat] = useState('all');
  const [search, setSearch] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [pop, setPop] = useState(null);
  const [pulse, setPulse] = useState(false);
  const [order, setOrder] = useState(null);
  const [placing, setPlacing] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [note, setNote] = useState('');
  const guest = useMemo(() => {
    try { return JSON.parse(localStorage.getItem('ab_guest') || '{}'); } catch { return {}; }
  }, []);
  const [customerName, setCustomerName] = useState(guest.name || '');
  const [customerPhone, setCustomerPhone] = useState(guest.phone || '');
  const [instructions, setInstructions] = useState('');
  const [whatsappOptIn, setWhatsappOptIn] = useState(true);
  const socketRef = useRef(null);
  const menuRef = useRef(null);
  const trackRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/public/table/${encodeURIComponent(code)}`);
      setInfo(res.data);
    } catch (err) {
      setError(getApiError(err, 'Menu load nahi ho paya. Internet check karke dobara try karein.'));
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 720);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (cartOpen) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [cartOpen]);

  useEffect(() => () => { socketRef.current?.disconnect(); }, []);

  const flash = (msg) => {
    setNote(msg);
    setTimeout(() => setNote(''), 1800);
  };

  const copyText = async (text) => {
    try { await navigator.clipboard.writeText(text); flash(`Code ${text} copy ho gaya`); } catch { /* ignore */ }
  };

  const cartCount = cart.reduce((s, x) => s + x.quantity, 0);
  const total = cart.reduce((s, x) => s + x.price * x.quantity, 0);
  const qtyOf = (itemId) => cart.find((x) => x.itemId === itemId)?.quantity || 0;

  const add = (item) => {
    setCart((old) => {
      const found = old.find((x) => x.itemId === item.id);
      if (found) return old.map((x) => (x.itemId === item.id ? { ...x, quantity: Math.min(20, x.quantity + 1) } : x));
      return [...old, { itemId: item.id, name: item.name, price: item.price, emoji: item.emoji || '🍽️', quantity: 1 }];
    });
    setPop({ itemId: item.id, key: Date.now() });
    setPulse(true);
    setTimeout(() => setPulse(false), 280);
  };

  const change = (itemId, delta) => {
    setCart((old) => old
      .map((x) => (x.itemId === itemId ? { ...x, quantity: Math.min(20, x.quantity + delta) } : x))
      .filter((x) => x.quantity > 0));
  };

  const removeLine = (itemId) => setCart((old) => old.filter((x) => x.itemId !== itemId));

  const categories = info?.categories || [];
  const items = info?.items || [];

  const visibleByCat = useMemo(() => {
    const q = search.trim().toLowerCase();
    const match = (item) => (!q || item.name.toLowerCase().includes(q) || (item.description || '').toLowerCase().includes(q)) && (!vegOnly || item.veg);
    const list = categories
      .filter((c) => activeCat === 'all' || c.id === activeCat)
      .map((c) => ({ category: c, items: items.filter((i) => i.categoryId === c.id && match(i)) }))
      .filter((group) => group.items.length > 0);
    return list;
  }, [categories, items, activeCat, search, vegOnly]);

  const startTracking = (placed) => {
    socketRef.current?.disconnect();
    const socket = newSocket();
    socketRef.current = socket;
    socket.on('connect', () => socket.emit('join-order', placed.trackingToken));
    socket.on('order-updated', (updated) => {
      setOrder((prev) => (prev && prev.trackingToken === updated.trackingToken ? { ...prev, ...updated } : prev));
    });
  };

  const placeOrder = async () => {
    setCheckoutError('');
    if (!info?.table) return setCheckoutError('Table verify nahi hui. Page refresh karein.');
    if (customerName.trim().length < 2) return setCheckoutError('Apna naam likhein.');
    if (customerPhone.replace(/\D/g, '').length < 10) return setCheckoutError('Sahi mobile number likhein, e.g. 98765 43210.');
    if (!cart.length) return setCheckoutError('Cart khali hai.');
    setPlacing(true);
    try {
      let key = localStorage.getItem('ab_pending_key');
      if (!key) {
        key = (crypto.randomUUID && crypto.randomUUID()) || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        localStorage.setItem('ab_pending_key', key);
      }
      const res = await api.post('/public/orders', {
        tableCode: info.table.code,
        items: cart.map((x) => ({ itemId: x.itemId, quantity: x.quantity })),
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        whatsappOptIn,
        instructions: instructions.trim(),
        idempotencyKey: key,
      });
      localStorage.removeItem('ab_pending_key');
      localStorage.setItem('ab_guest', JSON.stringify({ name: customerName.trim(), phone: customerPhone.trim() }));
      const placed = res.data;
      setOrder(placed);
      setCart([]);
      setCartOpen(false);
      setInstructions('');
      startTracking(placed);
      setTimeout(() => trackRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
    } catch (err) {
      setCheckoutError(getApiError(err, 'Order place nahi hua. Dobara try karein.'));
    } finally {
      setPlacing(false);
    }
  };

  const newOrder = () => {
    socketRef.current?.disconnect();
    setOrder(null);
    setActiveCat('all');
    setSearch('');
    setTimeout(() => menuRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
  };

  // ---------- loading / error states ----------
  if (loading) {
    return (
      <div className="page">
        <TableTopbar loading code={code} />
        <div className="wrap">
          <div className="hero skeleton-hero" />
          <div className="skeleton-grid">{[1, 2, 3, 4, 5, 6].map((n) => <div key={n} className="skeleton-card" />)}</div>
        </div>
      </div>
    );
  }

  if (error || !info) {
    return (
      <div className="page">
        <TableTopbar code={code} />
        <div className="wrap">
          <div className="panel center-panel">
            <div className="big-emoji">😕</div>
            <h1>Table nahi mila</h1>
            <p>{error || 'Yeh table active nahi hai.'}</p>
            <div className="panel-actions">
              <button className="btn primary" onClick={load}><RefreshCw size={16} /> Dobara try karein</button>
              <Link to="/" className="btn secondary">Home</Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const { cafe, table } = info;

  // ---------- order tracking view ----------
  if (order) {
    const stepIndex = STEPS.findIndex((s) => s.key === order.status);
    const cancelled = ['rejected', 'cancelled'].includes(order.status);
    const readyMsg = (order.whatsappLog || []).find((l) => l.status === 'ready' && l.ok);
    return (
      <div className="page">
        <TableTopbar code={code} tableLabel={table.label} />
        <div className="wrap" ref={trackRef}>
          <motion.section className="track-card" initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}>
            <div className="track-head">
              <div>
                <span className="eyebrow">ORDER CONFIRMED</span>
                <h1>Order mil gaya, {order.customerName.split(' ')[0]}!</h1>
                <p className="muted">{table.label} · {order.orderNumber}</p>
              </div>
              <motion.div className="token-disc" initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 12, delay: 0.15 }}>
                <span>TOKEN</span>
                <b>#{order.tokenNumber}</b>
              </motion.div>
            </div>

            {cancelled ? (
              <div className="alert">Yeh order {order.status === 'rejected' ? 'reject' : 'cancel'} ho gaya hai. Staff se baat karein.</div>
            ) : (
              <div className="timeline">
                {STEPS.map((step, i) => {
                  const doneStep = i <= stepIndex;
                  const current = i === stepIndex;
                  return (
                    <motion.div key={step.key} className={`tl-step ${doneStep ? 'done' : ''} ${current ? 'current' : ''}`} initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.08 }}>
                      <div className="tl-dot"><step.icon size={17} /></div>
                      <div className="tl-body">
                        <b>{step.label}</b>
                        <small>{current ? step.hint : doneStep ? 'Ho gaya' : 'Baad mein'}</small>
                      </div>
                      {current && !['completed'].includes(order.status) && (
                        <motion.span className="tl-live" animate={{ opacity: [0.35, 1, 0.35] }} transition={{ repeat: Infinity, duration: 1.6 }}>LIVE</motion.span>
                      )}
                    </motion.div>
                  );
                })}
              </div>
            )}

            {order.status === 'ready' && (
              <motion.div className="ready-banner" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 240, damping: 14 }}>
                <BellRing size={20} /> Aapka order ready hai! Counter par Token #{order.tokenNumber} batayein.
              </motion.div>
            )}

            <div className="track-grid">
              <div className="track-box">
                <h3>Order details</h3>
                {order.items.map((it, i) => (
                  <div className="line" key={i}><span>{it.quantity} × {it.name}</span><b>{money(it.price * it.quantity)}</b></div>
                ))}
                <div className="line total"><span>Total (counter par pay)</span><b>{money(order.total)}</b></div>
                {order.instructions && <p className="muted">Note: {order.instructions}</p>}
              </div>
              <div className="track-box">
                <h3>Update</h3>
                <p className="wa-line"><MessageCircle size={16} /> {readyMsg ? 'WhatsApp par "Ready" message bheja gaya ✓' : order.whatsappOptIn ? `Order ready hone par ${order.customerPhone} par WhatsApp message aayega.` : 'WhatsApp update ke liye opt-in nahi kiya gaya.'}</p>
                <p className="muted">Yeh page khula rakhein — status live update hota rahega.</p>
                <div className="track-actions">
                  <button className="btn primary" onClick={newOrder}><Plus size={17} /> Ek aur order karein</button>
                  <a href="#reserve" className="btn secondary">Table reserve karein</a>
                </div>
              </div>
            </div>
          </motion.section>

          <OffersStrip offers={info.offers || []} onCopy={copyText} />
          <ReserveForm tables={info.tables || []} defaultTableId={table.id} />
        </div>
        {note && <div className="float-note">{note}</div>}
      </div>
    );
  }

  // ---------- table menu view ----------
  return (
    <div className="page">
      <TableTopbar code={code} tableLabel={table.label} />

      <main className="wrap">
        <section className="hero hero-table">
          <div className="hero-glow g1" />
          <div className="hero-glow g2" />
          <div className="hero-floor" />
          <div className="hero-grid">
            <div className="hero-copy">
              <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6 }}>
                <Logo size="xl" />
              </motion.div>
              <motion.p className="hero-tag" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12, duration: 0.5 }}>
                {cafe.tagline || 'Har Thali Mein Buzz'}
              </motion.p>
              <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.55 }}>
                Aapka table taiyaar hai!
              </motion.h1>
              <motion.div className="hero-chips" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}>
                <span className="table-pill"><Table2 size={15} /> {table.label}</span>
                <span className="chip"><Clock size={14} /> {cafe.hours}</span>
                <span className="chip"><MapPin size={14} /> Napier Town</span>
              </motion.div>
              <motion.div className="hero-cta" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.38 }}>
                <a href="#menu" className="btn primary big">Menu dekhein <ArrowRight size={18} /></a>
                <a href="#reserve" className="btn secondary big">Table reserve karein</a>
              </motion.div>
            </div>
            <div className="hero-deck" aria-hidden="true">
              <div className="deck-ring" />
              {HERO_FOOD_ITEMS.slice(0, 4).map((item, i) => (
                <motion.div key={item.name} className={`float-tile t${i + 1}`} animate={{ y: [0, -14, 0], rotate: [0, i % 2 ? 5 : -5, 0] }} transition={{ repeat: Infinity, duration: 3.4 + i * 0.5, delay: i * 0.2, ease: 'easeInOut' }}>
                  <img src={item.image} alt="" loading="eager" />
                  <span>{item.name}</span>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        <OffersStrip offers={info.offers || []} onCopy={copyText} />

        <section ref={menuRef} id="menu" className="menu-block">
          <Reveal>
            <div className="section-head">
              <div>
                <span className="eyebrow">OUR MENU</span>
                <h2>Kya khaayenge aaj?</h2>
              </div>
              <span className="muted">{items.length} items · Fresh &amp; made to order</span>
            </div>
          </Reveal>

          <div className="menu-tools">
            <div className="cat-chips">
              <button className={`cat-chip ${activeCat === 'all' ? 'on' : ''}`} onClick={() => setActiveCat('all')}>All</button>
              {categories.map((c) => (
                <button key={c.id} className={`cat-chip ${activeCat === c.id ? 'on' : ''}`} onClick={() => setActiveCat(c.id)}>{c.name}</button>
              ))}
            </div>
            <div className="menu-filters">
              <div className="search-box"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Dish search karein..." /></div>
              <button className={`veg-toggle ${vegOnly ? 'on' : ''}`} onClick={() => setVegOnly((v) => !v)}><Leaf size={15} /> Pure Veg</button>
            </div>
          </div>

          {visibleByCat.length === 0 && (
            <div className="panel center-panel">
              <div className="big-emoji">🔍</div>
              <h3>Koi dish nahi mili</h3>
              <p className="muted">Search ya filter badal kar dekhein.</p>
            </div>
          )}

          {visibleByCat.map((group, gi) => (
            <div className="menu-section" key={group.category.id}>
              <Reveal>
                <div className="cat-title"><h3>{group.category.name}</h3><span>{group.items.length} items</span></div>
              </Reveal>
              <div className="menu-grid">
                {group.items.map((item, i) => {
                  const qty = qtyOf(item.id);
                  return (
                    <Reveal key={item.id} delay={(i % 3) * 0.06} y={22}>
                      <motion.article className={`food-card ${qty ? 'in-cart' : ''}`} whileHover={{ y: -6, rotateX: 3, rotateY: -2 }} transition={{ type: 'spring', stiffness: 260, damping: 20 }}>
                        <div className="food-visual">
                          <img className="food-photo" src={getFoodImage(item)} alt={item.name} loading="lazy" />
                          {item.featured && <span className="food-badge"><Sparkles size={12} /> Bestseller</span>}
                          <span className={`veg-mark ${item.veg ? 'veg' : 'nonveg'}`} title={item.veg ? 'Veg' : 'Non-veg'} />
                        </div>
                        <div className="food-info">
                          <div>
                            <h4>{item.name}</h4>
                            <p>{item.description}</p>
                            <b className="price">{money(item.price)}</b>
                          </div>
                          <div className="add-wrap">
                            <AnimatePresence>
                              {pop?.itemId === item.id && (
                                <motion.span key={pop.key} className="plus-one" initial={{ opacity: 0, y: 0, scale: 0.6 }} animate={{ opacity: 1, y: -34, scale: 1.15 }} exit={{ opacity: 0, y: -50 }} transition={{ duration: 0.5 }}>
                                  +1
                                </motion.span>
                              )}
                            </AnimatePresence>
                            {qty === 0 ? (
                              <motion.button className="add-btn" onClick={() => add(item)} whileTap={{ scale: 0.88 }} whileHover={{ scale: 1.05 }}>
                                <Plus size={16} /> Add
                              </motion.button>
                            ) : (
                              <motion.div className="qty-stepper" initial={{ scale: 0.8 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 18 }}>
                                <button onClick={() => change(item.id, -1)} aria-label="Remove one"><Minus size={14} /></button>
                                <b>{qty}</b>
                                <button onClick={() => change(item.id, 1)} aria-label="Add one"><Plus size={14} /></button>
                              </motion.div>
                            )}
                          </div>
                        </div>
                      </motion.article>
                    </Reveal>
                  );
                })}
              </div>
            </div>
          ))}
        </section>

        <ReserveForm tables={info.tables || []} defaultTableId={table.id} />

        <section className="visit">
          <Reveal>
            <div className="visit-card">
              <div>
                <span className="eyebrow">APNABUZZ</span>
                <h2>Counter par pay karein</h2>
                <p className="visit-addr"><MapPin size={17} /> {cafe.address}</p>
                <p className="visit-addr"><Phone size={17} /> {cafe.phone}</p>
                <div className="visit-actions">
                  <a className="btn primary" href={`tel:${cafe.phone.replace(/\s/g, '')}`}><Phone size={16} /> Call cafe</a>
                  <a className="btn whatsapp" href={`https://wa.me/${cafe.whatsapp}`} target="_blank" rel="noreferrer"><MessageCircle size={16} /> WhatsApp</a>
                  <a className="btn secondary" href={cafe.mapsUrl} target="_blank" rel="noreferrer"><MapPin size={16} /> Directions</a>
                </div>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="site-footer">
        <Logo size="xs" />
        <span>Har Thali Mein Buzz · Napier Town, Jabalpur</span>
      </footer>

      {/* sticky cart bar */}
      <AnimatePresence>
        {cartCount > 0 && !cartOpen && (
          <motion.div className="cart-bar" initial={{ y: 90 }} animate={{ y: 0 }} exit={{ y: 110 }} transition={{ type: 'spring', stiffness: 320, damping: 28 }}>
            <motion.button className="cart-bar-btn" onClick={() => setCartOpen(true)} animate={pulse ? { scale: [1, 1.04, 1] } : { scale: 1 }} transition={{ duration: 0.28 }}>
              <span className="cart-bar-icon"><ShoppingBag size={20} /><motion.b key={cartCount} className="cart-count" initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 12 }}>{cartCount}</motion.b></span>
              <span className="cart-bar-text"><small>{table.label}</small><b>{money(total)}</b></span>
              <span className="cart-bar-go">View cart <ArrowRight size={17} /></span>
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* cart drawer */}
      <AnimatePresence>
        {cartOpen && (
          <>
            <motion.div className="drawer-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setCartOpen(false)} />
            <motion.aside
              className={`cart-drawer ${isMobile ? 'mobile' : ''}`}
              initial={isMobile ? { y: '100%' } : { x: '100%' }}
              animate={isMobile ? { y: 0 } : { x: 0 }}
              exit={isMobile ? { y: '100%' } : { x: '100%' }}
              transition={{ type: 'spring', stiffness: 300, damping: 34 }}
            >
              <header className="drawer-head">
                <div>
                  <span className="eyebrow">YOUR ORDER</span>
                  <h2><ShoppingBag size={20} /> {table.label}</h2>
                </div>
                <button className="icon-btn" onClick={() => setCartOpen(false)} aria-label="Close cart"><X size={20} /></button>
              </header>

              <div className="drawer-body">
                {cart.length === 0 ? (
                  <div className="empty-cart"><div className="big-emoji">🛒</div><p>Cart khali hai. Menu se kuch tasty add karein!</p><button className="btn secondary" onClick={() => setCartOpen(false)}>Menu dekhein</button></div>
                ) : (
                  <>
                    <div className="cart-lines">
                      <AnimatePresence initial={false}>
                        {cart.map((line) => (
                          <motion.div key={line.itemId} className="cart-line" layout initial={{ opacity: 0, y: 14, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 60, height: 0, marginBottom: 0, paddingTop: 0, paddingBottom: 0 }} transition={{ duration: 0.24 }}>
                            <img className="cart-photo" src={getFoodImage(line)} alt="" loading="lazy" />
                            <div className="cart-line-info">
                              <b>{line.name}</b>
                              <small>{money(line.price)} each</small>
                            </div>
                            <div className="qty-stepper small">
                              <button onClick={() => change(line.itemId, -1)} aria-label="Remove one"><Minus size={13} /></button>
                              <b>{line.quantity}</b>
                              <button onClick={() => change(line.itemId, 1)} aria-label="Add one"><Plus size={13} /></button>
                            </div>
                            <b className="cart-line-total">{money(line.price * line.quantity)}</b>
                            <button className="trash" onClick={() => removeLine(line.itemId)} aria-label="Remove item"><Trash2 size={15} /></button>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                    </div>

                    <div className="checkout">
                      <h3>Order confirm karne ke liye details bharein</h3>
                      <div className="field-row">
                        <div className="field">
                          <label>Your name</label>
                          <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="e.g. Aman Sharma" maxLength={60} />
                        </div>
                        <div className="field">
                          <label>Mobile / WhatsApp number</label>
                          <input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="98765 43210" inputMode="tel" maxLength={18} />
                        </div>
                      </div>
                      <div className="field">
                        <label>Any instructions? (optional)</label>
                        <input value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Less spicy, extra chutney..." maxLength={300} />
                      </div>
                      <label className="consent">
                        <input type="checkbox" checked={whatsappOptIn} onChange={(e) => setWhatsappOptIn(e.target.checked)} />
                        <span>Order ready hone par is number par ek WhatsApp message bhejein.</span>
                      </label>
                      {checkoutError && <div className="form-error">{checkoutError}</div>}
                    </div>
                  </>
                )}
              </div>

              {cart.length > 0 && (
                <footer className="drawer-foot">
                  <div className="bill">
                    <div><span>Item total</span><span>{money(total)}</span></div>
                    <div><span>Payment</span><span>Counter par</span></div>
                    <div className="bill-total"><span>Total</span><b>{money(total)}</b></div>
                  </div>
                  <motion.button className="btn primary full big" onClick={placeOrder} disabled={placing} whileTap={{ scale: 0.97 }}>
                    {placing ? 'Order bheja ja raha hai...' : <>Order confirm karein · {money(total)} <ArrowRight size={18} /></>}
                  </motion.button>
                </footer>
              )}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {note && <div className="float-note">{note}</div>}
    </div>
  );
}

function TableTopbar({ code, tableLabel, loading }) {
  return (
    <header className="topbar">
      <Link to="/" className="brand"><Logo size="sm" /></Link>
      <div className="top-nav">
        {tableLabel ? (
          <span className="table-pill"><Table2 size={15} /> {tableLabel}</span>
        ) : loading ? (
          <span className="table-pill muted">Loading...</span>
        ) : (
          <span className="table-pill"><Table2 size={15} /> {code}</span>
        )}
      </div>
    </header>
  );
}
