import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BadgePercent, Pencil, Plus, Trash2, X } from 'lucide-react';
import { api, getApiError } from '../../api.js';

const emptyOffer = { title: '', badge: '', description: '', code: '', active: true };

export default function OffersTab({ showToast }) {
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null); // { mode, offer }
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const res = await api.get('/admin/offers');
      setOffers(res.data || []);
    } catch (e) {
      if (!quiet) showToast(getApiError(e, 'Offers load nahi hue'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { load(); }, [load]);

  const save = async (e) => {
    e.preventDefault();
    const o = modal.offer;
    if (o.title.trim().length < 2) return showToast('Offer ka title likhein', 'warn');
    setSaving(true);
    try {
      const payload = { title: o.title, badge: o.badge, description: o.description, code: o.code, active: o.active };
      if (modal.mode === 'add') await api.post('/admin/offers', payload);
      else await api.patch(`/admin/offers/${o.id}`, payload);
      showToast(modal.mode === 'add' ? 'Offer add ho gaya — customer page par live' : 'Offer update ho gaya');
      setModal(null);
      await load(true);
    } catch (err) { showToast(getApiError(err, 'Offer save nahi hua'), 'error'); }
    finally { setSaving(false); }
  };

  const toggle = async (offer) => {
    try {
      await api.patch(`/admin/offers/${offer.id}`, { active: !offer.active });
      showToast(offer.active ? 'Offer hide ho gaya' : 'Offer customer page par live');
      await load(true);
    } catch (e) { showToast(getApiError(e, 'Update nahi hua'), 'error'); }
  };

  const remove = async (offer) => {
    if (!window.confirm(`Offer "${offer.title}" delete karein?`)) return;
    try {
      await api.delete(`/admin/offers/${offer.id}`);
      showToast('Offer delete ho gaya');
      await load(true);
    } catch (e) { showToast(getApiError(e, 'Offer delete nahi hua'), 'error'); }
  };

  const setField = (key, value) => setModal((m) => ({ ...m, offer: { ...m.offer, [key]: value } }));

  return (
    <section className="tab-body">
      <div className="note-card">
        <BadgePercent size={20} />
        <div>
          <b>Offers customer page par sabse upar dikhte hain.</b> Badge (jaise "20% OFF"), title, description aur code likhein.
          Offer active karte hi customer ke menu par turant dikhne lagta hai.
        </div>
      </div>

      <div className="toolbar">
        <b className="toolbar-title">{offers.length} offers</b>
        <span className="spacer" />
        <button className="btn primary small" onClick={() => setModal({ mode: 'add', offer: { ...emptyOffer } })}><Plus size={16} /> Add offer</button>
      </div>

      {loading ? (
        <div className="skeleton-grid">{[1, 2, 3].map((n) => <div key={n} className="skeleton-card" />)}</div>
      ) : offers.length === 0 ? (
        <div className="panel center-panel"><div className="big-emoji">🏷️</div><h3>Koi offer nahi hai</h3><p className="muted">"Add offer" se pehla offer banayein.</p></div>
      ) : (
        <div className="offer-admin-grid">
          {offers.map((o) => (
            <article key={o.id} className={`offer-admin ${o.active ? '' : 'off'}`}>
              <div className="offer-admin-top">
                <span className="offer-admin-badge">{o.badge || 'OFFER'}</span>
                <span className={`status-pill ${o.active ? 'st-ready' : 'st-cancelled'}`}>{o.active ? 'Live' : 'Hidden'}</span>
              </div>
              <h3>{o.title}</h3>
              <p>{o.description}</p>
              {o.code && <code className="offer-admin-code">CODE: {o.code}</code>}
              <div className="offer-admin-actions">
                <button className={`toggle ${o.active ? 'on' : ''}`} onClick={() => toggle(o)}>{o.active ? 'Live' : 'Hidden'}</button>
                <button className="icon-btn" onClick={() => setModal({ mode: 'edit', offer: { ...o } })} title="Edit"><Pencil size={15} /></button>
                <button className="icon-btn danger" onClick={() => remove(o)} title="Delete"><Trash2 size={15} /></button>
              </div>
            </article>
          ))}
        </div>
      )}

      <AnimatePresence>
        {modal && (
          <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setModal(null)}>
            <motion.form className="modal-card" onSubmit={save} onClick={(e) => e.stopPropagation()} initial={{ scale: 0.92, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0 }}>
              <div className="modal-head">
                <h2>{modal.mode === 'add' ? 'Naya offer' : 'Offer edit karein'}</h2>
                <button type="button" className="icon-btn" onClick={() => setModal(null)}><X size={18} /></button>
              </div>
              <div className="field"><label>Title</label><input value={modal.offer.title} onChange={(e) => setField('title', e.target.value)} placeholder="e.g. Weekend Thali Offer" maxLength={60} /></div>
              <div className="field-row">
                <div className="field"><label>Badge</label><input value={modal.offer.badge} onChange={(e) => setField('badge', e.target.value)} placeholder="e.g. 20% OFF" maxLength={20} /></div>
                <div className="field"><label>Coupon code (optional)</label><input value={modal.offer.code} onChange={(e) => setField('code', e.target.value.toUpperCase())} placeholder="e.g. BUZZ20" maxLength={20} /></div>
              </div>
              <div className="field"><label>Description</label><textarea rows={3} value={modal.offer.description} onChange={(e) => setField('description', e.target.value)} placeholder="Offer ki detail likhein" maxLength={140} /></div>
              <div className="check-row">
                <label className="check"><input type="checkbox" checked={modal.offer.active} onChange={(e) => setField('active', e.target.checked)} /> Customer page par live dikhayein</label>
              </div>
              <button className="btn primary full" disabled={saving}>{saving ? 'Save ho raha hai...' : modal.mode === 'add' ? 'Add offer' : 'Save changes'}</button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
