"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Download, FileText, Image, X } from "lucide-react";

const statusLabel = (status) => status === "APPROVED"
  ? "Sudah Terverifikasi"
  : status === "REJECTED" ? "Ditolak" : "Menunggu Verifikasi";

const uploadStatusLabel = (status) => status === "APPROVED"
  ? "Sudah Upload Berkas · Disetujui"
  : status === "REJECTED" ? "Ditolak"
    : status === "PENDING" ? "Menunggu" : "Belum Upload";

const formatDate = (value, withTime = false) => value
  ? new Intl.DateTimeFormat("id-ID", withTime
    ? { dateStyle: "long", timeStyle: "short" }
    : { day: "numeric", month: "long", year: "numeric" }).format(new Date(value))
  : "—";

const isImageUrl = (url) => /\.(jpe?g|png|webp)(?:[?#]|$)/i.test(url || "");

function statusClass(status) {
  return status === "APPROVED"
    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
    : status === "REJECTED"
      ? "border-rose-200 bg-rose-50 text-rose-800"
      : "border-amber-200 bg-amber-50 text-amber-800";
}

function DetailCard({ title, children }) {
  return <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-zinc-900 sm:p-6">
    <h2 className="mb-4 text-base font-bold text-slate-900 dark:text-white sm:text-lg">{title}</h2>
    {children}
  </section>;
}

function DetailRows({ rows }) {
  return <dl className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
    {rows.map(([label, value]) => <div key={label} className="min-w-0 rounded-xl bg-slate-50 p-3 dark:bg-white/5">
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium text-slate-900 dark:text-slate-100 [overflow-wrap:anywhere]">{value || "—"}</dd>
    </div>)}
  </dl>;
}

function SafeImage({ src, alt, className, fallback }) {
  const [failedSrc, setFailedSrc] = useState("");
  if (!src || failedSrc === src) return fallback;
  return <img
    src={src}
    alt={alt}
    className={className}
    loading="lazy"
    decoding="async"
    onError={() => setFailedSrc(src)}
  />;
}

function MediaCard({ label, url, filename, mimeType = "", forceImage = false }) {
  if (!url) return null;
  const image = forceImage || mimeType.startsWith("image/") || isImageUrl(url);
  const pdf = mimeType === "application/pdf" || /\.pdf(?:[?#]|$)/i.test(url);
  return <article className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-white/5">
    {image
      ? <a href={url} target="_blank" rel="noreferrer" className="block bg-slate-100 p-3 dark:bg-black/20">
        <SafeImage src={url} alt={label} className="mx-auto max-h-72 w-full object-contain" fallback={<span className="flex min-h-32 items-center justify-center text-slate-400"><FileText size={38} aria-hidden="true" /></span>} />
      </a>
      : <div className="flex min-h-32 items-center justify-center text-slate-400"><FileText size={38} aria-hidden="true" /></div>}
    <div className="flex min-w-0 items-center justify-between gap-2 p-3">
      <div className="min-w-0"><strong className="block truncate text-sm text-slate-900 dark:text-white">{label}</strong>
        {filename && <small className="block truncate text-xs text-slate-500">{filename}</small>}</div>
      <div className="flex shrink-0 gap-2">
        <a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-white dark:border-white/15 dark:text-slate-100 dark:hover:bg-white/10">
            {image ? <Image size={15} /> : <FileText size={15} />} {pdf ? "Buka Dokumen" : "Buka"}
        </a>
        <a href={url} download={filename || undefined} className="inline-flex min-h-10 items-center justify-center rounded-lg bg-blue-700 px-3 text-white hover:bg-blue-800" aria-label={`Unduh ${label}`}><Download size={16} /></a>
      </div>
    </div>
  </article>;
}

function MemberCard({ member }) {
  const name = member.name || "Nama belum tersedia";
  return <article className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-white/10 dark:bg-zinc-900">
    <div className="flex aspect-[4/3] items-center justify-center overflow-hidden bg-slate-100 dark:bg-white/5">
      <SafeImage src={member.photoUrl} alt={`Foto ${name}`} className="h-full w-full object-cover" fallback={<span className="text-3xl font-bold text-slate-400">{name.trim().charAt(0).toUpperCase() || "?"}</span>} />
    </div>
    <div className="min-w-0 space-y-1.5 p-3">
      <strong className="block break-words text-sm text-slate-900 dark:text-white">{name}</strong>
      <p className="break-all text-xs text-slate-500 dark:text-slate-400">NISN: {member.nisn || "—"}</p>
      <p className="text-xs text-slate-500 dark:text-slate-400">Jenis kelamin: {member.gender || "—"}</p>
      <span className="inline-flex rounded-full bg-blue-50 px-2 py-1 text-[11px] font-bold text-blue-800 dark:bg-blue-400/10 dark:text-blue-200">{member.position || "PASUKAN"}</span>
    </div>
  </article>;
}

async function request(path, options = {}) {
  const response = await fetch(path.startsWith("/api/") ? path : `/api${path}`, {
    credentials: "include",
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers }
  });
  const result = response.headers.get("content-type")?.includes("application/json")
    ? await response.json()
    : null;
  if (!response.ok) throw new Error(result?.error || `Permintaan gagal (HTTP ${response.status}).`);
  return result;
}

export default function RegistrationDetailPage({ registrationId }) {
  const router = useRouter();
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [rejectionOpen, setRejectionOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [whatsappUrl, setWhatsappUrl] = useState("");

  const loadDetails = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setPreview(await request(`/admin/registrations/${encodeURIComponent(registrationId)}/preview`));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Detail pendaftaran tidak dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, [registrationId]);

  useEffect(() => { void loadDetails(); }, [loadDetails]);

  const returnToList = () => {
    const params = new URLSearchParams(window.location.search);
    const returnQuery = params.get("returnQuery");
    const safeParams = new URLSearchParams();
    if (returnQuery) {
      const sourceParams = new URLSearchParams(returnQuery);
      for (const [key, value] of sourceParams) safeParams.append(key, value);
    }
    router.push(`/dashboard${safeParams.size ? `?${safeParams.toString()}` : ""}`);
  };

  const updateReregistration = async (status, reason = "") => {
    setBusy(true);
    setError("");
    setNotice("");
    setWhatsappUrl("");
    try {
      const result = await request(`/admin/registrations/${encodeURIComponent(registrationId)}/re-registration`, {
        method: "PATCH",
        body: JSON.stringify({ status, ...(reason ? { reason } : {}) })
      });
      setNotice(status === "APPROVED" ? "Berkas daftar ulang berhasil diverifikasi." : "Persetujuan dibatalkan. Berkas daftar ulang perlu direvisi.");
      if (status === "REJECTED") setWhatsappUrl(result?.whatsappUrl || "");
      setRejectionOpen(false);
      setRejectionReason("");
      await loadDetails();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Status berkas tidak dapat diperbarui.");
    } finally {
      setBusy(false);
    }
  };

  const registration = preview?.registration || {};
  const event = preview?.event || {};
  const participant = preview?.participant || {};
  const requestData = preview?.reRegistrationRequest;
  const members = preview?.rosterMembers || [];
  const contactMembers = members.filter((member) => ["PELATIH", "MANAJER", "OFFICIAL", "MANAGER", "TRAINER"].includes(String(member.position || "").toUpperCase()));
  const school = participant.institution || registration.teamName || registration.participantName || "Sekolah / tim";
  const teamLogo = requestData?.teamLogoUrl || registration.teamLogoUrl;
  const memberGroups = useMemo(() => {
    const group = (entries) => [
      { title: "Personil", entries: entries.filter((member) => ["KOMANDAN", "DANTON", "PASUKAN"].includes(String(member.position || "PASUKAN").toUpperCase())) },
      { title: "Pelatih & Manajer", entries: entries.filter((member) => !["KOMANDAN", "DANTON", "PASUKAN"].includes(String(member.position || "PASUKAN").toUpperCase())) }
    ];
    return { current: group(members), submitted: group(requestData?.rosterMembers || []) };
  }, [members, requestData?.rosterMembers]);
  const canApprove = !registration.reregisteredAt && requestData?.status !== "APPROVED";
  const canReject = ["PENDING", "APPROVED"].includes(requestData?.status);
  const returnLabel = "Kembali ke Daftar Peserta";

  return <main className="min-h-screen bg-slate-50 px-3 pb-8 pt-4 text-slate-900 dark:bg-slate-950 dark:text-white sm:px-6 sm:pt-6">
    <div className="mx-auto max-w-7xl">
      <button type="button" onClick={returnToList} className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-zinc-900 dark:text-white dark:hover:bg-white/10">
        <ArrowLeft size={17} /> {returnLabel}
      </button>
      {loading && <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 dark:border-white/10 dark:bg-zinc-900 dark:text-slate-300">Memuat detail pendaftaran...</div>}
      {error && !loading && <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-200" role="alert">{error}
        <button type="button" className="ml-3 font-bold underline" onClick={() => void loadDetails()}>Coba lagi</button></div>}
      {!loading && preview && <>
        <header className="mb-5 flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-zinc-900 sm:flex-row sm:items-center sm:p-6">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 dark:bg-white/5">
            <SafeImage src={teamLogo} alt={`Logo ${school}`} className="h-full w-full object-contain" fallback={<span className="text-2xl font-bold text-slate-400">{school.trim().charAt(0).toUpperCase() || "?"}</span>} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">Detail Pendaftaran Tim</p>
            <h1 className="mt-1 break-words text-xl font-bold sm:text-2xl">{school}</h1>
            <p className="mt-1 break-words text-sm text-slate-600 dark:text-slate-300">{registration.teamName || registration.participantName || "—"} · {registration.tierName || "Tingkatan"} · {event.name || "Event"}</p>
          </div>
          <span className="inline-flex w-fit shrink-0 flex-col rounded-xl bg-slate-900 px-4 py-2 text-center text-white dark:bg-blue-700">
            <strong className="text-xl leading-6">{registration.scoringNumber ? String(registration.scoringNumber).padStart(2, "0") : "—"}</strong><small className="text-[10px]">Nomor Tampil</small>
          </span>
        </header>

        {notice && <p className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-200" role="status">{notice}{whatsappUrl && <> <a className="font-bold underline" href={whatsappUrl} target="_blank" rel="noreferrer">Kirim Alasan via WhatsApp</a></>}</p>}
        <div className="space-y-4">
          <DetailCard title="Data Pendaftaran Tim">
            <DetailRows rows={[
              ["Nama Tim", registration.teamName || registration.participantName],
              ["Sekolah", participant.institution],
              ["Kategori / Tingkatan", registration.tierName],
              ["Tanggal Lomba", registration.competitionDate],
              ["Pelatih / Official", registration.coachName || contactMembers.map((member) => member.name).join(", ") || "—"],
              ["Nama Penanggung Jawab", registration.participantName],
              ["Email", participant.email],
              ["WhatsApp", registration.contactWhatsApp || participant.phone],
              ["Status Verifikasi", <span className={`inline-flex rounded-full border px-2 py-1 text-xs font-bold ${statusClass(registration.status)}`}>{statusLabel(registration.status)}</span>],
              ["Status Upload Berkas", uploadStatusLabel(requestData?.status || (registration.reregisteredAt ? "APPROVED" : null))],
              ["Tanggal Mendaftar", formatDate(registration.createdAt, true)]
            ]} />
          </DetailCard>

          <DetailCard title="Berkas Daftar Ulang">
            {teamLogo || requestData?.supportingDocumentUrl || registration.supportingDocumentUrl || registration.paymentProofUrl
              ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <MediaCard label="Logo Tim Daftar Ulang" url={requestData?.teamLogoUrl} mimeType={requestData?.teamLogoMimeType} forceImage />
                <MediaCard label="Logo Tim Pendaftaran" url={registration.teamLogoUrl} mimeType={registration.teamLogoMimeType} forceImage />
                <MediaCard label="Dokumen Pendukung Daftar Ulang" url={requestData?.supportingDocumentUrl} mimeType={requestData?.supportingDocumentMimeType} />
                <MediaCard label="Dokumen Persyaratan Pendaftaran" url={registration.supportingDocumentUrl} mimeType={registration.supportingDocumentMimeType} />
                <MediaCard label="Bukti Pembayaran" url={registration.paymentProofUrl} filename={registration.paymentProofFileName} mimeType={registration.paymentProofMimeType} />
              </div>
              : <p className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500 dark:border-white/15">Belum ada logo tim atau dokumen pendukung yang diunggah.</p>}
          </DetailCard>

          <DetailCard title={`Data Personil & Anggota (${members.length} Anggota)`}>
            {members.length || requestData?.rosterMembers?.length ? <div className="space-y-6">
              {members.length > 0 && <section>
                <h3 className="mb-3 text-sm font-bold text-slate-700 dark:text-slate-200">Personil tersimpan di event ini <span className="font-normal text-slate-500">({members.length})</span></h3>
                <div className="space-y-5">{memberGroups.current.map((group) => group.entries.length > 0 && <section key={`current-${group.title}`}>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">{group.title}</h4>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">{group.entries.map((member) => <MemberCard key={member.id} member={member} />)}</div>
                </section>)}</div>
              </section>}
              {requestData?.rosterMembers?.length > 0 && <section>
                <h3 className="mb-3 text-sm font-bold text-slate-700 dark:text-slate-200">Personil dalam pengajuan daftar ulang <span className="font-normal text-slate-500">({requestData.rosterMembers.length})</span></h3>
                <div className="space-y-5">{memberGroups.submitted.map((group) => group.entries.length > 0 && <section key={`submitted-${group.title}`}>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">{group.title}</h4>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">{group.entries.map((member) => <MemberCard key={member.id} member={member} />)}</div>
                </section>)}</div>
              </section>}
            </div> : <p className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500 dark:border-white/15">Belum ada data anggota pada pendaftaran ini.</p>}
          </DetailCard>

          {requestData?.rejectionReason && <DetailCard title="Alasan Penolakan"><p className="whitespace-pre-wrap text-sm leading-relaxed text-rose-700 dark:text-rose-300">{requestData.rejectionReason}</p></DetailCard>}

          {(canApprove || canReject) && <section className="sticky bottom-3 z-20 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-xl backdrop-blur dark:border-white/10 dark:bg-zinc-900/95 sm:p-4">
            {rejectionOpen && <label className="mb-3 block text-sm font-semibold">Alasan Pembatalan / Kekurangan Persyaratan
              <textarea className="mt-2 min-h-24 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm dark:border-white/15 dark:bg-slate-950" value={rejectionReason} minLength={10} maxLength={1000} onChange={(event) => setRejectionReason(event.target.value)} placeholder="Jelaskan bagian dokumen yang perlu diperbaiki." />
              <small className="mt-1 block text-right text-xs font-normal text-slate-500">Minimal 10 karakter</small>
            </label>}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              {canReject && <button type="button" disabled={busy || (rejectionOpen && rejectionReason.trim().length < 10)} onClick={() => rejectionOpen
                ? void updateReregistration("REJECTED", rejectionReason.trim())
                : setRejectionOpen(true)} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-rose-300 px-4 text-sm font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-400/30 dark:text-rose-200 dark:hover:bg-rose-400/10">
                <X size={17} /> {busy ? "Menyimpan..." : requestData?.status === "APPROVED" ? (rejectionOpen ? "Batalkan Persetujuan & Kirim Alasan" : "Batalkan Persetujuan / Minta Revisi") : "Tolak dengan Alasan"}
              </button>}
              {rejectionOpen && <button type="button" onClick={() => { setRejectionOpen(false); setRejectionReason(""); }} className="min-h-12 rounded-xl border border-slate-300 px-4 text-sm font-semibold dark:border-white/15">Batal</button>}
              {canApprove && <button type="button" disabled={busy} onClick={() => {
                if (window.confirm(`Pastikan semua berkas & personil sudah lengkap. Setujui berkas ${registration.teamName || registration.participantName || "tim ini"}?`)) {
                  void updateReregistration("APPROVED");
                }
              }} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50">
                <Check size={17} /> {busy ? "Menyimpan..." : "Verifikasi Berkas Daftar Ulang"}
              </button>}
            </div>
          </section>}
        </div>
      </>}
    </div>
  </main>;
}
