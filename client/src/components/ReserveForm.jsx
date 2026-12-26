import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CalendarClock, CheckCircle2 } from 'lucide-react';
import { api, todayKey, prettyDate, prettyTime, getApiError } from '../api.js';
import Reveal from './Reveal.jsx';

const SLOTS = ['12:00', '13:00', '14:00', '15:00', '18:00', '19:00', '20:00', '21:00', '22:00'];

export default function ReserveForm({ tables = [], defaultTableId = '' }) {
  const [form, setForm] = useState({
    name: '',
    phone: '',
    date: todayKey(),
    time: '19:00',
    guests: 2,
    tableId: defaultTableId,
    note: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.name.trim().length < 2) return setError('Please enter your name.');
    if (!form.phone.trim()) return setError('Please enter your mobile number.');
    if (form.date < todayKey()) return setError('Please choose today or a future date.');
    setBusy(true);
    try {
      const res = await api.post('/public/reservations', {
        ...form,
        guests: Number(form.guests),
        tableId: form.tableId || null,
      });
      setDone(res.data);
      setForm((f) => ({ ...f, note: '' }));
    } catch (err) {
      setError(getApiError(err, 'Could not send the reservation. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="reserve-section" id="reserve">
      <Reveal>
        <div className="section-head">
          <div>
            <span className="eyebrow">BOOK A TABLE</span>
            <h2>Table reserve karein</h2>
          </div>
          <span className="muted">Cafe staff aapki booking confirm karega</span>
        </div>
      </Reveal>
      <Reveal delay={0.08}>
        <div className="reserve-card">
          <AnimatePresence mode="wait">
            {done ? (
              <motion.div key="done" className="reserve-done" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
                <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}>
                  <CheckCircle2 size={54} color="#25d366" />
                </motion.div>
                <h3>Reservation request mil gayi!</h3>
                <p>
                  Booking code <b className="gold">#{done.code}</b> · {prettyDate(done.date)} · {prettyTime(done.time)} · {done.guests} guests
                </p>
                <p className="muted">Status: staff confirmation ka intezaar. Cafe aapko {done.phone} par call karega.</p>
                <button className="btn secondary" onClick={() => setDone(null)}>Ek aur table book karein</button>
              </motion.div>
            ) : (
              <motion.form key="form" onSubmit={submit} className="reserve-form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <div className="field">
                  <label>Your name</label>
                  <input value={form.name} onChange={set('name')} placeholder="e.g. Aman Sharma" maxLength={60} />
                </div>
                <div className="field">
                  <label>Mobile number</label>
                  <input value={form.phone} onChange={set('phone')} placeholder="98765 43210" inputMode="tel" maxLength={18} />
                </div>
                <div className="field">
                  <label>Date</label>
                  <input type="date" value={form.date} min={todayKey()} onChange={set('date')} />
                </div>
                <div className="field">
                  <label>Time</label>
                  <select value={form.time} onChange={set('time')}>
                    {SLOTS.map((s) => <option key={s} value={s}>{prettyTime(s)}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>Guests</label>
                  <select value={form.guests} onChange={set('guests')}>
                    {[1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20].map((n) => <option key={n} value={n}>{n} {n === 1 ? 'guest' : 'guests'}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>Table preference</label>
                  <select value={form.tableId} onChange={set('tableId')}>
                    <option value="">Any table</option>
                    {tables.map((t) => <option key={t.id} value={t.id}>{t.label} ({t.seats} seats)</option>)}
                  </select>
                </div>
                <div className="field full">
                  <label>Note (optional)</label>
                  <input value={form.note} onChange={set('note')} placeholder="Birthday, cake, window seat..." maxLength={200} />
                </div>
                {error && <div className="form-error full">{error}</div>}
                <button className="btn reserve-btn full" disabled={busy}>
                  <CalendarClock size={17} /> {busy ? 'Request bheji ja rahi hai...' : 'Reserve my table'}
                </button>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </Reveal>
    </section>
  );
}
