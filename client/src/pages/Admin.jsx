import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { BadgePercent, CalendarClock, ClipboardList, LogOut, QrCode, UtensilsCrossed } from 'lucide-react';
import { api, getApiError, newSocket } from '../api.js';
import Logo from '../components/Logo.jsx';
import OrdersTab from './admin/OrdersTab.jsx';
import TablesTab from './admin/TablesTab.jsx';
import MenuTab from './admin/MenuTab.jsx';
import OffersTab from './admin/OffersTab.jsx';
import ReservationsTab from './admin/ReservationsTab.jsx';

const TABS = [
  { key: 'orders', label: 'Orders', icon: ClipboardList },
  { key: 'tables', label: 'Tables & QR', icon: QrCode },
  { key: 'menu', label: 'Menu', icon: UtensilsCrossed },
  { key: 'offers', label: 'Offers', icon: BadgePercent },
  { key: 'reservations', label: 'Reservations', icon: CalendarClock },
];

export default function Admin() {
  const nav = useNavigate();
  const [me, setMe] = useState(null);
  const [tab, setTab] = useState('orders');
  const [socket, setSocket] = useState(null);
  const [online, setOnline] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const showToast = (message, type = 'ok') => {
    setToast({ message, type, id: Date.now() });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3800);
  };

  useEffect(() => {
    const token = localStorage.getItem('ab_token');
    if (!token) { nav('/login', { replace: true }); return undefined; }
    api.get('/admin/me')
      .then((r) => setMe(r.data))
      .catch((e) => {
        if (e.response?.status === 401) { localStorage.removeItem('ab_token'); nav('/login', { replace: true }); }
        else showToast(getApiError(e, 'Admin profile load nahi hua'), 'error');
      });
    const s = newSocket();
    s.on('connect', () => { setOnline(true); s.emit('join-cafe', token); });
    s.on('disconnect', () => setOnline(false));
    setSocket(s);
    return () => { s.disconnect(); clearTimeout(toastTimer.current); };
  }, [nav]);

  const logout = () => {
    localStorage.removeItem('ab_token');
    nav('/login', { replace: true });
  };

  const activeTab = TABS.find((t) => t.key === tab) || TABS[0];

  return (
    <div className="admin-shell">
      <aside className="admin-side">
        <div className="side-brand">
          <Logo size="sm" />
          <span className="side-tag">CAFE ADMIN</span>
        </div>
        <nav className="side-nav">
          {TABS.map((t) => (
            <button key={t.key} className={`side-btn ${tab === t.key ? 'active' : ''}`} onClick={() => setTab(t.key)}>
              <t.icon size={18} /> <span>{t.label}</span>
            </button>
          ))}
        </nav>
        <div className="side-foot">
          <span className={`live-pill ${online ? 'on' : ''}`}><i /> {online ? 'Live' : 'Offline'}</span>
          {me?.cafe && <small className="side-cafe">{me.cafe.name} · Napier Town</small>}
          <button className="side-btn logout" onClick={logout}><LogOut size={17} /> <span>Sign out</span></button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-top">
          <div>
            <span className="eyebrow">APNABUZZ DASHBOARD</span>
            <h1>{activeTab.label}</h1>
          </div>
          <div className="admin-top-right">
            <span className="chip"><CalendarClock size={14} /> {new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short' })}</span>
            {me && <span className="chip gold">{me.user?.name || me.user?.email}</span>}
          </div>
        </header>
        {tab === 'orders' && <OrdersTab socket={socket} showToast={showToast} whatsappCloud={me?.whatsappCloud} />}
        {tab === 'tables' && <TablesTab socket={socket} showToast={showToast} />}
        {tab === 'menu' && <MenuTab showToast={showToast} />}
        {tab === 'offers' && <OffersTab showToast={showToast} />}
        {tab === 'reservations' && <ReservationsTab socket={socket} showToast={showToast} />}
      </main>

      <AnimatePresence>
        {toast && (
          <motion.div key={toast.id} className={`toast ${toast.type}`} initial={{ opacity: 0, y: -18, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -12, scale: 0.95 }}>
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
