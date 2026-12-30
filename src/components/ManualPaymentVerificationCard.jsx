import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { io } from "socket.io-client";
import { Check, Eye, LoaderCircle, Pencil, X } from "lucide-react";
import IconButton from "./IconButton.jsx";

const formatPrice = (amount) => new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
}).format(Number(amount) || 0);

const paymentQuantityLabel = (payment) => payment.paymentType === "VOTE" ? "vote" : "tiket";

export default function ManualPaymentVerificationCard({ onRequest, organizerMode = false, events = [], onPendingCount }) {
  const [status, setStatus] = useState("PENDING");
  const [type, setType] = useState(organizerMode ? "TICKET" : "ALL");
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [proofLoadState, setProofLoadState] = useState("idle");
  const [proofRetry, setProofRetry] = useState(0);
  const [decisionModal, setDecisionModal] = useState(null);
  const [decisionReason, setDecisionReason] = useState("");
  const [decisionQuantity, setDecisionQuantity] = useState("");
  const [decisionResult, setDecisionResult] = useState(null);
  const [adjustingPaymentId, setAdjustingPaymentId] = useState("");
  const [adjustedQuantity, setAdjustedQuantity] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const [statusSummary, setStatusSummary] = useState({ pending: 0, approved: 0, rejected: 0 });
  const refreshTimer = useRef(null);

  const loadPayments = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    setError("");
    try {
      const endpoint = organizerMode ? "ticketing" : "voting";
      const paymentType = organizerMode ? "TICKET" : type;
      const result = await onRequest(
        `/admin/${endpoint}/manual-payments?type=${encodeURIComponent(paymentType)}&status=${encodeURIComponent(status)}&page=${page}&pageSize=20`
      );
      const rows = result.payments || [];
      setPayments(rows.map((payment) => ({ ...payment, paymentType: payment.paymentType || paymentType })));
      setPagination(result.pagination || { page: 1, total: rows.length, totalPages: rows.length ? 1 : 0 });
      setStatusSummary(result.statusSummary || { pending: 0, approved: 0, rejected: 0 });
      onPendingCount?.(result.overallStatusSummary?.pending ?? result.statusSummary?.pending ?? 0);
      return rows;
    } catch (loadError) {
      setError(loadError.message);
      return [];
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [onRequest, onPendingCount, organizerMode, page, status, type]);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  useEffect(() => {
    const socket = io();
    const subscribe = () => {
      if (organizerMode) {
        socket.emit("manual-payments:subscribe-organizer-events", {
          eventIds: events.map((event) => event.id).filter(Boolean)
        });
      } else {
        socket.emit("manual-payments:subscribe");
      }
    };
    socket.on("connect", subscribe);
    const refreshFromSocket = (payment) => {
      if (organizerMode && payment.paymentType !== "TICKET") return;
      if (!organizerMode && type !== "ALL" && payment.paymentType !== type) return;
      if (refreshTimer.current) return;
      refreshTimer.current = window.setTimeout(() => {
        refreshTimer.current = null;
        void loadPayments(false);
      }, 400);
    };
    socket.on("manual-payment:created", refreshFromSocket);
    return () => {
      socket.off("manual-payment:created", refreshFromSocket);
      socket.disconnect();
      if (refreshTimer.current) window.clearTimeout(refreshTimer.current);
      refreshTimer.current = null;
    };
  }, [events, loadPayments, organizerMode, type]);

  const moderate = async (payment, action, { quantity, decision, reason } = {}) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const endpoint = payment.paymentType === "VOTE" ? "voting" : "ticketing";
      const result = await onRequest(`/admin/${endpoint}/manual-payments/${encodeURIComponent(payment.id)}/${action}`, {
        method: "POST",
        body: JSON.stringify(payment.paymentType === "VOTE"
          ? {
              ...(action === "approve" ? {
                decision: decision || "FULL",
                ...(quantity !== undefined ? { quantity: Number(quantity) } : {})
              } : {}),
              ...(reason !== undefined ? { reason } : {})
            }
          : action === "approve" && quantity !== undefined ? { quantity: Number(quantity) } : {}),
      });
      if (payment.paymentType === "VOTE" && result.whatsappUrl) {
        setDecisionResult({
          whatsappUrl: result.whatsappUrl,
          autoWhatsAppStatus: result.autoWhatsAppStatus,
          decision: result.decision,
          teamName: payment.teamName
        });
        setSelectedPayment((current) => current?.id === payment.id ? {
          ...current,
          decisionStatus: result.decision,
          decisionReason: result.reason,
          decisionAt: new Date().toISOString(),
          decisionWhatsAppUrl: result.whatsappUrl,
          autoWhatsAppStatus: result.autoWhatsAppStatus,
          approvedQuantity: result.approvedQuantity ?? result.quantity
        } : current);
      }
      setNotice(action === "approve"
        ? payment.paymentType === "VOTE" && result.decision === "CUSTOM"
          ? `Jumlah vote disesuaikan: ${result.requestedQuantity} diminta, ${result.quantity} disetujui.`
          : `Transaksi ${payment.eventName} disetujui.`
        : payment.paymentType === "VOTE" ? `Vote ${payment.eventName} ditolak.` : `Transaksi ${payment.eventName} ditolak/dianulir.`);
      if (payment.paymentType !== "VOTE") setSelectedPayment(null);
      setDecisionModal(null);
      setDecisionReason("");
      setDecisionQuantity("");
      setAdjustingPaymentId("");
      const refreshed = await loadPayments(false);
      if (payment.paymentType === "VOTE" && result.whatsappUrl) {
        const refreshedDecision = refreshed.find((item) => item.id === payment.id);
        if (refreshedDecision?.autoWhatsAppStatus) {
          setDecisionResult((current) => current?.whatsappUrl === result.whatsappUrl
            ? { ...current, autoWhatsAppStatus: refreshedDecision.autoWhatsAppStatus }
            : current);
        }
      }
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

  const openDecisionModal = (payment, action) => {
    setDecisionModal({ payment, action });
    setDecisionReason("");
    setDecisionQuantity(String(payment.requestedQuantity || 1));
  };

  const submitDecision = () => {
    if (!decisionModal) return;
    const { payment, action } = decisionModal;
    if (!decisionReason.trim()) return;
    if (action === "approve" && (
      !Number.isInteger(Number(decisionQuantity))
      || Number(decisionQuantity) < 1
      || Number(decisionQuantity) > 1000
    )) return;
    void moderate(payment, action, {
      ...(action === "approve" ? { quantity: decisionQuantity, decision: "CUSTOM" } : {}),
      reason: decisionReason.trim()
    });
  };

  return <section className="dashboard-config-card manual-payment-verification">
    <header className="dashboard-config-heading">
      <span className="dashboard-config-icon"><Check size={19} /></span>
      <div><span className="eyebrow">KONFIRMASI QRIS MANUAL</span><h2>{organizerMode ? "Verifikasi Tiket" : "Verifikasi Vote & Tiket"}</h2><p>ACC transaksi hanya setelah mencocokkan bukti dan mutasi pembayaran.</p></div>
      <span className="manual-pending-count" aria-label={`${statusSummary.pending} transaksi menunggu`}>{statusSummary.pending} Menunggu</span>
    </header>
    <div className="manual-verification-filters">
      {!organizerMode && <label>Jenis transaksi
        <select value={type} onChange={(event) => { setPage(1); setType(event.target.value); }}>
          <option value="ALL">Semua</option>
          <option value="VOTE">E-Voting</option>
          <option value="TICKET">E-Ticketing</option>
        </select>
      </label>}
      <label>Status
        <select value={status} onChange={(event) => { setPage(1); setStatus(event.target.value); }}>
          <option value="PENDING">Menunggu ({statusSummary.pending})</option>
          <option value="SETTLED">Disetujui ({statusSummary.approved})</option>
          <option value="CANCELLED">Ditolak ({statusSummary.rejected})</option>
          <option value="ALL">Semua</option>
        </select>
      </label>
    </div>
    <p className="manual-verification-counts">{statusSummary.pending} menunggu · {statusSummary.approved} disetujui · {statusSummary.rejected} ditolak</p>
    {error && <div className="form-alert form-alert-error" role="alert">{error}</div>}
    {notice && <div className="form-alert" role="status">{notice}</div>}
    {decisionResult && <div className="manual-vote-decision-result" role="status">
      <div><strong>{decisionResult.decision === "CUSTOM" || decisionResult.decision === "PARTIAL" ? "Keputusan ACC Custom" : "Keputusan Penolakan"}</strong>
        <small>{decisionResult.autoWhatsAppStatus === "SENT" ? "WhatsApp otomatis terkirim" : decisionResult.autoWhatsAppStatus === "FAILED" ? "WhatsApp otomatis gagal; kirim melalui tautan" : decisionResult.autoWhatsAppStatus === "PENDING" ? "WhatsApp otomatis sedang dikirim" : "Gateway WhatsApp belum aktif"}</small>
      </div>
      <a href={decisionResult.whatsappUrl} target="_blank" rel="noreferrer">Kirim Alasan ke WhatsApp</a>
    </div>}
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
            <small>Masuk {new Date(payment.createdAt).toLocaleString("id-ID")}</small>
            <span className={`manual-voting-status is-${payment.status.toLowerCase()}`}>
              {payment.status === "PENDING" ? "Menunggu Verifikasi" : payment.status === "SETTLED" && ["CUSTOM", "PARTIAL"].includes(payment.decisionStatus) ? `ACC Custom · ${payment.approvedQuantity}/${payment.requestedQuantity}` : payment.status === "SETTLED" ? "Disetujui" : payment.decisionStatus === "REJECTED" ? "Ditolak" : "Ditolak / Dianulir"}
            </span>
          </div>
          {adjustmentOpen && <div className="manual-verification-adjust">
            <label htmlFor={`manual-quantity-${payment.id}`}>Jumlah {quantityLabel} sesuai mutasi</label>
            <input
              id={`manual-quantity-${payment.id}`}
              type="number"
              min="1"
              max={1000}
              value={adjustedQuantity}
              onChange={(event) => setAdjustedQuantity(event.target.value)}
            />
            {payment.paymentType === "VOTE"
              ? <button type="button" className="manual-decision-action is-partial" disabled={busy || !Number.isInteger(Number(adjustedQuantity)) || Number(adjustedQuantity) < 1 || Number(adjustedQuantity) > 1000} onClick={() => openDecisionModal(payment, "approve")}>ACC Custom</button>
              : <IconButton
                icon={Check}
                variant="approve"
                label={`Konfirmasi ACC ${adjustedQuantity || "jumlah"} ${quantityLabel} untuk ${payment.teamName}`}
                title="Konfirmasi ACC sesuai mutasi"
                disabled={busy || !Number.isInteger(Number(adjustedQuantity)) || Number(adjustedQuantity) < 1 || Number(adjustedQuantity) > payment.requestedQuantity}
                onClick={() => void moderate(payment, "approve", { quantity: adjustedQuantity })}
              />}
          </div>}
          <div className="manual-verification-actions">
            <IconButton icon={Eye} variant="view" label={`Lihat detail transaksi ${payment.teamName}`} title="Lihat detail" disabled={busy} onClick={() => {
              setSelectedPayment(payment);
              setProofLoadState(payment.hasProof ? "loading" : "unavailable");
              setProofRetry(0);
            }} />
            {payment.status === "PENDING" && <>
              {payment.paymentType === "VOTE"
                ? <>
                  <button type="button" className="manual-decision-action is-full" disabled={busy} onClick={() => void moderate(payment, "approve", { decision: "FULL" })}><Check size={15} />ACC Penuh</button>
                  <button type="button" className="manual-decision-action is-partial" disabled={busy} onClick={() => openDecisionModal(payment, "approve")}><Pencil size={14} />ACC Custom</button>
                </>
                : <>
                  <IconButton icon={Check} variant="approve" label={`ACC penuh ${payment.requestedQuantity} ${quantityLabel} untuk ${payment.teamName}`} title="ACC penuh" disabled={busy} onClick={() => void moderate(payment, "approve")} />
                  <IconButton icon={Pencil} variant="edit" label={`ACC sesuai mutasi untuk ${payment.teamName}`} title="ACC sesuai mutasi" disabled={busy} onClick={() => startAdjustment(payment)} />
                </>}
            </>}
            {canModerate && (payment.paymentType === "VOTE"
              ? <button type="button" className="manual-decision-action is-reject" disabled={busy} onClick={() => openDecisionModal(payment, "reject")}><X size={15} />Tolak</button>
              : <IconButton icon={X} variant="danger" label={`Tolak atau anulir transaksi ${payment.teamName}`} title="Tolak / Anulir" disabled={busy} onClick={() => void moderate(payment, "reject")} />)}
          </div>
        </article>;
      })}</div> : <p className="empty-inline">Tidak ada transaksi QRIS Manual pada filter ini.</p>}
    {!loading && pagination.totalPages > 1 && <nav className="manual-verification-pagination" aria-label="Halaman transaksi">
      <button type="button" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>Sebelumnya</button>
      <span>Halaman {pagination.page} / {pagination.totalPages} · {pagination.total} transaksi</span>
      <button type="button" disabled={page >= pagination.totalPages} onClick={() => setPage((current) => Math.min(pagination.totalPages, current + 1))}>Berikutnya</button>
    </nav>}
    {selectedPayment && typeof document !== "undefined" && createPortal(<div className="manual-voting-proof-overlay" role="presentation" onClick={() => setSelectedPayment(null)}>
      <section className="manual-verification-detail" role="dialog" aria-modal="true" aria-label="Detail transaksi QRIS Manual" onClick={(event) => event.stopPropagation()}>
        <button className="modal-close-button" type="button" aria-label="Tutup detail transaksi" onClick={() => setSelectedPayment(null)}><X size={24} /></button>
        <h3>{selectedPayment.paymentType === "VOTE" ? "Detail E-Voting" : "Detail E-Ticketing"}</h3>
        {selectedPayment.hasProof ? <>
          {proofLoadState !== "error" && <img
            className={`manual-verification-proof-image${proofLoadState === "loading" ? " is-loading" : ""}`}
            src={`${selectedPayment.proofUrl}${selectedPayment.proofUrl.includes("?") ? "&" : "?"}previewRetry=${proofRetry}`}
            alt={`Bukti transfer ${selectedPayment.buyerName}`}
            loading="eager"
            decoding="async"
            onLoad={() => setProofLoadState("loaded")}
            onError={() => setProofLoadState("error")}
          />}
          {proofLoadState === "loading" && <p className="manual-proof-loading" role="status"><LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> Memuat bukti transfer...</p>}
          {proofLoadState === "error" && <div className="manual-proof-unavailable" role="alert">
            <p>Bukti transfer gagal dimuat. Periksa koneksi atau coba lagi.</p>
            <button type="button" onClick={() => {
              setProofLoadState("loading");
              setProofRetry((retry) => retry + 1);
            }}>Coba Lagi</button>
          </div>}
        </> : <p className="manual-proof-unavailable">
          {selectedPayment.proofPurgedAt
            ? "Bukti transfer telah dihapus otomatis (retensi 30 hari)"
            : "Bukti transfer tidak tersedia."}
        </p>}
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
          {selectedPayment.decisionReason && <div><dt>Alasan Admin</dt><dd>{selectedPayment.decisionReason}</dd></div>}
          {selectedPayment.autoWhatsAppStatus && <div><dt>Status WhatsApp otomatis</dt><dd>{selectedPayment.autoWhatsAppStatus}</dd></div>}
        </dl>
        {selectedPayment.decisionWhatsAppUrl && <a className="manual-decision-whatsapp-link" href={selectedPayment.decisionWhatsAppUrl} target="_blank" rel="noreferrer">Kirim Alasan ke WhatsApp</a>}
      </section>
    </div>, document.body)}
    {decisionModal && <div className="manual-vote-decision-overlay" role="presentation" onClick={() => !busy && setDecisionModal(null)}>
      <section className="manual-vote-decision-modal" role="dialog" aria-modal="true" aria-labelledby="manual-vote-decision-title" onClick={(event) => event.stopPropagation()}>
        <button type="button" className="manual-vote-decision-close modal-close-button" aria-label="Tutup modal keputusan vote" disabled={busy} onClick={() => setDecisionModal(null)}><X size={18} /></button>
        <h3 id="manual-vote-decision-title">{decisionModal.action === "approve" ? "ACC Custom" : "Tolak Vote"}</h3>
        <p>{decisionModal.payment.buyerName} · {decisionModal.payment.buyerPhone || "WA tidak tersedia"}</p>
        <p>{decisionModal.payment.teamName} · {decisionModal.payment.requestedQuantity} vote diminta · {formatPrice(decisionModal.payment.requestedAmount)}</p>
        {decisionModal.action === "approve" && <label>Jumlah Vote Disetujui
          <input required type="number" min="1" max="1000" step="1" value={decisionQuantity} onChange={(event) => setDecisionQuantity(event.target.value)} />
        </label>}
        <label>{decisionModal.action === "approve" ? "Alasan ACC Custom" : "Alasan Penolakan"}
          <textarea required maxLength={500} value={decisionReason} onChange={(event) => setDecisionReason(event.target.value)} placeholder={decisionModal.action === "approve" ? "Jumlah vote disesuaikan dengan nominal mutasi yang diterima" : "Bukti transfer tidak terbaca / dana belum masuk"} />
        </label>
        <div className="manual-vote-decision-buttons">
          <button type="button" disabled={busy} onClick={() => setDecisionModal(null)}>Batal</button>
          <button type="button" className={decisionModal.action === "approve" ? "is-confirm" : "is-reject"} disabled={busy || !decisionReason.trim() || (decisionModal.action === "approve" && (!Number.isInteger(Number(decisionQuantity)) || Number(decisionQuantity) < 1 || Number(decisionQuantity) > 1000))} onClick={submitDecision}>
            {busy ? "Memproses..." : decisionModal.action === "approve" ? "Simpan & Siapkan Pesan WA" : "Tolak & Siapkan Pesan WA"}
          </button>
        </div>
      </section>
    </div>}
  </section>;
}
