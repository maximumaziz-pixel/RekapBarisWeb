export default function PublicLiveSupportMarquee({ messages = [] }) {
  const message = messages.length
    ? messages.map((item) => `${item.buyerName || 'Pendukung'} mendukung ${item.participantName || 'pasukan pilihan'}: ${item.message}`).join('  •  ')
    : 'TIM DUKUNGAN REKAP BARIS SIAP MEMBANTU • PEMBAYARAN QRIS DIPROSES AMAN • E-TIKET TERSEDIA SETELAH PEMBAYARAN BERHASIL';

  return <aside className="public-live-support" aria-label="Informasi dukungan langsung">
    <span className="public-live-support-indicator"><i /> LIVE SUPPORT</span>
    <div className="public-live-support-viewport" aria-hidden="true">
      <div className="public-live-support-track">
        <span>{message} • </span><span>{message} • </span>
      </div>
    </div>
    <span className="public-live-support-help">BUTUH BANTUAN? TIM KAMI SIAP MEMBANTU</span>
  </aside>;
}
