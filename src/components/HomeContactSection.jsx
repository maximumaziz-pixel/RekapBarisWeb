import { Mail, MessageCircle, MapPin, ShieldCheck, ArrowRight } from "lucide-react";
import { getAdminWhatsAppNumber, normalizeAdminWhatsAppNumber } from "../utils/admin-whatsapp.js";
import ActionButton from "./ActionButton.jsx";

export default function HomeContactSection({ onTerms, onPrivacy, onRefund, onContact }) {
  const whatsapp = normalizeAdminWhatsAppNumber(getAdminWhatsAppNumber());
  const contactEmail = "halo@rekapbaris.com";

  return (
    <section className="section-wrap mx-auto !py-8 md:!py-12 lg:!py-16 home-contact" id="kontak" aria-labelledby="home-contact-title">
      <div className="contact-panel hud-card grid grid-cols-1 gap-4 !p-4 md:grid-cols-2 md:!p-5 lg:!p-6">
        <div className="contact-main">
          <span className="eyebrow">KONTAK &amp; LEGALITAS</span>
          <h2 id="home-contact-title" className="text-xl font-bold md:text-2xl lg:text-3xl">Hubungi pengelola Rekap Baris</h2>
          <p className="line-clamp-2">Tim pengelola siap membantu penyelenggara, peserta, juri, maupun penonton. Sampaikan pertanyaan atau kendala Anda melalui kanal resmi berikut.</p>
          <div className="contact-channels">
            <a className="contact-channel" href={`mailto:${contactEmail}`}>
              <span className="contact-channel-icon"><Mail size={18} aria-hidden="true" /></span>
              <span className="contact-channel-text"><small>Email resmi</small><strong>{contactEmail}</strong></span>
            </a>
            {whatsapp ? (
              <a className="contact-channel" href={`https://wa.me/${whatsapp}?text=${encodeURIComponent("Halo Admin Rekap Baris, saya ingin bertanya.")}`} target="_blank" rel="noreferrer">
                <span className="contact-channel-icon"><MessageCircle size={18} aria-hidden="true" /></span>
                <span className="contact-channel-text"><small>WhatsApp</small><strong>Chat Admin Rekap Baris</strong></span>
              </a>
            ) : (
              <span className="contact-channel is-disabled">
                <span className="contact-channel-icon"><MessageCircle size={18} aria-hidden="true" /></span>
                <span className="contact-channel-text"><small>WhatsApp</small><strong>Atur VITE_ADMIN_WHATSAPP untuk mengaktifkan</strong></span>
              </span>
            )}
            <span className="contact-channel is-static">
              <span className="contact-channel-icon"><MapPin size={18} aria-hidden="true" /></span>
              <span className="contact-channel-text"><small>Operasional</small><strong>Indonesia · WIB (GMT+7)</strong></span>
            </span>
          </div>
          <ActionButton type="button" onClick={onContact}>
            Selenggarakan Event Anda <ArrowRight size={15} />
          </ActionButton>
        </div>
        <div className="contact-legal">
          <span className="contact-legal-head"><ShieldCheck size={16} aria-hidden="true" /> Dokumen legal</span>
          <p>Baca ketentuan layanan dan kebijakan kami sebelum menggunakan platform.</p>
          <ul className="contact-legal-links">
            <li><button type="button" onClick={onTerms}>Syarat &amp; Ketentuan <ArrowRight size={14} /></button></li>
            <li><button type="button" onClick={onPrivacy}>Kebijakan Privasi <ArrowRight size={14} /></button></li>
            <li><button type="button" onClick={onRefund}>Kebijakan Pengembalian Dana <ArrowRight size={14} /></button></li>
          </ul>
          <p className="contact-legal-note">Transaksi pembayaran diproses melalui payment gateway resmi (Midtrans). Pengelola tidak menyimpan data kartu atau kredensial pembayaran Anda.</p>
        </div>
      </div>
    </section>
  );
}
