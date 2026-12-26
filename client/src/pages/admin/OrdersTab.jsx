import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BellRing, Check, ChefHat, MessageCircle, Phone, RefreshCw, Table2, User, XCircle,
} from 'lucide-react';
import { api, getApiError, money, prettyDateTime } from '../../api.js';

const STATUS_LABEL = {
  pending: 'Naya', accepted: 'Accepted', preparing: 'Ban raha hai', ready: 'Ready',
  completed: 'Complete', rejected: 'Rejected', cancelled: 'Cancelled',
};
const NEXT = {
  pending: [
    { status: 'accepted', label: 'Accept karein', cls: 'primary', icon: Check },
    { status: 'rejected', label: 'Reject', cls: 'danger', icon: XCircle },
  ],
  accepted: [
    { status: 'preparing', label: 'Start preparing', cls: 'primary', icon: ChefHat },
    { status: 'cancelled', label: 'Cancel', cls: 'danger', icon: XCircle },
  ],
  preparing: [{ status: 'ready', label: 'Mark Ready', cls: 'ready', icon: BellRing }],
  ready: [{ status: 'completed', label: 'Complete', cls: 'primary', icon: Check }],
  completed: [], rejected: [], cancelled: [],
};
const STATUS_FILTERS = ['all', 'active', 'pending', 'accepted', 'preparing', 'ready', 'completed'];

export default function OrdersTab({ socket, showToast }) {
  const [orders, setOrders] = useState([]);
  const [today, setToday] = useState('');
  const [loading, setLoading] = useState(true);
  const [day, setDay] = useState('today');
  const [status, setStatus] = useState('all');
  const [notifying, setNotifying] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const bellRef = useRef(null);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const res = await api.get('/admin/orders');
      setOrders(res.data.orders || []);
      setToday(res.data.today || '');
    } catch (e) {
      if (!quiet) showToast(getApiError(e, 'Orders load nahi hue'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!socket) return undefined;
    let timer = null;
    const onChange = (payload) => {
      if (payload?.status === 'pending') {
        showToast(`Naya order! Token #${payload.tokenNumber} · ${payload.tableLabel}`);
      }
      clearTimeout(timer);
      timer = setTimeout(() => load(true), 120);
    };
    socket.on('new-order', onChange);
    socket.on('order-updated', onChange);
    socket.on('tables-updated', onChange);
    return () => {
      clearTimeout(timer);
      socket.off('new-order', onChange);
      socket.off('order-updated', onChange);
      socket.off('tables-updated', onChange);
    };
  }, [socket, load, showToast]);

  const updateStatus = async (order, next) => {
    setBusyId(order.id);
    try {
      await api.patch(`/admin/orders/${order.id}/status`, { status: next });
      showToast(`Token #${order.tokenNumber}: ${STATUS_LABEL[next] || next}`);
      await load(true);
    } catch (e) {
      showToast(getApiError(e, 'Status update nahi hua'), 'error');
      await load(true);
    } finally {
      setBusyId(null);
    }
  };

  const sendWhatsApp = async (order) => {
    // Open the tab now so the browser does not block it after the API call.
    const preWindow = window.open('', '_blank');
    setNotifying(order.id);
    try {
      const res = await api.post(`/admin/orders/${order.id}/notify`, { status: order.status });
      if (res.data.sent) {
        preWindow?.close();
        showToast(`WhatsApp message bhej diya gaya · Token #${order.tokenNumber}`);
      } else {
        if (preWindow) preWindow.location.href = res.data.link;
        else window.open(res.data.link, '_blank', 'noopener');
        showToast(res.data.cloudError ? 'Cloud API fail hua — WhatsApp link khul gaya' : 'WhatsApp khul gaya — message send karein', res.data.cloudError ? 'warn' : 'ok');
      }
      await load(true);
    } catch (e) {
      preWindow?.close();
      showToast(getApiError(e, 'WhatsApp message nahi bheja ja saka'), 'error');
    } finally {
      setNotifying(null);
    }
  };

  const todays = useMemo(() => orders.filter((o) => o.tokenDate === today), [orders, today]);
  const filtered = useMemo(() => {
    const base = day === 'today' ? todays : orders;
    if (status === 'all') return base;
    if (status === 'active') return base.filter((o) => ['pending', 'accepted', 'preparing', 'ready'].includes(o.status));
    return base.filter((o) => o.status === status);
  }, [orders, todays, day, status]);

  const sales = todays.filter((o) => !['rejected', 'cancelled'].includes(o.status)).reduce((s, o) => s + o.total, 0);

  return (
    <section className="tab-body">
      <div className="stats">
        <div className="stat-card"><span>Aaj ke orders</span><b>{todays.length}</b><small>Token #{todays[0]?.tokenNumber || 0} tak</small></div>
        <div className="stat-card amber"><span>Naye / Pending</span><b>{todays.filter((o) => o.status === 'pending').length}</b><small>Abhi action chahiye</small></div>
        <div className="stat-card orange"><span>Ban rahe hain</span><b>{todays.filter((o) => ['accepted', 'preparing'].includes(o.status)).length}</b><small>Kitchen mein</small></div>
        <div className="stat-card green"><span>Aaj ki sale</span><b>{money(sales)}</b><small>Ready ke baad counter par pay</small></div>
      </div>

      <div className="toolbar">
        <div className="seg">
          <button className={day === 'today' ? 'on' : ''} onClick={() => setDay('today')}>Aaj ke orders</button>
          <button className={day === 'all' ? 'on' : ''} onClick={() => setDay('all')}>Sab orders</button>
        </div>
        <select className="select" value={status} onChange={(e) => setStatus(e.target.value)}>
          {STATUS_FILTERS.map((s) => <option key={s} value={s}>{s === 'all' ? 'Sab status' : s === 'active' ? 'Active orders' : STATUS_LABEL[s]}</option>)}
        </select>
        <button className="btn secondary small" onClick={() => load()}><RefreshCw size={15} /> Refresh</button>
        <span className="muted toolbar-note">Naya order aate hi yahan apne aap dikh jata hai.</span>
      </div>

      {loading ? (
        <div className="skeleton-grid">{[1, 2, 3, 4].map((n) => <div key={n} className="skeleton-card tall" />)}</div>
      ) : filtered.length === 0 ? (
        <div className="panel center-panel">
          <div className="big-emoji">🛎️</div>
          <h3>Koi order nahi hai</h3>
          <p className="muted">Customer jab table QR scan karke order karega, order yahan turant aa jayega.</p>
        </div>
      ) : (
        <div className="order-grid">
          {filtered.map((o) => {
            const lastLog = o.whatsappLog?.[0];
            return (
              <motion.article key={o.id} layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className={`order-card st-border-${o.status}`}>
                <div className="order-top">
                  <div className="order-token"><small>TOKEN</small><b>#{o.tokenNumber}</b></div>
                  <div className="order-meta">
                    <b>{o.orderNumber}</b>
                    <small>{prettyDateTime(o.createdAt)}</small>
                  </div>
                  <span className={`status-pill st-${o.status}`}>{STATUS_LABEL[o.status] || o.status}</span>
                </div>

                <div className="order-table"><Table2 size={15} /> {o.tableLabel} <span className="dot">·</span> {o.tableCode}</div>

                <div className="customer-box">
                  <div className="cust-row"><span><User size={14} /> {o.customerName}</span>
                    <span><Phone size={14} /> <a href={`tel:${o.customerPhone}`}>{o.customerPhone}</a></span>
                  </div>
                  <span className={`wa-opt ${o.whatsappOptIn ? 'on' : ''}`}>{o.whatsappOptIn ? 'WhatsApp opt-in ✓' : 'WhatsApp opt-in nahi'}</span>
                </div>

                <div className="order-items">
                  {o.items.map((it, i) => (
                    <div className="line" key={i}><span>{it.quantity} × {it.emoji} {it.name}</span><b>{money(it.price * it.quantity)}</b></div>
                  ))}
                </div>
                {o.instructions && <p className="order-note">📝 {o.instructions}</p>}
                <div className="order-total"><span>Total</span><b>{money(o.total)}</b></div>

                <div className="order-actions">
                  {(NEXT[o.status] || []).map((a) => (
                    <button key={a.status} className={`btn ${a.cls} small`} disabled={busyId === o.id} onClick={() => updateStatus(o, a.status)}>
                      <a.icon size={15} /> {a.label}
                    </button>
                  ))}
                  <button className="btn whatsapp small" disabled={notifying === o.id} onClick={() => sendWhatsApp(o)}>
                    <MessageCircle size={15} /> {notifying === o.id ? 'Bhej rahe hain...' : `WhatsApp: ${STATUS_LABEL[o.status]}`}
                  </button>
                </div>

                {lastLog && (
                  <small className={`wa-log ${lastLog.ok ? 'ok' : 'err'}`}>
                    {lastLog.ok ? '✓' : '!'} WhatsApp {STATUS_LABEL[lastLog.status] || lastLog.status} · {lastLog.via === 'cloud' ? 'Cloud API' : 'WA link'} · {prettyDateTime(lastLog.at)}{lastLog.error ? ` · ${lastLog.error}` : ''}
                  </small>
                )}
              </motion.article>
            );
          })}
        </div>
      )}
    </section>
  );
}
