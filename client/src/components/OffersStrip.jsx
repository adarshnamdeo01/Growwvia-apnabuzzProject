import { motion } from 'framer-motion';
import { BadgePercent, Copy } from 'lucide-react';
import Reveal from './Reveal.jsx';

export default function OffersStrip({ offers = [], onCopy }) {
  if (!offers.length) return null;
  return (
    <section className="offers" id="offers">
      <Reveal>
        <div className="section-head">
          <div>
            <span className="eyebrow">TODAY'S BUZZ</span>
            <h2>Live offers &amp; deals</h2>
          </div>
          <span className="muted">Counter par code batayein</span>
        </div>
      </Reveal>
      <div className="offers-row">
        {offers.map((offer, i) => (
          <Reveal key={offer.id} delay={i * 0.08} className="offer-wrap">
            <div className="offer-card">
              <div className="offer-badge"><BadgePercent size={15} /> {offer.badge}</div>
              <h3>{offer.title}</h3>
              <p>{offer.description}</p>
              {offer.code && (
                <button className="offer-code" onClick={() => onCopy?.(offer.code)} title="Copy code">
                  <span>{offer.code}</span><Copy size={13} />
                </button>
              )}
              <div className="offer-shine" />
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
