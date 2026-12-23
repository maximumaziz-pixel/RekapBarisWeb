import { useEffect, useState } from "react";
import { ImagePlus, Package, PackageCheck, RefreshCw, Save, ShoppingBag, X } from "lucide-react";
import { startVisiblePolling } from "../utils/visible-polling.js";
import IconButton from "./IconButton.jsx";

export default function MerchandiseAdminSection({
  products = [],
  orders = [],
  productForm,
  setProductForm,
  setProductImageFile,
  onProductCreate,
  onProductUpdate,
  onVariantUpdate,
  busyId,
  onOrderStatus,
  onRefreshOrders
}) {
  const [orderError, setOrderError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(new Date());
  const [stockDrafts, setStockDrafts] = useState({});
  const [variantDrafts, setVariantDrafts] = useState({});

  useEffect(() => {
    const refresh = async () => {
      try {
        await onRefreshOrders();
        setLastUpdated(new Date());
        setOrderError("");
      } catch (error) {
        setOrderError(error.message);
      }
    };
    return startVisiblePolling({
      documentRef: document,
      windowRef: window,
      intervalMs: 15000,
      task: refresh,
    });
  }, [onRefreshOrders]);

  const pendingOrders = orders.filter((order) => order.status === "PENDING");
  const totalStock = products.reduce((sum, product) => sum + (product.stock || 0), 0);

  return <section className="merch-admin-section">
    <header className="event-management-heading"><div><span className="eyebrow">PRODUK KATALOG & PRE-ORDER</span><h2>Produk Fisik Katalog</h2><p>Kelola produk, stok, dan persetujuan pre-order.</p></div></header>
    <div className="merch-admin-grid">
      <article className="dashboard-panel merch-admin-create hud-card">
        <div className="panel-heading"><div><span className="eyebrow">KATALOG PRODUK</span><h3>Tambah Produk</h3></div><ShoppingBag size={18} /></div>
        <form className="product-form merch-admin-form" onSubmit={onProductCreate}>
          <label>Foto produk<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setProductImageFile(event.target.files?.[0] || null)} /><small>JPEG, PNG, atau WebP; maksimal 5 MB.</small></label>
          <label>Nama produk<input required minLength="2" maxLength="120" value={productForm.name} onChange={(event) => setProductForm({ ...productForm, name: event.target.value })} /></label>
          <label>Harga (IDR)<input required type="number" min="1" max="100000000" value={productForm.price} onChange={(event) => setProductForm({ ...productForm, price: event.target.value })} /></label>
          <label>Sisa stok awal<input required type="number" min="0" max="100000" value={productForm.stock} onChange={(event) => setProductForm({ ...productForm, stock: event.target.value })} /></label>
          <label>Varian ukuran & stok<input value={productForm.variants} onChange={(event) => setProductForm({ ...productForm, variants: event.target.value })} placeholder="S:10, M:8, L:5" /><small>Opsional, format ukuran:stok dipisahkan koma.</small></label>
          <label className="form-wide">Deskripsi<textarea maxLength="2000" rows="3" value={productForm.description} onChange={(event) => setProductForm({ ...productForm, description: event.target.value })} /></label>
          <button className="button button-primary form-wide" type="submit" disabled={busyId === "product-create"}>{busyId === "product-create" ? "Menyimpan..." : "Tambah Produk"} <ImagePlus size={15} /></button>
        </form>
      </article>

      <article className="dashboard-panel merch-stock-card hud-card">
        <div className="panel-heading"><div><span className="eyebrow">INVENTARIS</span><h3>Sisa Stok</h3></div><span className="merch-stock-total"><Package size={16} />{totalStock}</span></div>
        <p className="merch-stock-updated"><RefreshCw size={12} /> Diperbarui {lastUpdated.toLocaleTimeString("id-ID")}; sinkronisasi otomatis tiap 15 detik.</p>
        {products.length ? <div className="merch-stock-list">{products.map((product) => <div className="merch-stock-item" key={product.id}>
          {product.imageUrl ? <img src={product.imageUrl} alt="" decoding="async" loading="lazy" /> : <span className="merch-stock-placeholder"><ShoppingBag size={16} /></span>}
          <div className="merch-stock-product"><strong>{product.name}</strong><small>{product.variants?.length ? `${product.variants.length} varian` : "Satu ukuran"}</small></div>
          <strong className={product.stock <= 5 ? "stock-low" : ""}>{product.stock} unit</strong>
        </div>)}</div> : <div className="event-empty-state"><Package size={22} /><p>Produk belum ditambahkan.</p></div>}
      </article>
    </div>

    <article className="dashboard-panel merch-inventory-detail hud-card">
      <div className="panel-heading"><div><span className="eyebrow">KONTROL STOK</span><h3>Kelola Sisa Stok</h3></div></div>
      {products.length ? products.map((product) => <div className="merch-inventory-row" key={product.id}>
        <div className="merch-inventory-title"><strong>{product.name}</strong><span>{product.active ? "Aktif" : "Nonaktif"}</span></div>
        <form className="merch-stock-edit" onSubmit={(event) => { event.preventDefault(); onProductUpdate(product.id, { stock: Number(stockDrafts[product.id] ?? product.stock) }); }}>
          <label>Stok total<input type="number" min="0" max="100000" value={stockDrafts[product.id] ?? product.stock} onChange={(event) => setStockDrafts({ ...stockDrafts, [product.id]: event.target.value })} /></label>
          <div className="ui-card-actions"><IconButton icon={Save} label={`Simpan stok ${product.name}`} variant="approve" type="submit" disabled={busyId === `product-${product.id}`} /></div>
        </form>
        {product.variants?.map((variant) => <form className="merch-variant-edit" key={variant.id} onSubmit={(event) => { event.preventDefault(); onVariantUpdate(variant.id, Number(variantDrafts[variant.id] ?? variant.stock)); }}>
          <span>Varian {variant.size}</span><input aria-label={`Stok ${variant.size}`} type="number" min="0" max="100000" value={variantDrafts[variant.id] ?? variant.stock} onChange={(event) => setVariantDrafts({ ...variantDrafts, [variant.id]: event.target.value })} /><div className="ui-card-actions"><IconButton icon={Save} label={`Simpan stok varian ${variant.size} ${product.name}`} variant="approve" type="submit" disabled={busyId === `variant-${variant.id}`} /></div>
        </form>)}
      </div>) : <p className="empty-inline">Belum ada stok untuk dikelola.</p>}
    </article>

    <article className="dashboard-panel merch-orders-card hud-card">
      <div className="panel-heading"><div><span className="eyebrow">PERSETUJUAN PEMESANAN</span><h3>Data Pemesan & PO Approval <small>({pendingOrders.length} menunggu)</small></h3></div><span className="merch-po-count">{pendingOrders.length}</span></div>
      {orderError && <div className="form-alert form-alert-error" role="alert">{orderError}</div>}
      {orders.length ? <div className="merch-orders-table-wrap"><table className="merch-orders-table"><thead><tr><th>Pemesan</th><th>Produk</th><th>Jumlah</th><th>Status PO</th><th>Tanggal</th><th>Aksi</th></tr></thead><tbody>
        {orders.map((order) => <tr key={order.id}>
          <td><strong>{order.user?.name || "Pembeli"}</strong><small>{order.user?.email || order.user?.phone || "Kontak tidak tersedia"}</small></td>
          <td><strong>{order.product?.name || "Produk"}</strong><small>{order.variant?.size ? `Varian ${order.variant.size}` : "Tanpa varian"}</small></td>
          <td>{order.quantity}</td>
          <td><span className={`state-badge state-${order.status.toLowerCase()}`}>{order.status.replaceAll("_", " ")}</span></td>
          <td>{new Date(order.createdAt).toLocaleDateString("id-ID")}</td>
          <td>{order.status === "PENDING" ? <div className="ui-card-actions"><IconButton icon={PackageCheck} label={`Setujui pre-order ${order.product?.name || "produk"}`} variant="approve" disabled={busyId === order.id} onClick={() => onOrderStatus(order.id, "APPROVED")} /><IconButton icon={X} label={`Tolak pre-order ${order.product?.name || "produk"}`} variant="danger" disabled={busyId === order.id} onClick={() => onOrderStatus(order.id, "REJECTED")} /></div> : <span className="empty-inline">{order.payment?.status || "—"}</span>}</td>
        </tr>)}
      </tbody></table></div> : <div className="event-empty-state"><ShoppingBag size={22} /><p>Belum ada pesanan PO masuk.</p></div>}
    </article>
  </section>;
}
