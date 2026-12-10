import { ArrowDown, ArrowRight, CalendarPlus, LogIn, ShieldCheck } from 'lucide-react';
import ActionButton from './ActionButton.jsx';

export default function HeroSection({ onOrganizeEvent, onLogin, onExplore }) {
  return (
    <section className="home-hero" aria-labelledby="home-title">
      <div className="home-hero-pattern" aria-hidden="true" />
      <div className="home-hero-marching" aria-hidden="true">
        {Array.from({ length: 5 }, (_, row) => (
          <div className={`marching-rank marching-rank-${row + 1}`} key={row}>
            {Array.from({ length: 9 }, (_, column) => (
              <span className={column === 4 ? "marching-marker" : ""} key={column} />
            ))}
          </div>
        ))}
      </div>
      <div className="home-hero-seal" aria-hidden="true"><img src="/assets/logo.png" alt="" /></div>
      <div className="home-hero-crown-badge" aria-hidden="true"><ShieldCheck size={30} strokeWidth={1.6} /></div>
      <div className="home-hero-content">
        <div className="home-hero-kicker"><span className="pulse-dot" /> PLATFORM EVENT GENERASI BARU</div>
        <h1 id="home-title">REKAP <span className="batik-title">BARIS</span></h1>
        <div className="home-hero-batik-divider" aria-hidden="true"><span /></div>
        <p className="home-hero-subtitle">Solusi Digitalisasi Event Anda</p>
        <p className="home-hero-description">Mengelola penilaian, Voting pasukan, ticketing dalam satu digital platform.</p>
        <div className="home-hero-actions">
          <ActionButton className="button button-primary button-large" onClick={onOrganizeEvent}>
            <CalendarPlus className="h-5 w-5" aria-hidden="true" />
            Selenggarakan event anda
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </ActionButton>
          <ActionButton className="button button-outline button-large" variant="secondary" onClick={onLogin}>
            <LogIn className="h-5 w-5" aria-hidden="true" />
            Masuk
          </ActionButton>
        </div>
        <div className="home-hero-footnote"><ShieldCheck size={15} /> Aman, praktis, siap untuk momen besar Anda</div>
      </div>
      <button className="home-scroll-hint" type="button" onClick={onExplore}><ArrowDown size={15} /> Jelajahi platform</button>
    </section>
  );
}
