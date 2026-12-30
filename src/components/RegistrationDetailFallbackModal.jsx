import { X } from "lucide-react";
import ClientPortal from "./ClientPortal.jsx";

export default function RegistrationDetailFallbackModal({
  preview,
  onClose,
  onApprove,
  onReject,
  busy = false
}) {
  if (!preview) return null;
  const registration = preview.registration || {};
  const participant = preview.participant || {};
  const event = preview.event || {};
  const request = preview.reRegistrationRequest;
  const documents = [
    ["Logo Tim Daftar Ulang", request?.teamLogoUrl],
    ["Dokumen Daftar Ulang", request?.supportingDocumentUrl],
    ["Logo Tim", registration.teamLogoUrl],
    ["Dokumen Pendukung", registration.supportingDocumentUrl],
    ["Bukti Pembayaran", registration.paymentProofUrl]
  ].filter(([, url]) => url);
  const members = preview.rosterMembers || [];

  return <ClientPortal><div className="registration-detail-fallback-backdrop fixed inset-0 grid place-items-center bg-slate-950/70 p-3" role="presentation" onMouseDown={(event) => {
    if (event.target === event.currentTarget) onClose();
  }}>
    <section className="grid max-h-[92dvh] w-full max-w-4xl grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-zinc-900" role="dialog" aria-modal="true" aria-labelledby="registration-fallback-title">
      <header className="flex items-start justify-between gap-3 border-b border-slate-200 p-4 dark:border-white/10">
        <div><h2 id="registration-fallback-title" className="font-bold text-slate-900 dark:text-white">{participant.institution || registration.teamName || "Detail Pendaftaran"}</h2>
          <p className="mt-1 text-sm text-slate-500">{registration.teamName || registration.participantName} · {registration.tierName || "—"} · {event.name || "—"}</p></div>
        <button type="button" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-slate-300 dark:border-white/15" aria-label="Tutup detail" onClick={onClose}><X size={19} /></button>
      </header>
      <div className="space-y-5 overflow-y-auto p-4">
        <section><h3 className="mb-2 text-sm font-bold">Data Pendaftaran Tim</h3>
          <dl className="grid gap-2 sm:grid-cols-2">{[
            ["Nomor Tampil", registration.scoringNumber || "—"],
            ["Sekolah", participant.institution || "—"],
            ["Penanggung Jawab", registration.participantName || "—"],
            ["Email / WhatsApp", `${participant.email || "—"}${participant.phone ? ` / ${participant.phone}` : ""}`],
            ["Status", registration.status || "—"],
            ["Status Daftar Ulang", request?.status || (registration.reregisteredAt ? "APPROVED" : "—")]
          ].map(([label, value]) => <div key={label} className="rounded-lg bg-slate-50 p-3 dark:bg-white/5"><dt className="text-xs text-slate-500">{label}</dt><dd className="break-words text-sm font-medium">{value}</dd></div>)}</dl>
        </section>
        <section><h3 className="mb-2 text-sm font-bold">Berkas</h3>
          {documents.length ? <div className="grid gap-2 sm:grid-cols-2">{documents.map(([label, url]) => <a key={label} href={url} target="_blank" rel="noreferrer" className="rounded-lg border border-slate-200 p-3 text-sm font-semibold text-blue-700 underline dark:border-white/10 dark:text-blue-300">{label} · Buka / Unduh</a>)}</div>
            : <p className="text-sm text-slate-500">Belum ada berkas.</p>}
        </section>
        <section><h3 className="mb-2 text-sm font-bold">Data Personil ({members.length} anggota)</h3>
          {members.length ? <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{members.map((member) => <article key={member.id} className="min-w-0 rounded-lg border border-slate-200 p-2 dark:border-white/10">
            {member.photoUrl && <img src={member.photoUrl} alt={`Foto ${member.name}`} className="mb-2 aspect-square w-full rounded object-cover" loading="lazy" />}
            <strong className="block break-words text-sm">{member.name}</strong><small className="break-all text-slate-500">{member.nisn || "—"} · {member.position || "PASUKAN"} · {member.gender || "—"}</small>
          </article>)}</div> : <p className="text-sm text-slate-500">Belum ada personil.</p>}
        </section>
      </div>
      {(request || onApprove || onReject) && <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-200 p-3 dark:border-white/10">
        <button type="button" className="min-h-10 rounded-lg border border-slate-300 px-4 text-sm dark:border-white/15" onClick={onClose}>Tutup</button>
        {onReject && request?.status === "PENDING" && <button type="button" className="min-h-10 rounded-lg border border-rose-300 px-4 text-sm font-semibold text-rose-700" disabled={busy} onClick={onReject}>Tolak Daftar Ulang</button>}
        {onApprove && request?.status !== "APPROVED" && <button type="button" className="min-h-10 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white" disabled={busy} onClick={onApprove}>Verifikasi Berkas</button>}
      </footer>}
    </section>
  </div></ClientPortal>;
}
