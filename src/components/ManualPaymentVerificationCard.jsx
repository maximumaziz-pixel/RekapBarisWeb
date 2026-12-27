import { useEffect, useState } from "react";
import { Check, Eye, Pencil, X } from "lucide-react";
import IconButton from "./IconButton.jsx";

const formatPrice = (amount) => new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
}).format(Number(amount) || 0);

const paymentQuantityLabel = (payment) => payment.paymentType === "VOTE" ? "vote" : "tiket";

export default function ManualPaymentVerificationCard({ onRequest, organizerMode = false }) {
  const [status, setStatus] = useState("PENDING");
  const [type, setType] = useState(organizerMode ? "TICKET" : "ALL");
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [adjustingPaymentId, setAdjustingPaymentId] = useState("");
  const [adjustedQuantity, setAdjustedQuantity] = useState("");
  const [proofExpanded, setProofExpanded] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const types = organizerMode ? ["TICKET"] : type === "ALL" ? ["VOTE", "TICKET"] : [type];
    Promise.all(types.map(async (paymentType) => {
      const endpoint = paymentType === "VOTE" ? "voting" : "ticketing";
      const { payments: rows = [] } = await onRequest(
        `/admin/${endpoint}/manual-payments?status=${encodeURIComponent(status)}`
      );
      return rows.map((payment) => ({ ...payment, paymentType }));
    })).then((groups) => {
      if (active) {
        setPayments(groups.flat().sort((left, right) => (
          new Date(right.createdAt || 0).getTime() - new Date(left.createdAt || 0).getTime()
        )));
      }
    }).catch((loadError) => {
      if (active) setError(loadError.message);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [onRequest, organizerMode, status, type]);

  const moderate = async (payment, action, quantity) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const endpoint = payment.paymentType === "VOTE" ? "voting" : "ticketing";
      await onRequest(`/admin/${endpoint}/manual-payments/${encodeURIComponent(payment.id)}/${action}`, {
        method: "POST",
        body: JSON.stringify(action === "approve" && quantity !== undefined ? { quantity: Number(quantity) } : {}),
      });
      setNotice(action === "approve"
        ? `Transaksi ${payment.eventName} disetujui.`
        : `Transaksi ${payment.eventName} ditolak/dianulir.`);
      setSelectedPayment(null);
      setAdjustingPaymentId("");
      const { payments: refreshed = [] } = await onRequest(
        `/admin/${endpoint}/manual-payments?status=${encodeURIComponent(status)}`
      );
      setPayments((current) => {
        const others = current.filter((item) => item.paymentType !== payment.paymentType);
        return [...others, ...refreshed.map((item) => ({ ...item, paymentType: payment.paymentType }))]
          .sort((left, right) => new Date(right.createdAt || 0).getTime() - new Date(left.createdAt || 0).getTime());
      });
    } catch (actionError) {
      setError(actionError.message);
    } finally {
      setBusy(false);
    }
  };

  const startAdjustment = (payment) => {
    setAdjustingPaymentId(payment.id);
    setAdjustedQuantity(String(payment.requestedQuantity));
  };

  return <section className="dashboard-config-card manual-payment-verification">
    <header className="dashboard-config-heading">
      <span className="dashboard-config-icon"><Check size={19} /></span>
      <div><span className="eyebrow">KONFIRMASI QRIS MANUAL</span><h2>{organizerMode ? "Verifikasi Tiket" : "Verifikasi Vote & Tiket"}</h2><p>ACC transaksi hanya setelah mencocokkan bukti dan mutasi pembayaran.</p></div>
    </header>
    <div className="manual-verification-filters">
      {!organizerMode && <label>Jenis transaksi
        <select value={type} onChange={(event) => setType(event.target.value)}>
          <option value="ALL">Semua</option>
          <option value="VOTE">E-Voting</option>
          <option value="TICKET">E-Ticketing</option>
        </select>
      </label>}
      <label>Status
        <select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="PENDING">Menunggu</option>
          <option value="SETTLED">Disetujui</option>
          <option value="CANCELLED">Ditolak / Dianulir</option>
          <option value="ALL">Semua</option>
        </select>
      </label>
    </div>
    {error && <div className="form-alert form-alert-error" role="alert">{error}</div>}
    {notice && <div className="form-alert" role="status">{notice}</div>}
    {loading ? <p className="empty-inline">Memuat transaksi QRIS Manual...</p>
      : payments.length ? <div className="manual-verification-list">{payments.map((payment) => {
        const quantityLabel = paymentQuantityLabel(payment);
        const canModerate = payment.status === "PENDING" || payment.status === "SETTLED";
        const adjustmentOpen = adjustingPaymentId === payment.id;
        return <article className="manual-verification-item" key={`${payment.paymentType}-${payment.id}`}>
          <div className="manual-verification-summary">
            <strong>{payment.teamName}</strong>
            <span>{payment.eventName}{payment.categoryName ? ` · ${payment.categoryName}` : ""}</span>
            <small>{payment.paymentType === "VOTE" ? "E-Voting" : "E-Ticketing"} · {payment.buyerName} · {payment.buyerPhone || payment.buyerEmail || "Kontak tidak tersedia"}</small>
            <small>{payment.requestedQuantity} {quantityLabel} · {formatPrice(payment.requestedAmount)}</small>
            <span className={`manual-voting-status is-${payment.status.toLowerCase()}`}>
              {payment.status === "PENDING" ? "Menunggu Verifikasi" : payment.status === "SETTLED" ? "Disetujui" : "Ditolak / Dianulir"}
            </span>
          </div>
          {adjustmentOpen && <div className="manual-verification-adjust">
            <label htmlFor={`manual-quantity-${payment.id}`}>Jumlah {quantityLabel} sesuai mutasi</label>
            <input
              id={`manual-quantity-${payment.id}`}
              type="number"
              min="1"
              max={payment.requestedQuantity}
              value={adjustedQuantity}
              onChange={(event) => setAdjustedQuantity(event.target.value)}
            />
            <IconButton
              icon={Check}
              variant="approve"
              label={`Konfirmasi ACC ${adjustedQuantity || "jumlah"} ${quantityLabel} untuk ${payment.teamName}`}
              title="Konfirmasi ACC sesuai mutasi"
              disabled={busy || !Number.isInteger(Number(adjustedQuantity)) || Number(adjustedQuantity) < 1 || Number(adjustedQuantity) > payment.requestedQuantity}
              onClick={() => void moderate(payment, "approve", adjustedQuantity)}
            />
          </div>}
          <div className="manual-verification-actions">
            <IconButton icon={Eye} variant="view" label={`Lihat detail transaksi ${payment.teamName}`} title="Lihat detail" disabled={busy} onClick={() => {
              setSelectedPayment(payment);
              setProofExpanded(false);
            }} />
            {payment.status === "PENDING" && <>
              <IconButton icon={Check} variant="approve" label={`ACC penuh ${payment.requestedQuantity} ${quantityLabel} untuk ${payment.teamName}`} title="ACC penuh" disabled={busy} onClick={() => void moderate(payment, "approve")} />
              <IconButton icon={Pencil} variant="edit" label={`ACC sesuai mutasi untuk ${payment.teamName}`} title="ACC sesuai mutasi" disabled={busy} onClick={() => startAdjustment(payment)} />
            </>}
            {canModerate && <IconButton icon={X} variant="danger" label={`Tolak atau anulir transaksi ${payment.teamName}`} title="Tolak / Anulir" disabled={busy} onClick={() => void moderate(payment, "reject")} />}
          </div>
        </article>;
      })}</div> : <p className="empty-inline">Tidak ada transaksi QRIS Manual pada filter ini.</p>}
    {selectedPayment && <div className="manual-voting-proof-overlay" role="presentation" onClick={() => setSelectedPayment(null)}>
      <section className="manual-verification-detail" role="dialog" aria-modal="true" aria-label="Detail transaksi QRIS Manual" onClick={(event) => event.stopPropagation()}>
        <button type="button" aria-label="Tutup detail transaksi" onClick={() => setSelectedPayment(null)}><X size={20} /></button>
        <h3>{selectedPayment.paymentType === "VOTE" ? "Detail E-Voting" : "Detail E-Ticketing"}</h3>
        <img
          className={proofExpanded ? "is-expanded" : ""}
          src={selectedPayment.proofUrl}
          alt={`Bukti transfer ${selectedPayment.buyerName}`}
          onClick={() => setProofExpanded((expanded) => !expanded)}
        />
        <small>Klik bukti untuk memperbesar atau mengecilkan.</small>
        <dl>
          <div><dt>Event</dt><dd>{selectedPayment.eventName}</dd></div>
          <div><dt>Tim / Sekolah</dt><dd>{selectedPayment.teamName}</dd></div>
          {selectedPayment.categoryName && <div><dt>Kategori tiket</dt><dd>{selectedPayment.categoryName}</dd></div>}
          <div><dt>Nama pembeli / pengirim</dt><dd>{selectedPayment.buyerName}</dd></div>
          <div><dt>WhatsApp / Email</dt><dd>{selectedPayment.buyerPhone || selectedPayment.buyerEmail || "—"}</dd></div>
          {selectedPayment.buyerPhone && selectedPayment.buyerEmail && <div><dt>Email</dt><dd>{selectedPayment.buyerEmail}</dd></div>}
          <div><dt>Jumlah diajukan</dt><dd>{selectedPayment.requestedQuantity} {paymentQuantityLabel(selectedPayment)}</dd></div>
          <div><dt>Nominal</dt><dd>{formatPrice(selectedPayment.requestedAmount)}</dd></div>
          <div><dt>Jumlah disetujui</dt><dd>{selectedPayment.approvedQuantity} {paymentQuantityLabel(selectedPayment)}</dd></div>
          {selectedPayment.paymentType === "VOTE" && <div><dt>Total vote tim (sebelum → sesudah ACC)</dt><dd>{selectedPayment.votesBefore ?? 0} → {selectedPayment.votesAfterApproval ?? selectedPayment.requestedQuantity}</dd></div>}
          {selectedPayment.supportMessage && <div><dt>Pesan dukungan</dt><dd>{selectedPayment.supportMessage}</dd></div>}
          <div><dt>Status</dt><dd>{selectedPayment.status}</dd></div>
        </dl>
      </section>
    </div>}
  </section>;
}
