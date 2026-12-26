import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { CalendarClock, MessageCircle, Phone, RefreshCw, Trash2, Users } from 'lucide-react';
import { api, getApiError, prettyDate, prettyTime, prettyDateTime } from '../../api.js';

const STATUS_LABEL = { pending: 'Pending', confirmed: 'Confirmed', seated: 'Seated', cancelled: 'Cancelled' };

export default function ReservationsTab({ socket, showToast }) {
  const [rows, setRows] = useState([]);
  const [tables, setTables] = useState([]);
  const [today, setToday] = useState('');
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('upcoming');
  const [assign, setAssign] = useState({});
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const [r, t] = await Promise.all([api.get('/admin/reservations'), api.get('/admin/tables')]);
      setRows(r.data.reservations || []);
      setToday(r.data.today || '');
      setTables(t.data || []);
    } catch (e) {
      if (!quiet) showToast(getApiError(e, 'Reservations load nahi hui'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!socket) return undefined;
    const refresh = () => load(true);
    socket.on('reservation-new', refresh);
    socket.on('reservation-updated', refresh);
    return () => {
      socket.off('reservation-new', refresh);
      socket.off('reservation-updated', refresh);
    };
  }, [socket, load]);

  const tableLabel = (id) => tables.find((t) => t.id === id)?.label || 'Any table';

  const filtered = useMemo(() => {
    if (filter === 'all') return rows;
    if (filter === 'today') return rows.filter((r) => r.date === today);
    return rows.filter((r) => r.date >= today && r.status !== 'cancelled');
  }, [rows, filter, today]);

  const act = async (r, patch, message) => {
    setBusyId(r.id);
    try {
      await api.patch(`/admin/reservations/${r.id}`, patch);
      showToast(message);
      await load(true);
    } catch (e) {
      showToast(getApiError(e, 'Reservation update nahi hui'), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const confirm = (r) => {
    const tableId = assign[r.id] ?? r.tableId ?? '';
    if (!tableId) return showToast('Pehle table choose karein, phir confirm karein', 'warn');
    return act(r, { status: 'confirmed', tableId }, `${r.name} ki booking confirm ho gayi`);
  };

  const remove = async (r) => {
    if (!window.confirm(`${r.name} ki reservation delete karein?`)) return;
    try {
      await api.delete(`/admin/reservations/${r.id}`);
      showToast('Reservation delete ho gayi');
      await load(true);
    } catch (e) { showToast(getApiError(e, 'Reservation delete nahi hui'), 'error'); }
  };

  return (
    <section className="tab-body">
      <div className="note-card">
        <CalendarClock size={20} />
        <div>
          <b>Table reservations:</b> customer app se booking request bhejta hai. Yahan table assign karke confirm karein.
          Ek hi table, date aur time par do bookings confirm nahi ho sakti.
        </div>
      </div>

      <div className="toolbar">
        <div className="seg">
          <button className={filter === 'upcoming' ? 'on' : ''} onClick={() => setFilter('upcoming')}>Upcoming</button>
          <button className={filter === 'today' ? 'on' : ''} onClick={() => setFilter('today')}>Aaj</button>
          <button className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>Sab</button>
        </div>
        <span className="spacer" />
        <button className="btn secondary small" onClick={() => load()}><RefreshCw size={15} /> Refresh</button>
      </div>

      {loading ? (
        <div className="skeleton-grid">{[1, 2, 3].map((n) => <div key={n} className="skeleton-card tall" />)}</div>
      ) : filtered.length === 0 ? (
        <div className="panel center-panel"><div className="big-emoji">📅</div><h3>Koi reservation nahi hai</h3><p className="muted">Customer table page par "Table reserve karein" form bhar sakta hai.</p></div>
      ) : (
        <div className="res-grid">
          {filtered.map((r) => {
            const chosen = assign[r.id] ?? r.tableId ?? '';
            return (
              <motion.article key={r.id} layout initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className={`res-card st-border-${r.status}`}>
                <div className="res-top">
                  <div>
                    <span className="res-code">#{r.code}</span>
                    <h3>{r.name}</h3>
                  </div>
                  <span className={`status-pill st-${r.status === 'pending' ? 'pending' : r.status === 'cancelled' ? 'cancelled' : r.status === 'seated' ? 'completed' : 'accepted'}`}>{STATUS_LABEL[r.status]}</span>
                </div>
                <div className="res-facts">
                  <span><CalendarClock size={15} /> {prettyDate(r.date)}{r.date === today ? ' (Aaj)' : ''} · {prettyTime(r.time)}</span>
                  <span><Users size={15} /> {r.guests} guests</span>
                  <span><Phone size={14} /> <a href={`tel:${r.phone}`}>{r.phone}</a></span>
                  <span>Table: <b>{tableLabel(r.tableId)}</b></span>
                </div>
                {r.note && <p className="order-note">📝 {r.note}</p>}
                <small className="muted">Request aayi: {prettyDateTime(r.createdAt)}</small>

                {['pending', 'confirmed'].includes(r.status) && (
                  <div className="res-assign">
                    <label>Assign table</label>
                    <select value={chosen} onChange={(e) => setAssign((a) => ({ ...a, [r.id]: e.target.value }))}>
                      <option value="">— Choose table —</option>
                      {tables.filter((t) => t.active).map((t) => <option key={t.id} value={t.id}>{t.label} ({t.seats} seats)</option>)}
                    </select>
                  </div>
                )}

                <div className="order-actions">
                  {r.status === 'pending' && (
                    <button className="btn primary small" disabled={busyId === r.id} onClick={() => confirm(r)}>Confirm booking</button>
                  )}
                  {r.status === 'confirmed' && (
                    <button className="btn ready small" disabled={busyId === r.id} onClick={() => act(r, { status: 'seated' }, `${r.name} table par baithe`)}>Mark seated</button>
                  )}
                  {['pending', 'confirmed'].includes(r.status) && (
                    <button className="btn danger small" disabled={busyId === r.id} onClick={() => act(r, { status: 'cancelled' }, 'Reservation cancel ho gayi')}>Cancel</button>
                  )}
                  <a className="btn whatsapp small" href={`https://wa.me/${r.phone.replace(/\D/g, '')}?text=${encodeURIComponent(`Hi ${r.name}, your ApnaBuzz table booking #${r.code} for ${prettyDate(r.date)} at ${prettyTime(r.time)} (${r.guests} guests) is confirmed. See you soon!`)}`} target="_blank" rel="noreferrer">
                    <MessageCircle size={15} /> WhatsApp
                  </a>
                  <button className="icon-btn danger" onClick={() => remove(r)} title="Delete"><Trash2 size={15} /></button>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </section>
  );
}
