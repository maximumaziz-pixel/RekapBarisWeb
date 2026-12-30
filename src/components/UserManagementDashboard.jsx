import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Building2, Check, Clock3, Eye, FileText, MessageCircle, ShieldCheck, Trash2, UserCheck, UserPlus, UserRound, Users, X } from "lucide-react";
import IconButton from "./IconButton.jsx";
import ClientPortal from "./ClientPortal.jsx";

const categories = [
  { id: "ADMIN", title: "Akun Admin", roles: ["ADMIN"], icon: ShieldCheck },
  { id: "TEAM", title: "Akun Tim Rekap", roles: ["TEAM", "TIM_REKAP"], icon: Users },
  { id: "PARTICIPANT", title: "Akun Peserta", roles: ["PARTICIPANT", "PESERTA"], icon: UserRound },
  { id: "DEWAN_JURI", title: "Akun Dewan Juri", roles: ["DEWAN_JURI"], icon: ShieldCheck },
  { id: "ORGANIZER", title: "Akun Penyelenggara", roles: ["ORGANIZER", "PENYELENGGARA"], icon: Building2 },
];

const roleLabels = {
  ADMIN: "Admin",
  TEAM: "Tim Rekap",
  TIM_REKAP: "Tim Rekap",
  PARTICIPANT: "Peserta",
  PESERTA: "Peserta",
  DEWAN_JURI: "Dewan Juri",
  ORGANIZER: "Penyelenggara",
  PENYELENGGARA: "Penyelenggara",
};
const deletableAccountRoles = new Set(["PARTICIPANT", "PESERTA", "ORGANIZER", "PENYELENGGARA", "DEWAN_JURI"]);

function accountDocuments(user) {
  if (!Array.isArray(user.documents)) return [];
  return user.documents.filter((document) => document && typeof document.url === "string" && document.url.trim());
}

function DetailField({ label, value }) {
  return <div className="account-detail-field"><span>{label}</span><strong>{value || "Belum diisi"}</strong></div>;
}

export default function UserManagementDashboard({ users = [], metrics = {}, pagination = {}, busyId = "", canDeleteUsers = false, currentUserId = "", onApprove, onReject, onDelete, onCreate, onRefresh, onLoadUsers }) {
  const [view, setView] = useState("all");
  const [category, setCategory] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageUsers, setPageUsers] = useState(users);
  const [pageInfo, setPageInfo] = useState({ page: 1, limit: 100, total: pagination.total ?? users.length, totalPages: pagination.totalPages ?? 1 });
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState("");
  const requestId = useRef(0);
  const [selectedUser, setSelectedUser] = useState(null);
  const [rejectingUser, setRejectingUser] = useState(null);
  const [deletingUser, setDeletingUser] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [actionError, setActionError] = useState("");
  const [notificationWarning, setNotificationWarning] = useState("");
  const [creationNotice, setCreationNotice] = useState("");
  const [accountForm, setAccountForm] = useState({ name: "", email: "", phone: "", role: "PARTICIPANT", institution: "", eventName: "", password: "" });
  const [creating, setCreating] = useState(false);

  const effectiveStatus = view === "verify" ? "PENDING" : statusFilter;
  const totalAccountCount = useMemo(() => Object.values(metrics)
    .reduce((total, item) => total + (Number(item?.total) || 0), 0), [metrics]);
  const pendingAccountCount = useMemo(() => Object.values(metrics)
    .reduce((total, item) => total + (Number(item?.pending) || 0), 0), [metrics]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadCurrentPage = useCallback(async () => {
    if (!onLoadUsers) {
      return;
    }
    const currentRequestId = ++requestId.current;
    setListLoading(true);
    setListError("");
    try {
      const result = await onLoadUsers({
        page,
        limit: pageInfo.limit || 100,
        ...(category ? { role: category } : {}),
        ...(effectiveStatus !== "ALL" ? { status: effectiveStatus } : {}),
        ...(search ? { search } : {}),
      });
      if (currentRequestId !== requestId.current) return;
      const nextPagination = result.pagination || { page, limit: 100, total: result.users?.length || 0, totalPages: 1 };
      if (page > Math.max(1, nextPagination.totalPages) && page > 1) {
        setPage(Math.max(1, nextPagination.totalPages));
        return;
      }
      setPageUsers(Array.isArray(result.users) ? result.users : []);
      setPageInfo(nextPagination);
    } catch (error) {
      if (currentRequestId === requestId.current) {
        setListError(error instanceof Error ? error.message : "Daftar akun tidak dapat dimuat.");
      }
    } finally {
      if (currentRequestId === requestId.current) setListLoading(false);
    }
  }, [category, effectiveStatus, onLoadUsers, page, pageInfo.limit, search]);

  useEffect(() => {
    void loadCurrentPage();
    return () => { requestId.current += 1; };
  }, [loadCurrentPage]);

  const refreshCurrentPage = async () => {
    await onRefresh?.();
    await loadCurrentPage();
  };

  const createAccount = async (event) => {
    event.preventDefault();
    setActionError("");
    setCreationNotice("");
    setCreating(true);
    try {
      await onCreate(accountForm);
      setAccountForm({ name: "", email: "", phone: "", role: "PARTICIPANT", institution: "", eventName: "", password: "" });
      setCategory("");
      setView("all");
      setStatusFilter("ALL");
      setPage(1);
      setCreationNotice("Akun berhasil dibuat. Statusnya mengikuti jenis akun yang dipilih.");
      await refreshCurrentPage();
    } catch (error) {
      setActionError(error.message);
    } finally {
      setCreating(false);
    }
  };

  const runApproval = async () => {
    if (!selectedUser) return;
    setActionError("");
    setNotificationWarning("");
    try {
      await onApprove(selectedUser.id);
      setSelectedUser(null);
      await refreshCurrentPage();
    } catch (error) {
      setActionError(error.message);
    }
  };

  const runRejection = async (event) => {
    event.preventDefault();
    if (!rejectingUser) return;
    setActionError("");
    setNotificationWarning("");
    try {
      const result = await onReject(rejectingUser.id, rejectionReason.trim());
      if (result?.notification?.sent === false) {
        setNotificationWarning(result.notification.message || "Akun ditolak, tetapi pesan WhatsApp belum terkirim.");
      }
      setRejectingUser(null);
      setSelectedUser(null);
      setRejectionReason("");
      await refreshCurrentPage();
    } catch (error) {
      setActionError(error.message);
    }
  };

  const openRejectDialog = () => {
    setActionError("");
    setRejectionReason("");
    setRejectingUser(selectedUser);
  };

  const runDelete = async () => {
    if (!deletingUser) return;
    setActionError("");
    try {
      if (await onDelete(deletingUser)) {
        setDeletingUser(null);
        if (page > 1 && pageUsers.length === 1) setPage((current) => current - 1);
        else await refreshCurrentPage();
      }
    } catch (error) {
      setActionError(error.message);
    }
  };

  return (
    <section className="user-management" aria-labelledby="user-management-title">
      <header className="user-management-heading">
        <div>
          <h2 id="user-management-title">Verifikasi Pengguna</h2>
        </div>
      </header>

      {notificationWarning && <div className="form-alert form-alert-warning" role="status"><AlertCircle size={16} />{notificationWarning}</div>}
      {creationNotice && <div className="form-alert form-alert-success" role="status"><Check size={16} />{creationNotice}</div>}

      <div className="user-management-toolbar">
        <button type="button" className={`user-management-all-card ${view === "all" ? "is-active" : ""}`} onClick={() => { setView("all"); setCategory(""); setStatusFilter("ALL"); setPage(1); setActionError(""); }}>
        <span><Users size={19} /></span><strong>Seluruh akun</strong><small>{totalAccountCount || pageInfo.total} akun terdaftar</small>
        </button>
        <div className="user-management-actions">
          <button type="button" className={`button ${view === "create" ? "button-primary" : "button-outline"}`} onClick={() => { setView("create"); setActionError(""); setCreationNotice(""); }}>
            <UserPlus size={16} /> Buat akun baru
          </button>
          <button type="button" className={`button ${view === "verify" ? "button-primary" : "button-outline"}`} onClick={() => { setView("verify"); setCategory(""); setStatusFilter("PENDING"); setPage(1); setActionError(""); }}>
            <UserCheck size={16} /> Verifikasi akun <span>{pendingAccountCount}</span>
          </button>
        </div>
      </div>

      {view !== "create" && <>
        <div className="user-management-list-controls grid gap-3 md:grid-cols-[minmax(0,1fr)_200px_auto]">
          <label>
            <span className="sr-only">Cari akun</span>
            <input
              type="search"
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
              value={searchInput}
              onChange={(event) => { setSearchInput(event.target.value); setPage(1); }}
              placeholder="Cari nama, email, username, instansi..."
              maxLength={120}
            />
          </label>
          <label>
            <span className="sr-only">Filter status akun</span>
            <select
              value={view === "verify" ? "PENDING" : statusFilter}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
              disabled={view === "verify"}
              onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}
            >
              <option value="ALL">Semua status</option>
              <option value="PENDING">Menunggu verifikasi</option>
              <option value="ACTIVE">Aktif</option>
              <option value="REJECTED">Ditolak</option>
            </select>
          </label>
          <button type="button" className="button button-outline" disabled={listLoading} onClick={refreshCurrentPage}>
            {listLoading ? "Memuat..." : "Muat ulang"}
          </button>
        </div>
        {listError && <div className="form-alert form-alert-error" role="alert">{listError}<button type="button" onClick={() => void loadCurrentPage()}>Coba lagi</button></div>}
        {listLoading && <div className="dashboard-wait" role="status"><span className="loader-orbit" /><span>Memuat daftar akun...</span></div>}
      </>}

      {view === "create" ?       <form className="user-create-form hud-card" onSubmit={createAccount}>
        <div className="user-create-form-heading"><UserPlus size={20} /><div><h3>Buat akun baru</h3><p>Akun Admin dan Tim Rekap tidak dapat dibuat dari formulir ini.</p></div></div>
        <div className="user-create-form-grid">
          <label>Nama lengkap<input required minLength={2} maxLength={120} value={accountForm.name} onChange={(event) => setAccountForm({ ...accountForm, name: event.target.value })} /></label>
          <label>Email<input required type="email" maxLength={254} value={accountForm.email} onChange={(event) => setAccountForm({ ...accountForm, email: event.target.value })} /></label>
          <label>Nomor WhatsApp<input required type="tel" minLength={8} maxLength={30} value={accountForm.phone} onChange={(event) => setAccountForm({ ...accountForm, phone: event.target.value })} /></label>
          <label>Jenis akun<select value={accountForm.role} onChange={(event) => setAccountForm({ ...accountForm, role: event.target.value })}>
            <option value="PARTICIPANT">Peserta</option><option value="ORGANIZER">Penyelenggara</option><option value="DEWAN_JURI">Dewan Juri</option>
          </select></label>
          <label>Asal satuan / instansi<input required minLength={2} maxLength={120} value={accountForm.institution} onChange={(event) => setAccountForm({ ...accountForm, institution: event.target.value })} /></label>
          {accountForm.role === "ORGANIZER" && <label>Nama event<input required minLength={3} maxLength={150} value={accountForm.eventName} onChange={(event) => setAccountForm({ ...accountForm, eventName: event.target.value })} /></label>}
          <label className="user-create-password">Password sementara<input required type="password" minLength={8} autoComplete="new-password" value={accountForm.password} onChange={(event) => setAccountForm({ ...accountForm, password: event.target.value })} /><small>Minimal 8 karakter, mengandung huruf, angka, dan simbol.</small></label>
        </div>
        {actionError && <div className="form-alert form-alert-error" role="alert">{actionError}</div>}
        <div className="user-create-form-actions">
          <button className="button button-outline" type="button" onClick={() => { setView("all"); setActionError(""); }}><Users size={16} /> Kembali ke seluruh akun</button>
          <button className="button button-primary" type="submit" disabled={creating || Boolean(busyId)}><UserPlus size={16} />{creating ? "Membuat akun..." : "Buat akun"}</button>
        </div>
      </form> : <>
      <div className="user-category-grid">
        {categories.map(({ id, title, roles, icon: Icon }) => {
          const value = metrics[id] || { total: 0, pending: 0 };
          return (
            <button
              className={`user-category-card hud-card ${category === id ? "is-selected" : ""}`}
              key={id}
              type="button"
              onClick={() => { setCategory((current) => current === id ? "" : id); setPage(1); }}
              aria-pressed={category === id}
            >
              <span className="user-category-icon"><Icon size={20} /></span>
              <span className="user-category-copy"><strong>{title}</strong><small>{value.total} akun</small></span>
              <span className="user-category-total">{value.total}</span>
              <span className={`user-pending-count ${value.pending ? "has-pending" : ""}`} aria-label={`${value.pending} menunggu verifikasi`}>{value.pending}</span>
              <span className="sr-only">Peran: {roles.map((role) => roleLabels[role]).join(", ")}</span>
            </button>
          );
        })}
      </div>

      <div className="user-management-table-heading">
        <div>
          <span className="eyebrow">{view === "verify" ? "TINJAUAN PENGAJUAN" : "DAFTAR AKUN"}</span>
          <h3>{view === "verify" ? `${categories.find((item) => item.id === category)?.title || "Akun menunggu verifikasi"}` : categories.find((item) => item.id === category)?.title || "Seluruh akun"} <small>({pageInfo.total})</small></h3>
        </div>
        {category && <button className="text-link" type="button" onClick={() => setCategory("")}>{view === "verify" ? "Semua kategori pending" : "Tampilkan semua"}</button>}
      </div>

      <div className="user-management-card-grid">
        {pageUsers.map((user) => (
          <article className="user-account-card hud-card ui-account-row-card" key={user.id}>
            <header className="user-account-card-heading">
              <span className="user-account-avatar"><UserRound size={22} /></span>
              <div><strong>{user.name || "Tanpa nama"}</strong><span>{roleLabels[user.role] || user.role}</span></div>
              <span className={`state-badge state-${String(user.status || "PENDING").toLowerCase()}`}>{user.status || "PENDING"}</span>
            </header>
            <div className="user-account-card-details">
              <span><small>Email</small><strong>{user.email || "Belum diisi"}</strong></span>
              <span><small>WhatsApp</small><strong>{user.phone || "Belum diisi"}</strong></span>
              <span><small>Asal satuan / instansi</small><strong>{user.institution || "Belum diisi"}</strong></span>
              <span className={`verification-label ${user.isVerified ? "is-verified" : "is-unverified"}`}>{user.isVerified ? "Terverifikasi" : "Belum diverifikasi"}</span>
            </div>
            <div className="user-account-card-actions ui-card-actions">
              <IconButton icon={Eye} label={`Cek data ${user.name || user.email || "akun"}`} variant="view" onClick={() => { setSelectedUser(user); setActionError(""); }} />
              {canDeleteUsers && user.id !== currentUserId && deletableAccountRoles.has(user.role) && <IconButton icon={Trash2} label={`Hapus akun ${user.name || user.email || ""}`} variant="danger" disabled={Boolean(busyId)} onClick={() => { setDeletingUser(user); setActionError(""); }} />}
            </div>
          </article>
        ))}
        {!listLoading && !listError && !pageUsers.length && <p className="empty-inline user-account-empty">Belum ada akun dalam kategori ini.</p>}
      </div>
      <nav className="user-management-pagination mt-4 flex flex-wrap items-center justify-between gap-3" aria-label="Pagination daftar akun">
        <span>Halaman {pageInfo.page || page} dari {pageInfo.totalPages || 1} · {pageInfo.total} akun</span>
        <div className="flex gap-2">
          <button type="button" className="button button-outline" disabled={listLoading || page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>Sebelumnya</button>
          <button type="button" className="button button-outline" disabled={listLoading || page >= pageInfo.totalPages} onClick={() => setPage((current) => current + 1)}>Berikutnya</button>
        </div>
      </nav>
      </>}

      {selectedUser && <ClientPortal><div className="account-review-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busyId) setSelectedUser(null); }}>
        <section className="account-review-dialog hud-card" role="dialog" aria-modal="true" aria-labelledby="account-review-title">
          <button type="button" className="modal-close modal-close-button" aria-label="Tutup detail akun" disabled={Boolean(busyId)} onClick={() => setSelectedUser(null)}><X size={18} /></button>
          <span className="eyebrow">PRATINJAU REGISTRASI</span>
          <h3 id="account-review-title">{selectedUser.name || "Detail akun"}</h3>
          <span className={`state-badge state-${String(selectedUser.status || "PENDING").toLowerCase()}`}>{selectedUser.status || "PENDING"}</span>
          <div className="account-detail-grid">
            <DetailField label="Jenis akun" value={roleLabels[selectedUser.role] || selectedUser.role} />
            <DetailField label="Email" value={selectedUser.email} />
            <DetailField label="Nomor WhatsApp" value={selectedUser.phone} />
            <DetailField label="Asal satuan" value={selectedUser.institution} />
            <DetailField label="Nama event" value={selectedUser.eventName} />
            <DetailField label="Tanggal mendaftar" value={selectedUser.createdAt ? new Date(selectedUser.createdAt).toLocaleString("id-ID") : ""} />
            <DetailField label="Status verifikasi" value={selectedUser.isVerified ? "Terverifikasi" : "Belum diverifikasi"} />
            {selectedUser.rejectionReason && <DetailField label="Alasan penolakan terakhir" value={selectedUser.rejectionReason} />}
          </div>
          <div className="account-document-list">
            <div><FileText size={17} /><strong>Berkas registrasi</strong></div>
            {accountDocuments(selectedUser).length ? accountDocuments(selectedUser).map((document, index) => (
              <a href={document.url} target="_blank" rel="noreferrer" key={`${document.type || "document"}-${index}`}>
                <FileText size={15} /><span>{document.label || document.type || `Berkas ${index + 1}`}</span><small>Buka berkas</small>
              </a>
            )) : <p>Berkas KTP, kartu pelajar, atau surat tugas belum tersedia pada data akun ini.</p>}
          </div>
          {actionError && <div className="form-alert form-alert-error" role="alert">{actionError}</div>}
          {selectedUser.status === "PENDING" && !["ADMIN", "TEAM", "TIM_REKAP"].includes(selectedUser.role) && <div className="account-review-actions">
            <button type="button" className="reject-button" disabled={Boolean(busyId)} onClick={openRejectDialog}><X size={15} /> Tolak</button>
            <button type="button" className="approve-button" disabled={Boolean(busyId)} onClick={runApproval}>{busyId ? <Clock3 size={15} /> : <Check size={15} />} Setujui</button>
          </div>}
        </section>
      </div></ClientPortal>}

      {rejectingUser && <ClientPortal><div className="account-review-backdrop account-reject-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busyId) setRejectingUser(null); }}>
        <form className="account-review-dialog account-reject-dialog hud-card" role="dialog" aria-modal="true" aria-labelledby="account-reject-title" onSubmit={runRejection}>
          <button type="button" className="modal-close modal-close-button" aria-label="Tutup alasan penolakan" disabled={Boolean(busyId)} onClick={() => setRejectingUser(null)}><X size={18} /></button>
          <span className="eyebrow">TINDAKAN ADMIN</span>
          <h3 id="account-reject-title">Alasan penolakan</h3>
          <p>Alasan ini disimpan pada akun dan akan dikirim melalui WhatsApp ke {rejectingUser.phone || "nomor yang terdaftar jika tersedia"}.</p>
          <label>Rincian alasan<textarea required minLength={5} maxLength={1000} rows={5} value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} placeholder="Tuliskan alasan yang jelas dan sopan." /></label>
          {actionError && <div className="form-alert form-alert-error" role="alert">{actionError}</div>}
          <div className="account-review-actions">
            <button type="button" className="button button-outline" disabled={Boolean(busyId)} onClick={() => setRejectingUser(null)}>Batal</button>
            <button type="submit" className="reject-button" disabled={Boolean(busyId) || rejectionReason.trim().length < 5}><MessageCircle size={15} />{busyId ? "Mengirim..." : "Tolak & Kirim WA"}</button>
          </div>
        </form>
      </div></ClientPortal>}

      {deletingUser && <ClientPortal><div className="account-review-backdrop account-reject-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busyId) setDeletingUser(null); }}>
        <section className="account-review-dialog account-reject-dialog hud-card" role="dialog" aria-modal="true" aria-labelledby="account-delete-title">
          <button type="button" className="modal-close modal-close-button" aria-label="Tutup konfirmasi penghapusan" disabled={Boolean(busyId)} onClick={() => setDeletingUser(null)}><X size={18} /></button>
          <span className="eyebrow">TINDAKAN SUPER ADMIN</span>
          <h3 id="account-delete-title">Hapus akun?</h3>
          <p>Akun <strong>{deletingUser.name || deletingUser.username || deletingUser.email}</strong> akan dihapus permanen. Tindakan ini tidak dapat dibatalkan. Event yang dimiliki tetap dipertahankan dan dialihkan ke akun Super Admin yang menjalankan tindakan; riwayat transaksi, pendaftaran, dan penilaian tidak dihapus. Penghapusan ditolak jika masih ada penugasan juri, nilai juri, format penilaian, atau pesanan katalog yang terikat.</p>
          {actionError && <div className="form-alert form-alert-error" role="alert">{actionError}</div>}
          <div className="account-review-actions">
            <button type="button" className="button button-outline" disabled={Boolean(busyId)} onClick={() => setDeletingUser(null)}>Batal</button>
            <button type="button" className="delete-account-button" disabled={Boolean(busyId)} onClick={runDelete}><Trash2 size={15} />{busyId ? "Menghapus..." : "Hapus akun"}</button>
          </div>
        </section>
      </div></ClientPortal>}
    </section>
  );
}
