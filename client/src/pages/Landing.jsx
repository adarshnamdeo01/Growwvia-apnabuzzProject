import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, BellRing, Clock, MapPin, MessageCircle, Phone, QrCode, UtensilsCrossed } from 'lucide-react';
import { api } from '../api.js';
import Logo from '../components/Logo.jsx';
import Reveal from '../components/Reveal.jsx';
import OffersStrip from '../components/OffersStrip.jsx';
import ReserveForm from '../components/ReserveForm.jsx';
import { HERO_FOOD_ITEMS } from '../foodImages.js';

const STEPS = [
  { icon: QrCode, title: 'Scan ya NFC tap', text: 'Table par rakha QR scan karein ya NFC card tap karein. Table number auto detect ho jata hai.' },
  { icon: UtensilsCrossed, title: 'Menu se order', text: 'Dishes chunein, cart mein add karein, apna naam aur mobile number daalein.' },
  { icon: BellRing, title: 'Token aur WhatsApp', text: 'Order confirm hote hi token number milta hai. Food ready hone par WhatsApp par update.' },
];

export default function Landing() {
  const [info, setInfo] = useState(null);
  const [note, setNote] = useState('');
  const cafe = info?.cafe;

  useEffect(() => {
    api.get('/public/info').then((r) => setInfo(r.data)).catch(() => {});
  }, []);

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setNote(`Code ${text} copy ho gaya`);
      setTimeout(() => setNote(''), 1800);
    } catch { /* clipboard not available */ }
  };

  return (
    <div className="page">
      <header className="topbar">
        <Link to="/" className="brand"><Logo size="sm" /></Link>
        <nav className="top-nav">
          <a href="#offers" className="nav-link">Offers</a>
          <a href="#how" className="nav-link">How it works</a>
          <a href="#visit" className="nav-link">Visit</a>
          <Link to="/login" className="chip gold">Admin</Link>
        </nav>
      </header>

      <main className="wrap">
        <section className="hero">
          <div className="hero-glow g1" />
          <div className="hero-glow g2" />
          <div className="hero-floor" />
          <div className="hero-grid">
            <div className="hero-copy">
              <motion.div initial={{ opacity: 0, scale: 0.88 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>
                <Logo size="xl" />
              </motion.div>
              <motion.h1 initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.6 }}>
                Har Thali Mein <span className="buzz">Buzz</span>
              </motion.h1>
              <motion.p initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.28, duration: 0.6 }}>
                ApnaBuzz, Napier Town. Table par QR scan karein ya NFC card tap karein, phone se order karein,
                counter par pay karein aur food ready hone par WhatsApp par update paayein.
              </motion.p>
              <motion.div className="hero-cta" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4, duration: 0.6 }}>
                <Link to="/t/T01" className="btn primary big">Menu dekhein <ArrowRight size={18} /></Link>
                <a href="#reserve" className="btn secondary big">Table reserve karein</a>
              </motion.div>
              <motion.div className="hero-chips" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.55 }}>
                <span className="chip"><Clock size={14} /> {cafe?.hours || '11:00 AM – 11:00 PM'}</span>
                <span className="chip"><MapPin size={14} /> Napier Town, Jabalpur</span>
              </motion.div>
            </div>
            <div className="hero-deck" aria-hidden="true">
              <div className="deck-ring" />
              {HERO_FOOD_ITEMS.map((item, i) => (
                <motion.div
                  key={i}
                  className={`float-tile t${i + 1}`}
                  animate={{ y: [0, -16, 0], rotate: [0, i % 2 ? 5 : -5, 0] }}
                  transition={{ repeat: Infinity, duration: 3.6 + i * 0.45, delay: i * 0.22, ease: 'easeInOut' }}
                >
                  <img src={item.image} alt="" loading="eager" />
                  <span>{item.name}</span>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        <OffersStrip offers={info?.offers || []} onCopy={copy} />

        <section className="how" id="how">
          <Reveal>
            <div className="section-head">
              <div>
                <span className="eyebrow">HOW IT WORKS</span>
                <h2>Teen simple steps</h2>
              </div>
              <span className="muted">No app download · No waiting</span>
            </div>
          </Reveal>
          <div className="steps">
            {STEPS.map((step, i) => (
              <Reveal key={step.title} delay={i * 0.1}>
                <div className="step-card">
                  <span className="step-no">0{i + 1}</span>
                  <div className="step-icon"><step.icon size={26} /></div>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        <ReserveForm tables={info?.tables || []} />

        <section className="visit" id="visit">
          <Reveal>
            <div className="visit-card">
              <div>
                <span className="eyebrow">FIND US</span>
                <h2>{cafe?.name || 'ApnaBuzz'}</h2>
                <p className="visit-addr"><MapPin size={17} /> {cafe?.address || 'Shop No. 6, Home Science College Rd, near Royal Fitness, Napier Town, Jabalpur 482002'}</p>
                <p className="visit-addr"><Clock size={17} /> {cafe?.hours || '11:00 AM – 11:00 PM · Open all days'}</p>
                <div className="visit-actions">
                  <a className="btn primary" href={`tel:${(cafe?.phone || '+918602770494').replace(/\s/g, '')}`}><Phone size={16} /> Call</a>
                  <a className="btn whatsapp" href={`https://wa.me/${cafe?.whatsapp || '918602770494'}`} target="_blank" rel="noreferrer"><MessageCircle size={16} /> WhatsApp</a>
                  <a className="btn secondary" href={cafe?.mapsUrl || 'https://www.google.com/maps/place/Apnabuzz/@23.1606417,79.9219968,17z'} target="_blank" rel="noreferrer"><MapPin size={16} /> Google Maps</a>
                </div>
              </div>
              <div className="visit-qr">
                <div className="mini-qr"><QrCode size={64} /></div>
                <p>Table QR har table ke liye alag hota hai.<br />Admin panel se turant generate hota hai.</p>
                <Link to="/login" className="btn secondary small">Cafe admin login</Link>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="site-footer">
        <Logo size="xs" />
        <span>Har Thali Mein Buzz · Napier Town, Jabalpur</span>
        <span className="muted">Powered by ApnaBuzz Smart Dine-In</span>
      </footer>

      {note && <div className="float-note">{note}</div>}
    </div>
  );
}
