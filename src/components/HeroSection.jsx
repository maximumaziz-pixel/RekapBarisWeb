import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowLeft, ArrowRight, CalendarPlus, ShieldCheck, UserRound } from 'lucide-react';
import ActionButton from './ActionButton.jsx';
import { isEventCompleted } from '../utils/eventDates.js';

export default function HeroSection({ events = [], onOrganizeEvent, onRegister, onExplore }) {
  const upcomingEvents = events.filter((event) => !isEventCompleted(event));
  const [activeEventIndex, setActiveEventIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const activeEvent = upcomingEvents.length
    ? upcomingEvents[activeEventIndex % upcomingEvents.length]
    : null;

  useEffect(() => {
    if (isPaused || upcomingEvents.length < 2) return undefined;
    const timer = window.setInterval(() => {
      setActiveEventIndex((index) => (index + 1) % upcomingEvents.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [isPaused, upcomingEvents.length]);

  const showPreviousEvent = () => {
    setActiveEventIndex((index) => (index - 1 + upcomingEvents.length) % upcomingEvents.length);
  };
  const showNextEvent = () => {
    setActiveEventIndex((index) => (index + 1) % upcomingEvents.length);
  };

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
        <div className="home-hero-feature-column">
          {activeEvent && <div
            className="home-hero-carousel"
            role="region"
            aria-roledescription="carousel"
            aria-label="Poster event belum terlaksana"
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
            onFocusCapture={() => setIsPaused(true)}
            onBlurCapture={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setIsPaused(false);
            }}
          >
            <div className="home-hero-poster-frame">
              <Link
                key={activeEvent.id}
                className="home-hero-poster-link"
                href={`/events/${encodeURIComponent(activeEvent.id)}`}
                aria-label={`Lihat detail event ${activeEvent.name}`}
              >
                {activeEvent.posterUrl
                  ? <img src={activeEvent.posterUrl} alt={`Poster ${activeEvent.name}`} decoding="async" />
                  : <div className="home-hero-poster-fallback" aria-hidden="true">
                    <img src="/branding/rekap-baris-symbol.png" alt="" decoding="async" />
                    <span>{activeEvent.name}</span>
                    <small>Lihat detail event</small>
                  </div>}
              </Link>
              {upcomingEvents.length > 1 && <>
                <button
                  className="home-hero-carousel-arrow is-previous"
                  type="button"
                  aria-label="Poster event sebelumnya"
                  onClick={showPreviousEvent}
                ><ArrowLeft size={17} aria-hidden="true" /></button>
                <button
                  className="home-hero-carousel-arrow is-next"
                  type="button"
                  aria-label="Poster event berikutnya"
                  onClick={showNextEvent}
                ><ArrowRight size={17} aria-hidden="true" /></button>
              </>}
            </div>
            {upcomingEvents.length > 1 && <div className="home-hero-carousel-dots" aria-label="Pilih poster event">
                {upcomingEvents.map((event, index) => <button
                  key={event.id}
                  className={index === activeEventIndex % upcomingEvents.length ? 'is-active' : ''}
                  type="button"
                  aria-label={`Tampilkan poster ${event.name}`}
                  aria-current={index === activeEventIndex % upcomingEvents.length ? 'true' : undefined}
                  onClick={() => setActiveEventIndex(index)}
                />)}
              </div>}
          </div>}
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
      </div>
      <button className="home-scroll-hint" type="button" onClick={onExplore}><ArrowDown size={15} /> Jelajahi platform</button>
    </section>
  );
}