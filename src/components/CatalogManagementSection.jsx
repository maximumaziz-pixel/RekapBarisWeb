import { useState } from "react";
import { ImagePlus, Pencil, Plus, Save, Sparkles, Trash2 } from "lucide-react";
import IconButton from "./IconButton.jsx";
import ToggleSwitch from "./ToggleSwitch.jsx";

const emptyForm = {
  slug: "",
  category: "Layanan Platform",
  title: "",
  description: "",
  featuresText: "",
  priceText: "",
  priceNote: "",
  imageUrl: "",
  icon: "sparkles",
  accent: "blue",
  badge: "",
  sortOrder: "0",
  isActive: true
};

function slugFromTitle(value) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export default function CatalogManagementSection({ entries = [], onRequest, onRefresh }) {
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const edit = (entry) => {
    setEditingId(entry.id);
    setForm({
      slug: entry.slug || "",
      category: entry.category || "Katalog",
      title: entry.title || "",
      description: entry.description || "",
      featuresText: Array.isArray(entry.features) ? entry.features.join("\n") : "",
      priceText: entry.priceText || "",
      priceNote: entry.priceNote || "",
      imageUrl: entry.imageUrl || "",
      icon: entry.icon || "sparkles",
      accent: entry.accent || "blue",
      badge: entry.badge || "",
      sortOrder: String(entry.sortOrder ?? 0),
      isActive: entry.isActive !== false
    });
    setError("");
    setNotice("");
  };

  const reset = () => {
    setEditingId("");
    setForm(emptyForm);
    setError("");
    setNotice("");
  };

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const payload = {
      slug: form.slug || slugFromTitle(form.title),
      category: form.category.trim(),
      title: form.title.trim(),
      description: form.description.trim(),
      features: form.featuresText.split(/\r?\n/).map((feature) => feature.trim()).filter(Boolean),
      priceText: form.priceText.trim(),
      priceNote: form.priceNote.trim(),
      imageUrl: form.imageUrl.trim(),
      icon: form.icon,
      accent: form.accent,
      badge: form.badge.trim(),
      sortOrder: Number(form.sortOrder),
      isActive: form.isActive
    };
    try {
      await onRequest(editingId ? `/admin/catalog/${encodeURIComponent(editingId)}` : "/admin/catalog", {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify(payload)
      });
      await onRefresh();
      setNotice(editingId ? "Kartu katalog berhasil diperbarui." : "Kartu katalog berhasil ditambahkan.");
      setEditingId("");
      setForm(emptyForm);
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (entry) => {
    if (!window.confirm(`Hapus kartu katalog “${entry.title}”?`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await onRequest(`/admin/catalog/${encodeURIComponent(entry.id)}`, { method: "DELETE" });
      await onRefresh();
      if (editingId === entry.id) reset();
      setNotice("Kartu katalog berhasil dihapus.");
    } catch (removeError) {
      setError(removeError.message);
    } finally {
      setBusy(false);
    }
  };

  return <section className="catalog-admin-section">
    <header className="event-management-heading">
      <div><span className="eyebrow">KATALOG PUBLIK</span><h2>Kelola Kartu Katalog</h2><p>Atur detail, harga, dan status layanan atau paket.</p></div>
    </header>
    {(error || notice) && <div className={`form-alert${error ? " form-alert-error" : ""}`} role={error ? "alert" : "status"}>{error || notice}</div>}
    <div className="catalog-admin-grid">
      <form className="dashboard-panel catalog-admin-form" onSubmit={save}>
        <div className="panel-heading"><div><span className="eyebrow">{editingId ? "EDIT KARTU" : "KARTU BARU"}</span><h3>{editingId ? form.title || "Edit katalog" : "Tambah ke katalog"}</h3></div><Sparkles size={18} /></div>
        <label>Kategori / kelompok<input required maxLength="80" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} placeholder="Layanan Platform, Paket Event..." /></label>
        <label>Nama kartu<input required minLength="2" maxLength="120" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value, ...(!editingId && !form.slug ? { slug: slugFromTitle(event.target.value) } : {}) })} /></label>
        <label>Deskripsi<textarea maxLength="2000" rows="3" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
        <label>Poin fitur <textarea maxLength="4800" rows="5" value={form.featuresText} onChange={(event) => setForm({ ...form, featuresText: event.target.value })} placeholder={"Satu fitur per baris"} /><small>Satu poin per baris, maksimal 24 poin.</small></label>
        <div className="catalog-admin-form-row">
          <label>Teks harga<input required maxLength="100" value={form.priceText} onChange={(event) => setForm({ ...form, priceText: event.target.value })} placeholder="Gratis, Rp..., Hubungi Kami" /></label>
          <label>Keterangan harga<input maxLength="300" value={form.priceNote} onChange={(event) => setForm({ ...form, priceNote: event.target.value })} /></label>
        </div>
        <label>URL foto (opsional)<input maxLength="1000" value={form.imageUrl} onChange={(event) => setForm({ ...form, imageUrl: event.target.value })} placeholder="https://... atau /uploads/..." /><small>Gunakan URL HTTPS atau berkas unggahan yang sudah tersedia.</small></label>
        <div className="catalog-admin-form-row">
          <label>Ikon<select value={form.icon} onChange={(event) => setForm({ ...form, icon: event.target.value })}><option value="sparkles">Kilau</option><option value="clipboard-list">Rekap nilai</option><option value="credit-card">Pembayaran</option><option value="ticket-check">Tiket</option><option value="vote">Voting</option></select></label>
          <label>Warna aksen<select value={form.accent} onChange={(event) => setForm({ ...form, accent: event.target.value })}><option value="blue">Royal blue</option><option value="gold">Gold</option><option value="cyan">Cyan</option><option value="purple">Ungu</option><option value="green">Hijau</option></select></label>
        </div>
        <div className="catalog-admin-form-row">
          <label>Badge<input maxLength="80" value={form.badge} onChange={(event) => setForm({ ...form, badge: event.target.value })} placeholder="Paling Populer" /></label>
          <label>Urutan tampil<input type="number" min="0" max="100000" value={form.sortOrder} onChange={(event) => setForm({ ...form, sortOrder: event.target.value })} /></label>
        </div>
        <ToggleSwitch className="catalog-admin-active" checked={form.isActive} disabled={busy} label="Tampilkan pada katalog publik dan beranda" onChange={(isActive) => setForm({ ...form, isActive })} />
        <div className="catalog-admin-actions">
          <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Menyimpan..." : editingId ? "Simpan Perubahan" : "Tambah Kartu"} <Save size={15} /></button>
          {editingId && <button className="button button-outline" type="button" disabled={busy} onClick={reset}>Batal</button>}
        </div>
      </form>

      <article className="dashboard-panel catalog-admin-list">
        <div className="panel-heading"><div><span className="eyebrow">KARTU TERSIMPAN</span><h3>{entries.length} item katalog</h3></div><ImagePlus size={18} /></div>
        {entries.length ? <div className="catalog-admin-items">{entries.map((entry) => <div className="catalog-admin-item" key={entry.id}>
          <div className="catalog-admin-item-icon">{entry.imageUrl ? <img src={entry.imageUrl} alt="" loading="lazy" decoding="async" /> : <Sparkles size={18} />}</div>
          <div className="catalog-admin-item-copy"><strong>{entry.title}</strong><span>{entry.category} · {entry.priceText}</span><small>{entry.isActive ? "Aktif di katalog publik" : "Nonaktif"}</small></div>
          <div className="catalog-admin-item-actions ui-card-actions">
            <IconButton icon={Pencil} label={`Edit ${entry.title}`} variant="edit" disabled={busy} onClick={() => edit(entry)} />
            <IconButton icon={Trash2} label={`Hapus ${entry.title}`} variant="danger" disabled={busy} onClick={() => remove(entry)} />
          </div>
        </div>)}</div> : <p className="empty-inline">Belum ada kartu katalog.</p>}
        <button className="button button-outline button-small" type="button" disabled={busy} onClick={reset}><Plus size={14} /> Kartu baru</button>
      </article>
    </div>
  </section>;
}
