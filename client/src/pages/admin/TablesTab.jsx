import { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Copy, Download, ExternalLink, Pencil, Plus, QrCode, RefreshCw, Table2, Trash2, X } from 'lucide-react';
import { api, getApiError } from '../../api.js';

export default function TablesTab({ socket, showToast }) {
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ label: '', seats: 4, code: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null);
  const [editing, setEditing] = useState(null);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const res = await api.get('/admin/tables');
      setTables(res.data || []);
    } catch (e) {
      if (!quiet) showToast(getApiError(e, 'Tables load nahi hue'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!socket) return undefined;
    let timer = null;
    const refresh = () => { clearTimeout(timer); timer = setTimeout(() => load(true), 150); };
    socket.on('tables-updated', refresh);
    socket.on('new-order', refresh);
    socket.on('order-updated', refresh);
    return () => {
      clearTimeout(timer);
      socket.off('tables-updated', refresh);
      socket.off('new-order', refresh);
      socket.off('order-updated', refresh);
    };
  }, [socket, load]);

  const copyUrl = async (url, label) => {
    try { await navigator.clipboard.writeText(url); showToast(`${label} ka URL copy ho gaya`); }
    catch { showToast('Copy nahi hua — URL manually copy karein', 'warn'); }
  };

  const downloadQr = (dataUrl, code) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `apnabuzz-table-${code}-qr.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const addTable = async (e) => {
    e.preventDefault();
    setError('');
    if (form.label.trim().length < 2) return setError('Table ka naam likhein, e.g. "Table 11".');
    setBusy(true);
    try {
      const res = await api.post('/admin/tables', { label: form.label.trim(), seats: Number(form.seats), code: form.code.trim() });
      setCreated(res.data);
      setForm({ label: '', seats: 4, code: '' });
      showToast(`${res.data.table.label} add ho gaya — QR aur URL taiyaar hai`);
      await load(true);
    } catch (err) {
      setError(getApiError(err, 'Table add nahi hua'));
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (t) => {
    try {
      await api.patch(`/admin/tables/${t.id}`, { active: !t.active });
      showToast(`${t.label} ${!t.active ? 'active' : 'inactive'} ho gaya`);
      await load(true);
    } catch (e) { showToast(getApiError(e, 'Update nahi hua'), 'error'); }
  };

  const removeTable = async (t) => {
    if (!window.confirm(`${t.label} delete karein? Iska QR bhi band ho jayega.`)) return;
    try {
      await api.delete(`/admin/tables/${t.id}`);
      showToast(`${t.label} delete ho gaya`);
      await load(true);
    } catch (e) { showToast(getApiError(e, 'Table delete nahi hua'), 'error'); }
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/admin/tables/${editing.id}`, { label: editing.label, seats: Number(editing.seats) });
      showToast('Table update ho gaya');
      setEditing(null);
      await load(true);
    } catch (err) { showToast(getApiError(err, 'Update nahi hua'), 'error'); }
  };

  return (
    <section className="tab-body">
      <div className="note-card">
        <QrCode size={20} />
        <div>
          <b>Ek hi URL pattern, sabhi tables ke liye:</b> <code>{'{your-domain}'}/t/TABLE-CODE</code> (e.g. <code>/t/T05</code>).
          Har naya table add karte hi uska URL aur QR yahan mil jata hai. Wahi URL NFC card/tag par likhein — QR scan aur NFC tap dono ek hi page kholte hain.
        </div>
      </div>

      <AnimatePresence>
        {created && (
          <motion.div className="created-card" initial={{ opacity: 0, y: -16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10 }}>
            <button className="icon-btn created-close" onClick={() => setCreated(null)} aria-label="Close"><X size={18} /></button>
            <div className="created-qr"><img src={created.qr} alt={`${created.table.label} QR`} /></div>
            <div className="created-info">
              <span className="eyebrow">NEW TABLE READY</span>
              <h2>{created.table.label} <small>· {created.table.code}</small></h2>
              <p className="muted">Customer is QR ko scan karega ya NFC tap karega, to table number auto-select ho jayega.</p>
              <div className="url-box"><code>{created.url}</code></div>
              <div className="created-actions">
                <button className="btn primary small" onClick={() => copyUrl(created.url, created.table.label)}><Copy size={15} /> Copy URL</button>
                <button className="btn secondary small" onClick={() => downloadQr(created.qr, created.table.code)}><Download size={15} /> Download QR</button>
                <a className="btn secondary small" href={created.url} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Test open</a>
              </div>
              <small className="muted">Tip: yahi URL NFC card par write karein. Har table ka URL same format mein hota hai.</small>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <form className="add-table-form" onSubmit={addTable}>
        <div className="field">
          <label>Table name</label>
          <input value={form.label} onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))} placeholder="e.g. Table 11 / Terrace 2" maxLength={40} />
        </div>
        <div className="field">
          <label>Seats</label>
          <select value={form.seats} onChange={(e) => setForm((f) => ({ ...f, seats: e.target.value }))}>
            {[2, 3, 4, 5, 6, 8, 10, 12].map((n) => <option key={n} value={n}>{n} seats</option>)}
          </select>
        </div>
        <div className="field">
          <label>Table code (optional)</label>
          <input value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))} placeholder="Auto: T11" maxLength={10} />
        </div>
        <button className="btn primary" disabled={busy}><Plus size={17} /> {busy ? 'Add ho raha hai...' : 'Add table & get QR'}</button>
      </form>
      {error && <div className="form-error">{error}</div>}

      <div className="toolbar">
        <b className="toolbar-title"><Table2 size={17} /> {tables.length} tables</b>
        <button className="btn secondary small" onClick={() => load()}><RefreshCw size={15} /> Refresh</button>
      </div>

      {loading ? (
        <div className="skeleton-grid">{[1, 2, 3, 4].map((n) => <div key={n} className="skeleton-card tall" />)}</div>
      ) : (
        <div className="table-grid">
          {tables.map((t) => (
            <article key={t.id} className={`table-card-admin ${t.active ? '' : 'inactive'}`}>
              <div className="table-qr"><img src={t.qr} alt={`${t.label} QR`} /></div>
              <div className="table-info">
                <div className="table-head">
                  <h3>{t.label}</h3>
                  <span className={`code-chip`}>{t.code}</span>
                </div>
                <div className="table-meta">
                  <span>{t.seats} seats</span>
                  <span className={t.openOrders ? 'live' : ''}>{t.openOrders} active orders</span>
                  <span>{t.ordersToday} aaj</span>
                </div>
                <div className="url-box small"><code>{t.url}</code></div>
                <div className="table-actions">
                  <button className="btn secondary small" onClick={() => copyUrl(t.url, t.label)}><Copy size={14} /> Copy URL</button>
                  <button className="btn secondary small" onClick={() => downloadQr(t.qr, t.code)}><Download size={14} /> QR</button>
                  <a className="btn secondary small" href={t.url} target="_blank" rel="noreferrer" title="Open table page"><ExternalLink size={14} /></a>
                  <button className="icon-btn" onClick={() => setEditing({ ...t })} title="Edit table"><Pencil size={15} /></button>
                  <button className="icon-btn" onClick={() => toggleActive(t)} title={t.active ? 'Disable table' : 'Enable table'}>{t.active ? '⏸' : '▶'}</button>
                  <button className="icon-btn danger" onClick={() => removeTable(t)} title="Delete table"><Trash2 size={15} /></button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <AnimatePresence>
        {editing && (
          <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setEditing(null)}>
            <motion.form className="modal-card" onSubmit={saveEdit} onClick={(e) => e.stopPropagation()} initial={{ scale: 0.92, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0 }}>
              <div className="modal-head"><h2>Edit table</h2><button type="button" className="icon-btn" onClick={() => setEditing(null)}><X size={18} /></button></div>
              <div className="field"><label>Table name</label><input value={editing.label} onChange={(e) => setEditing((t) => ({ ...t, label: e.target.value }))} maxLength={40} /></div>
              <div className="field"><label>Seats</label><input type="number" min={1} max={30} value={editing.seats} onChange={(e) => setEditing((t) => ({ ...t, seats: e.target.value }))} /></div>
              <p className="muted">Code <b>{editing.code}</b> change nahi hota, kyunki QR usi par bana hai.</p>
              <button className="btn primary full">Save changes</button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
