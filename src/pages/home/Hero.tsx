import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

// Rotating "recent activity" ticker: [before, highlighted, after]. Sample data for the landing page.
const items: [string, string, string][] = [
  ['tunde.eth pledged ', '200 USDC', ' to Solar kits, Yaba'],
  ['0x9c07…aa13 pledged ', '80 USDC', ' to Borehole, Kano'],
  ['Vote passed on ', 'milestone 2', ' · Clinic fridge'],
  ['0x22aa…41f7 pledged ', '150 USDC', ' to Coding bootcamp'],
];

export function Hero() {
  const [k, setK] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setK((x) => (x + 1) % items.length), 3200);
    return () => window.clearInterval(id);
  }, []);

  const [before, highlight, after] = items[k];

  return (
    <section className="ch hero" data-i={0}>
      <div className="card">
        <p className="kick rv">Decentralized assistance</p>
        <h1 className="rv d1">Funding that <em>waits</em> for proof.</h1>
        <p className="rv d2">
          Backers' money goes into a vault on Ethereum. Each milestone after the first waits until backers approve proof of the one before.
          No middleman. Not even us.
        </p>
        <div className="cta rv d3">
          <Link className="btn or" to="/create">
            Start a campaign
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </Link>
          <a className="btn" href="#vault">See how it works</a>
        </div>
        <div className="live rv d3" aria-live="polite">
          <i aria-hidden="true" />
          <span>
            {before}
            <b>{highlight}</b>
            {after}
          </span>
        </div>
      </div>
    </section>
  );
}
