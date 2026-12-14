'use client';

import { BarChart3, BadgeCheck, Mail, MapPin, MessageCircle, Target, Ticket, Vote } from 'lucide-react';
import { adminWhatsAppUrl } from '../utils/admin-whatsapp.js';

const adminWhatsApp = adminWhatsAppUrl(process.env.VITE_ADMIN_WHATSAPP);
const strengths = [
  { icon: BarChart3, title: 'Scoring Real-Time', description: 'Klasemen, penilaian juri, dan performa peserta diperbarui secara cepat dan transparan.' },
  { icon: Ticket, title: 'E-Ticketing Terintegrasi', description: 'Pembelian tiket kategori VVIP, VIP, dan Reguler dengan transaksi digital yang aman.' },
  { icon: Vote, title: 'E-Voting Aman', description: 'Pengalaman voting Pasukan Terpopuler yang mudah, terukur, dan terhubung ke pembayaran.' },
];

export default function AboutPage() {
  return (
    <main className="min-h-screen bg-brand-bg public-about-page">
      <section className="relative overflow-hidden bg-brand-blue py-14 text-white public-hud-hero sm:py-20">
        <div className="bg-batik-pattern absolute inset-0 opacity-20" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <BadgeCheck className="h-10 w-10 text-brand-gold" />
          <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-brand-gold">Tentang Rekap Baris</p>
          <h1 className="mt-3 max-w-3xl text-3xl font-bold font-display leading-tight sm:text-5xl">Solusi Data dan Pelaporan Digital untuk Event Kompetisi</h1>
          <p className="mt-5 max-w-3xl text-sm leading-7 text-white/75 sm:text-base">
            rekapbaris.com membantu penyelenggara, peserta, juri, dan penonton mengelola ajang baris berbaris dalam satu platform digital yang jelas, cepat, dan dapat dipertanggungjawabkan.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-5 md:grid-cols-2">
          <article className="border border-brand-border bg-brand-card p-6 hud-card sm:p-8 lg:col-span-2">
            <Target className="h-8 w-8 text-brand-gold" />
            <p className="mt-5 text-xs font-bold uppercase tracking-wider text-brand-gold">Visi</p>
            <h2 className="mt-2 text-xl font-bold text-brand-text">Menjadi platform digital kompetisi paling terpercaya di Indonesia.</h2>
            <p className="mt-3 text-sm leading-7 text-brand-muted">Kami menghadirkan ekosistem event yang transparan, modern, dan mudah digunakan untuk mendukung perkembangan talenta serta budaya prestasi.</p>
          </article>
          <article className="border border-brand-border bg-brand-card p-6 hud-card lg:col-span-1 sm:p-8">
            <BadgeCheck className="h-8 w-8 text-brand-gold" />
            <p className="mt-5 text-xs font-bold uppercase tracking-wider text-brand-gold">Misi</p>
            <ul className="mt-2 space-y-3 text-sm leading-6 text-brand-muted">
              <li>• Mendigitalisasi manajemen kompetisi dan pelaporan.</li>
              <li>• Meningkatkan akurasi serta transparansi penilaian.</li>
              <li>• Mempermudah akses tiket, voting, dan katalog produk.</li>
            </ul>
          </article>
        </div>

        <div className="mt-12">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-gold">Keunggulan Platform</p>
          <h2 className="mt-2 text-2xl font-bold text-brand-text sm:text-3xl">Satu platform, banyak pengalaman</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {strengths.map(({ icon: Icon, title, description }) => (
              <article key={title} className="border border-brand-border bg-brand-card p-6 hud-card">
                <span className="grid h-11 w-11 place-items-center rounded-lg bg-brand-gold/15 text-brand-gold"><Icon className="h-5 w-5" /></span>
                <h3 className="mt-4 font-bold text-brand-text">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-brand-muted">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-brand-border bg-brand-card">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-12 sm:px-6 md:grid-cols-2 lg:px-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-gold">Kontak Kami</p>
            <h2 className="mt-2 text-2xl font-bold text-brand-text">Mari wujudkan event yang berkesan</h2>
          </div>
          <address className="grid gap-3 text-sm text-brand-muted not-italic">
            <a className="flex items-center gap-3 hover:text-brand-gold" href="mailto:hello@rekapbaris.com"><Mail className="h-4 w-4 text-brand-gold" />hello@rekapbaris.com</a>
            {adminWhatsApp
              ? <a className="flex items-center gap-3 hover:text-brand-gold" href={adminWhatsApp} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4 text-brand-gold" />WhatsApp Official Rekap Baris</a>
              : <p className="flex items-center gap-3"><MessageCircle className="h-4 w-4 text-brand-gold" />WhatsApp belum dikonfigurasi</p>}
            <p className="flex items-center gap-3"><MapPin className="h-4 w-4 text-brand-gold" />Indonesia</p>
          </address>
        </div>
      </section>
    </main>
  );
}
