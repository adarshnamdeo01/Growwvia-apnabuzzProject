import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Pencil, Plus, RefreshCw, Save, Trash2, X } from 'lucide-react';
import { api, getApiError } from '../../api.js';

const emptyItem = (categoryId = '') => ({
  name: '', categoryId, price: '', emoji: '🍽️', description: '', veg: true, available: true, featured: false,
});

export default function MenuTab({ showToast }) {
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [catName, setCatName] = useState('');
  const [filterCat, setFilterCat] = useState('all');
  const [modal, setModal] = useState(null); // { mode: 'add' | 'edit', item }
  const [saving, setSaving] = useState(false);
  const [priceDraft, setPriceDraft] = useState({});

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const res = await api.get('/admin/menu');
      setCategories(res.data.categories || []);
      setItems(res.data.items || []);
    } catch (e) {
      if (!quiet) showToast(getApiError(e, 'Menu load nahi hua'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { load(); }, [load]);

  const catNameOf = (id) => categories.find((c) => c.id === id)?.name || '—';

  const visibleItems = useMemo(
    () => (filterCat === 'all' ? items : items.filter((i) => i.categoryId === filterCat)),
    [items, filterCat],
  );

  // ----- categories -----
  const addCategory = async (e) => {
    e.preventDefault();
    if (catName.trim().length < 2) return showToast('Category ka naam likhein', 'warn');
    try {
      const res = await api.post('/admin/categories', { name: catName.trim() });
      setCatName('');
      showToast(`Category "${res.data.name}" add ho gayi`);
      await load(true);
    } catch (err) { showToast(getApiError(err, 'Category add nahi hui'), 'error'); }
  };

  const renameCategory = async (cat) => {
    const name = window.prompt('Category ka naya naam:', cat.name);
    if (!name || name.trim().length < 2) return;
    try {
      await api.patch(`/admin/categories/${cat.id}`, { name: name.trim() });
      showToast('Category update ho gayi');
      await load(true);
    } catch (e) { showToast(getApiError(e, 'Update nahi hua'), 'error'); }
  };

  const toggleCategory = async (cat) => {
    try {
      await api.patch(`/admin/categories/${cat.id}`, { active: !cat.active });
      await load(true);
    } catch (e) { showToast(getApiError(e, 'Update nahi hua'), 'error'); }
  };

  const deleteCategory = async (cat) => {
    if (!window.confirm(`Category "${cat.name}" delete karein?`)) return;
    try {
      await api.delete(`/admin/categories/${cat.id}`);
      showToast('Category delete ho gayi');
      if (filterCat === cat.id) setFilterCat('all');
      await load(true);
    } catch (e) { showToast(getApiError(e, 'Category delete nahi hui'), 'error'); }
  };

  // ----- items -----
  const patchItem = async (item, patch, successMsg) => {
    try {
      await api.patch(`/admin/items/${item.id}`, patch);
      showToast(successMsg || 'Item update ho gaya');
      await load(true);
    } catch (e) { showToast(getApiError(e, 'Item update nahi hua'), 'error'); }
  };

  const savePrice = async (item) => {
    const raw = priceDraft[item.id];
    const price = Number(raw);
    if (raw === '' || !Number.isFinite(price) || price < 0) return showToast('Sahi price likhein', 'warn');
    try {
      await api.patch(`/admin/items/${item.id}`, { price });
      setPriceDraft((d) => { const next = { ...d }; delete next[item.id]; return next; });
      showToast(`${item.name} ka price ₹${Math.round(price)} ho gaya — customer menu par live`);
      await load(true);
    } catch (e) { showToast(getApiError(e, 'Price update nahi hua'), 'error'); }
  };

  const openAdd = () => {
    if (!categories.length) return showToast('Pehle ek category add karein', 'warn');
    setModal({ mode: 'add', item: emptyItem(filterCat !== 'all' ? filterCat : categories[0].id) });
  };

  const openEdit = (item) => setModal({ mode: 'edit', item: { ...item } });

  const saveItem = async (e) => {
    e.preventDefault();
    const it = modal.item;
    if (it.name.trim().length < 2) return showToast('Dish ka naam likhein', 'warn');
    if (it.price === '' || !Number.isFinite(Number(it.price)) || Number(it.price) < 0) return showToast('Sahi price likhein', 'warn');
    setSaving(true);
    const payload = {
      name: it.name.trim(), categoryId: it.categoryId, price: Number(it.price), emoji: it.emoji || '🍽️',
      description: it.description, veg: it.veg, available: it.available, featured: it.featured,
    };
    try {
      if (modal.mode === 'add') await api.post('/admin/items', payload);
      else await api.patch(`/admin/items/${it.id}`, payload);
      showToast(modal.mode === 'add' ? 'Nayi dish menu par add ho gayi' : 'Dish update ho gayi');
      setModal(null);
      await load(true);
    } catch (err) { showToast(getApiError(err, 'Dish save nahi hui'), 'error'); }
    finally { setSaving(false); }
  };

  const deleteItem = async (item) => {
    if (!window.confirm(`"${item.name}" menu se delete karein?`)) return;
    try {
      await api.delete(`/admin/items/${item.id}`);
      showToast('Dish delete ho gayi');
      await load(true);
    } catch (e) { showToast(getApiError(e, 'Dish delete nahi hui'), 'error'); }
  };

  const setField = (key, value) => setModal((m) => ({ ...m, item: { ...m.item, [key]: value } }));

  return (
    <section className="tab-body">
      <div className="note-card">
        <UtensilsIcon />
        <div>
          <b>Menu card editor:</b> price, dish name, description, stock aur Bestseller badge yahan se change karein.
          Save karte hi customer ke menu par turant live ho jata hai.
        </div>
      </div>

      <div className="panel cat-panel">
        <h3>Categories</h3>
        <div className="cat-list">
          {categories.map((c) => (
            <div key={c.id} className={`cat-item ${c.active ? '' : 'off'}`}>
              <button className="cat-filter" onClick={() => setFilterCat(filterCat === c.id ? 'all' : c.id)}>{c.name}</button>
              <button className={`toggle ${c.active ? 'on' : ''}`} onClick={() => toggleCategory(c)}>{c.active ? 'Visible' : 'Hidden'}</button>
              <button className="icon-btn" onClick={() => renameCategory(c)} title="Rename"><Pencil size={14} /></button>
              <button className="icon-btn danger" onClick={() => deleteCategory(c)} title="Delete"><Trash2 size={14} /></button>
            </div>
          ))}
        </div>
        <form className="cat-add" onSubmit={addCategory}>
          <input value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="New category, e.g. Pizza" maxLength={40} />
          <button className="btn primary small"><Plus size={15} /> Add category</button>
        </form>
      </div>

      <div className="toolbar">
        <b className="toolbar-title">{visibleItems.length} dishes {filterCat !== 'all' && <span className="muted">· {catNameOf(filterCat)}</span>}</b>
        {filterCat !== 'all' && <button className="btn secondary small" onClick={() => setFilterCat('all')}>Show all categories</button>}
        <span className="spacer" />
        <button className="btn secondary small" onClick={() => load()}><RefreshCw size={15} /> Refresh</button>
        <button className="btn primary small" onClick={openAdd}><Plus size={16} /> Add dish</button>
      </div>

      {loading ? (
        <div className="skeleton-grid">{[1, 2, 3, 4, 5, 6].map((n) => <div key={n} className="skeleton-card" />)}</div>
      ) : visibleItems.length === 0 ? (
        <div className="panel center-panel"><div className="big-emoji">🍽️</div><h3>Koi dish nahi hai</h3><p className="muted">"Add dish" se nayi dish add karein.</p></div>
      ) : (
        <div className="menu-rows">
          {visibleItems.map((item) => (
            <div className="menu-row" key={item.id}>
              <span className="row-emoji" aria-hidden="true">{item.emoji}</span>
              <div className="row-main">
                <div className="row-title">
                  <b>{item.name}</b>
                  <span className={`veg-mark ${item.veg ? 'veg' : 'nonveg'}`} />
                </div>
                <small>{item.description}</small>
                <div className="row-tags">
                  <span className="tag-chip">{catNameOf(item.categoryId)}</span>
                  {item.featured && <span className="tag-chip gold">★ Bestseller</span>}
                  {!item.available && <span className="tag-chip red">Out of stock</span>}
                </div>
              </div>
              <div className="row-price">
                <span>₹</span>
                <input
                  value={priceDraft[item.id] ?? String(item.price)}
                  onChange={(e) => setPriceDraft((d) => ({ ...d, [item.id]: e.target.value }))}
                  onKeyDown={(e) => { if (e.key === 'Enter') savePrice(item); }}
                  inputMode="numeric"
                  aria-label={`${item.name} price`}
                />
                {priceDraft[item.id] !== undefined && priceDraft[item.id] !== String(item.price) && (
                  <button className="btn primary small" onClick={() => savePrice(item)}><Save size={14} /> Save</button>
                )}
              </div>
              <div className="row-actions">
                <button className={`toggle ${item.available ? 'on' : ''}`} onClick={() => patchItem(item, { available: !item.available }, item.available ? `${item.name} out of stock` : `${item.name} in stock`)}>
                  {item.available ? 'In stock' : 'Out'}
                </button>
                <button className={`toggle ${item.featured ? 'on' : ''}`} onClick={() => patchItem(item, { featured: !item.featured }, item.featured ? 'Bestseller badge hata diya' : 'Bestseller badge lag gaya')}>
                  ★
                </button>
                <button className="icon-btn" onClick={() => openEdit(item)} title="Edit dish"><Pencil size={15} /></button>
                <button className="icon-btn danger" onClick={() => deleteItem(item)} title="Delete dish"><Trash2 size={15} /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      <AnimatePresence>
        {modal && (
          <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setModal(null)}>
            <motion.form className="modal-card wide" onSubmit={saveItem} onClick={(e) => e.stopPropagation()} initial={{ scale: 0.92, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0 }}>
              <div className="modal-head">
                <h2>{modal.mode === 'add' ? 'Nayi dish add karein' : 'Dish edit karein'}</h2>
                <button type="button" className="icon-btn" onClick={() => setModal(null)}><X size={18} /></button>
              </div>
              <div className="field-row">
                <div className="field grow"><label>Dish name</label><input value={modal.item.name} onChange={(e) => setField('name', e.target.value)} placeholder="e.g. Paneer Tikka Pizza" maxLength={80} /></div>
                <div className="field emoji-field"><label>Emoji</label><input value={modal.item.emoji} onChange={(e) => setField('emoji', e.target.value)} maxLength={8} /></div>
              </div>
              <div className="field-row">
                <div className="field"><label>Category</label>
                  <select value={modal.item.categoryId} onChange={(e) => setField('categoryId', e.target.value)}>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="field"><label>Price (₹)</label><input value={modal.item.price} onChange={(e) => setField('price', e.target.value)} inputMode="numeric" placeholder="e.g. 149" /></div>
              </div>
              <div className="field"><label>Description</label><input value={modal.item.description} onChange={(e) => setField('description', e.target.value)} placeholder="Short tasty description" maxLength={200} /></div>
              <div className="check-row">
                <label className="check"><input type="checkbox" checked={modal.item.veg} onChange={(e) => setField('veg', e.target.checked)} /> Veg</label>
                <label className="check"><input type="checkbox" checked={modal.item.available} onChange={(e) => setField('available', e.target.checked)} /> In stock</label>
                <label className="check"><input type="checkbox" checked={modal.item.featured} onChange={(e) => setField('featured', e.target.checked)} /> Bestseller badge</label>
              </div>
              <button className="btn primary full" disabled={saving}>{saving ? 'Save ho raha hai...' : modal.mode === 'add' ? 'Add dish to menu' : 'Save changes'}</button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function UtensilsIcon() {
  return <span className="note-emoji">🍽️</span>;
}
