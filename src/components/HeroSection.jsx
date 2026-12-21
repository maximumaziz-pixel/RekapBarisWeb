import { ArrowDown, ArrowRight, CalendarPlus, LogIn, ShieldCheck } from 'lucide-react';
import ActionButton from './ActionButton.jsx';

export default function HeroSection({ onOrganizeEvent, onLogin, onExplore }) {
  return (
    <section id="home" className="home-hero home-anchor-section home-scroll-reveal" aria-labelledby="home-title">
      <div className="home-hero-pattern" aria-hidden="true" />
      <div className="home-hero-content">
        <div className="home-hero-kicker"><span className="pulse-dot" /> PLATFORM EVENT GENERASI BARU</div>
        <h1 id="home-title" className="hero-title mx-auto flex max-w-2xl flex-col items-center !text-2xl font-bold tracking-[-0.02em] sm:!text-3xl md:!text-4xl lg:!text-5xl">
          <span className="font-logo-rekap uppercase tracking-[-0.04em] text-slate-900 dark:text-white">REKAP</span>
          <span className="font-logo-baris uppercase tracking-[0.08em] text-amber-500">BARIS</span>
        </h1>
        <div className="home-hero-hud-line" aria-hidden="true" />
        <p className="font-mono-label mt-3 text-[10px] uppercase tracking-[0.28em] opacity-70">SCORING &amp; EVENT PLATFORM</p>
        <p className="home-hero-subtitle">Solusi Digitalisasi Event Anda</p>
        <p className="home-hero-description">Mengelola penilaian, voting pasukan, dan ticketing dalam satu platform digital.</p>
        <div className="home-hero-actions">
          <ActionButton size="lg" className="min-h-11 px-5" onClick={onOrganizeEvent}>
            <CalendarPlus className="h-5 w-5" aria-hidden="true" />
            Selenggarakan Event Anda
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </ActionButton>
          <ActionButton variant="secondary" size="lg" className="min-h-11 px-5" onClick={onLogin}>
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