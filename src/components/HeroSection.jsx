import { ArrowDown, ArrowRight, CalendarPlus, LogIn, ShieldCheck } from 'lucide-react';
import ActionButton from './ActionButton.jsx';

export default function HeroSection({ onOrganizeEvent, onLogin, onExplore }) {
  return (
    <section id="home" className="home-hero home-anchor-section home-scroll-reveal" aria-labelledby="home-title">
      <div className="home-hero-pattern" aria-hidden="true" />
      <div className="home-hero-content">
        <div className="home-hero-kicker"><span className="pulse-dot" /> PLATFORM EVENT GENERASI BARU</div>
        <h1 id="home-title" className="hero-title">
          <span className="hero-word hero-word--rekap">
            <span className="hero-frame hero-frame--cyan" aria-hidden="true" />
            <span className="hero-word-text">REKAP</span>
          </span>
          <span className="hero-word hero-word--baris">
            <span className="hero-gear" aria-hidden="true" />
            <span className="hero-frame hero-frame--gold" aria-hidden="true" />
            <span className="hero-word-text">BARIS</span>
          </span>
        </h1>
        <div className="home-hero-hud-line" aria-hidden="true" />
        <p className="home-hero-subtitle">Solusi Digitalisasi Event Anda</p>
        <p className="home-hero-description">Mengelola penilaian, voting pasukan, dan ticketing dalam satu platform digital.</p>
        <div className="home-hero-actions">
          <ActionButton className="button button-primary button-large" onClick={onOrganizeEvent}>
            <CalendarPlus className="h-5 w-5" aria-hidden="true" />
            Selenggarakan Event Anda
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