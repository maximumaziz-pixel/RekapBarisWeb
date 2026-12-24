import { ArrowDown, ArrowRight, CalendarPlus, ShieldCheck, UserRound } from 'lucide-react';
import ActionButton from './ActionButton.jsx';

export default function HeroSection({ onOrganizeEvent, onRegister, onExplore }) {
  return (
    <section id="home" className="home-hero home-anchor-section home-scroll-reveal" aria-labelledby="home-title">
      <div className="home-hero-pattern" aria-hidden="true" />
      <div className="home-hero-content">
        <h1 id="home-title" className="home-hero-brand-title">
          <img
            src="/branding/rekap-baris-hero.webp"
            alt="Rekap Baris"
            aria-label="Rekap Baris"
            width="640"
            height="360"
            decoding="async"
          />
        </h1>
        <div className="home-hero-actions">
          <ActionButton size="lg" className="min-h-11 px-5" onClick={onOrganizeEvent}>
            <CalendarPlus className="h-5 w-5" aria-hidden="true" />
            Selenggarakan Event Anda
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </ActionButton>
          <ActionButton variant="secondary" size="lg" className="min-h-11 px-5" onClick={onRegister}>
            <UserRound className="h-5 w-5" aria-hidden="true" />
            Daftar
          </ActionButton>
        </div>
        <div className="home-hero-footnote"><ShieldCheck size={15} /> Aman, praktis, siap untuk momen besar Anda</div>
      </div>
      <button className="home-scroll-hint" type="button" onClick={onExplore}><ArrowDown size={15} /> Jelajahi platform</button>
    </section>
  );
}