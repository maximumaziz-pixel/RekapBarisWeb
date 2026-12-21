'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, Search, ShoppingBag, ShoppingCart, Sparkles } from 'lucide-react';
import { adminWhatsAppUrl, catalogInquiryMessage } from '../utils/admin-whatsapp.js';
import ActionButton from '../components/ActionButton.jsx';

async function readApiResponse(response, fallbackMessage) {
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error?.message || data?.error || fallbackMessage);
  }
  return data;
}

export default function MerchandisePage({ adminWhatsAppNumber = '' }) {
  const [search, setSearch] = useState('');
  const [products, setProducts] = useState([]);
  const [catalogEntries, setCatalogEntries] = useState([]);
  const [user, setUser] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [variantId, setVariantId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [processing, setProcessing] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    async function loadPage() {
      try {
        const [authResponse, productsResponse, catalogResponse] = await Promise.all([
          fetch('/api/auth/me', { signal: controller.signal, cache: 'no-store' }),
          fetch('/api/merch', { signal: controller.signal, cache: 'no-store' }),
          fetch('/api/catalog', { signal: controller.signal, cache: 'no-store' }),
        ]);
        if (authResponse.status !== 401) {
          const authData = await readApiResponse(authResponse, 'Status login tidak dapat diperiksa.');
          setUser(authData.user || null);
        }
        const [productsData, catalogData] = await Promise.all([
          readApiResponse(productsResponse, 'Katalog produk tidak dapat dimuat.'),
          readApiResponse(catalogResponse, 'Katalog layanan tidak dapat dimuat.'),
        ]);
        setProducts(productsData.products || []);
        setCatalogEntries(catalogData.entries || []);
        if (authResponse.ok) {
          const ordersResponse = await fetch('/api/merch/orders/mine', {
            signal: controller.signal,
            cache: 'no-store',
          });
          const ordersData = await readApiResponse(ordersResponse, 'Riwayat pre-order tidak dapat dimuat.');
          setOrders(ordersData.orders || []);
        }
      } catch (requestError) {
        if (requestError.name !== 'AbortError') setLoadError(requestError.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadPage();
    return () => controller.abort();
  }, []);

  const filteredProducts = useMemo(() => {
    const query = search.toLowerCase().trim();
    return products.filter((product) => !query || product.name.toLowerCase().includes(query));
  }, [search]);

  async function submitPreOrder() {
    setError('');
    setNotice('');
    if (!user) {
      setError('Masuk ke akun terlebih dahulu untuk mengajukan pre-order.');
      return;
    }
    setProcessing(true);
    try {
      const response = await fetch('/api/merch/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ productId: selected.id, quantity, ...(variantId ? { variantId } : {}) }),
      });
      const result = await readApiResponse(response, 'Permintaan pre-order tidak dapat diproses.');
      setOrders((current) => [result.order, ...current]);
      setSelected(null);
      setNotice('Permintaan pre-order terkirim. Pembayaran tersedia setelah Admin menyetujuinya.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setProcessing(false);
    }
  }

  async function payApprovedOrder(order) {
    setBusyOrderId(order.id);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/payments/merch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          quantity: order.quantity,
          merchOrderId: order.id,
          ...(order.variantId ? { variantId: order.variantId } : {}),
        }),
      });
      const result = await readApiResponse(response, 'Pembayaran pre-order tidak dapat disiapkan.');
      if (typeof result.redirectUrl !== 'string' || !result.redirectUrl) {
        throw new Error('Server tidak mengembalikan tujuan pembayaran.');
      }
      window.location.assign(result.redirectUrl);
    } catch (requestError) {
      setError(requestError.message);
      setBusyOrderId('');
    }
  }
  return (
    <main className="min-h-screen bg-brand-bg pb-24 md:pb-0 public-merch-page">
      <section className="relative overflow-hidden bg-brand-blue !py-8 text-white public-hud-hero md:!py-12 lg:!py-16">
        <div className="bg-batik-pattern absolute inset-0 opacity-20" />
        <div className="relative mx-auto max-w-7xl px-4 md:px-6 lg:px-8">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-gold">Katalog Rekap Baris</p>
          <h1 className="mt-3 max-w-2xl text-2xl font-bold tracking-[-0.02em] font-display sm:text-3xl md:text-4xl lg:text-5xl">Layanan &amp; Produk</h1>
          <p className="mt-4 max-w-xl line-clamp-2 text-white/75">Layanan, paket, dan produk resmi yang dikelola melalui dashboard.</p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 !py-8 md:px-6 md:!py-12 lg:px-8 lg:!py-16">
        {loadError && <p className="rounded-md bg-red-500/10 p-3 text-sm text-red-500" role="alert">{loadError}</p>}
        {error && <p className="mb-4 rounded-md bg-red-500/10 p-3 text-sm text-red-500" role="alert">{error}</p>}
        {notice && <p className="mb-4 rounded-md bg-emerald-500/10 p-3 text-sm text-emerald-700" role="status">{notice}</p>}
        <section className="mb-8 md:mb-10" aria-labelledby="catalog-services-title">
          <h2 id="catalog-services-title" className="mb-4 text-xl font-bold text-brand-text md:mb-5 md:text-2xl lg:text-3xl">Layanan &amp; Paket</h2>
          {catalogEntries.length > 0 ? <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 md:gap-4 lg:grid-cols-3 lg:gap-6">
            {catalogEntries.map((entry) => <article key={entry.id} className="border border-brand-border bg-brand-card p-5 hud-card">
              <div className="flex items-center gap-3">
                {entry.imageUrl ? <img className="h-11 w-11 rounded-lg object-cover" src={entry.imageUrl} alt="" loading="lazy" decoding="async" /> : <Sparkles className="h-6 w-6 text-brand-gold" />}
                <div><small className="text-brand-gold">{entry.category}</small><h3 className="font-bold text-brand-text">{entry.title}</h3></div>
              </div>
              {entry.badge && <span className="mt-3 inline-block rounded-full bg-brand-gold/15 px-3 py-1 text-xs font-bold text-brand-gold">{entry.badge}</span>}
              <p className="mt-3 line-clamp-2 text-sm text-brand-muted">{entry.description}</p>
              {Array.isArray(entry.features) && <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-brand-text">{entry.features.map((feature) => <li key={feature}>{feature}</li>)}</ul>}
              <strong className="mt-4 block text-lg text-brand-gold">{entry.priceText}</strong>
              {entry.priceNote && <small className="mt-1 block text-brand-muted">{entry.priceNote}</small>}
              {adminWhatsAppUrl(adminWhatsAppNumber, catalogInquiryMessage(entry))
                ? <a href={adminWhatsAppUrl(adminWhatsAppNumber, catalogInquiryMessage(entry))} target="_blank" rel="noopener noreferrer" className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-brand-blue px-4 text-sm font-bold text-brand-blue hover:bg-brand-blue/5">
                    <Sparkles className="h-4 w-4" />Pelajari Layanan
                  </a>
                : <button type="button" disabled title="WhatsApp admin belum dikonfigurasi" className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-brand-border px-4 text-sm font-bold text-brand-muted disabled:opacity-60">
                    <Sparkles className="h-4 w-4" />Pelajari Layanan
                  </button>}
            </article>)}
          </div> : loading
            ? <p className="rounded-2xl border border-brand-border bg-brand-card p-4 text-sm text-brand-muted hud-card md:p-5">Memuat layanan katalog...</p>
            : <p className="rounded-2xl border border-brand-border bg-brand-card p-4 text-sm text-brand-muted hud-card md:p-5">{loadError ? 'Layanan katalog belum dapat dimuat. Silakan coba kembali nanti.' : 'Belum ada layanan dan paket yang tersedia.'}</p>}
        </section>
        <h2 className="mb-4 text-xl font-bold text-brand-text md:mb-5 md:text-2xl lg:text-3xl">Produk Fisik</h2>
        <label className="relative block max-w-xl">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-gold" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari produk katalog..." className="hud-input min-h-11 w-full border-brand-border bg-brand-card pl-10 pr-3 text-sm text-brand-text outline-none focus:border-brand-gold" />
        </label>

        {loading ? <p className="mt-6 rounded-2xl border border-brand-border bg-brand-card p-4 text-sm text-brand-muted hud-card md:p-5">Memuat katalog...</p> : <div className="mt-6 grid grid-cols-1 gap-3.5 md:grid-cols-2 md:gap-4 lg:grid-cols-3 lg:gap-6 xl:grid-cols-4">
          {filteredProducts.map((product) => (
            <article key={product.id} className="group overflow-hidden border border-brand-border bg-brand-card hud-card transition duration-200 hover:-translate-y-1 hover:border-brand-gold/70 hover:shadow-gold">
              <div className="relative aspect-square bg-gradient-to-br from-[#071b3d] to-[#174a82]">
                <div className="bg-batik-pattern absolute inset-0 opacity-20" />
                {product.imageUrl ? <img className="absolute inset-0 h-full w-full object-cover" src={product.imageUrl} alt={product.name} loading="lazy" decoding="async" /> : <ShoppingBag className="absolute inset-0 m-auto h-16 w-16 text-white/80 transition-transform duration-200 group-hover:scale-110" />}
              </div>
              <div className="p-5">
                <h2 className="min-h-12 font-bold text-brand-text">{product.name}</h2>
                <p className="mt-2 text-lg font-bold text-brand-gold">Rp{product.price.toLocaleString('id-ID')}</p>
                <p className="mt-1 text-xs text-brand-muted">Sisa stok: <span className="font-bold text-brand-text">{product.stock}</span></p>
                {user
                  ? <ActionButton variant="accent" size="md" type="button" disabled={!(product.variants?.length ? product.variants.some((variant) => variant.stock > 0) : product.stock > 0)} onClick={() => { setSelected(product); setVariantId(product.variants?.find((variant) => variant.stock > 0)?.id || ''); setQuantity(1); setError(''); }} className="mt-4 min-h-11 w-full">
                    <ShoppingCart className="h-4 w-4" />{product.stock || product.variants?.some((variant) => variant.stock > 0) ? 'Ajukan Pre-order' : 'Stok Habis'}
                  </ActionButton>
                  : <Link href="/login" className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-brand-blue px-4 text-sm font-bold text-white public-hud-button hover:brightness-110">
                    <ShoppingCart className="h-4 w-4" />Masuk untuk memesan
                  </Link>}
              </div>
            </article>
          ))}
          {!filteredProducts.length && <p className="rounded-2xl border border-brand-border bg-brand-card p-4 text-sm text-brand-muted hud-card md:col-span-2 md:p-5 lg:col-span-3 xl:col-span-4">{loadError ? 'Produk fisik belum dapat dimuat. Silakan coba kembali nanti.' : search ? 'Tidak ada produk yang cocok dengan pencarian.' : 'Belum ada produk fisik yang tersedia.'}</p>}
        </div>}

        {user && <section className="mt-10 border border-brand-border bg-brand-card p-5 hud-card sm:p-7">
          <h2 className="text-xl font-bold text-brand-text">Pre-order saya</h2>
          <p className="mt-1 text-sm text-brand-muted">Pembayaran dapat dilakukan setelah Admin menyetujui permintaan pre-order.</p>
          {orders.length ? <div className="mt-4 space-y-3">
            {orders.map((order) => <article key={order.id} className="flex flex-col gap-3 border-t border-brand-border pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <strong className="text-brand-text">{order.product?.name || 'Produk'}{order.variant?.size ? ` · ${order.variant.size}` : ''}</strong>
                <p className="text-sm text-brand-muted">{order.quantity} item · Rp{((order.product?.price || 0) * order.quantity).toLocaleString('id-ID')}</p>
                {order.payment && <small className="text-brand-muted">Status pembayaran: {order.payment.status}</small>}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="rounded-full border border-brand-border px-3 py-1 text-xs font-bold text-brand-muted">{order.status.replaceAll('_', ' ')}</span>
                {order.status === 'APPROVED' && <button type="button" disabled={busyOrderId === order.id} onClick={() => void payApprovedOrder(order)} className="min-h-10 rounded-full bg-brand-blue px-4 text-sm font-bold text-white disabled:opacity-60">
                  {busyOrderId === order.id ? 'Menyiapkan pembayaran...' : 'Lanjut Bayar'}
                </button>}
              </div>
            </article>)}
          </div> : <p className="mt-4 text-sm text-brand-muted">Belum ada permintaan pre-order.</p>}
        </section>}
      </section>

      {selected && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/70 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
          <section className="max-h-[92vh] w-full max-w-md overflow-y-auto border border-brand-gold/30 bg-brand-surface p-6 shadow-2xl hud-card" role="dialog" aria-modal="true" aria-labelledby="merch-order-title">
            <p className="text-xs font-bold uppercase text-brand-gold">Pesanan Produk</p>
            <h2 id="merch-order-title" className="mt-1 text-xl font-bold text-brand-text">{selected.name}</h2>
            <p className="mt-1 text-brand-gold">Rp{selected.price.toLocaleString('id-ID')}</p>
            {selected.variants?.length > 0 && <label className="mt-4 block text-sm font-semibold text-brand-text">Ukuran
              <select value={variantId} onChange={(event) => { setVariantId(event.target.value); setQuantity(1); }} className="hud-input mt-2 min-h-11 w-full px-3">
                {selected.variants.map((variant) => <option key={variant.id} value={variant.id} disabled={!variant.stock}>{variant.size}{variant.stock ? ` · stok ${variant.stock}` : ' · habis'}</option>)}
              </select>
            </label>}
            <div className="mt-5 flex items-center justify-between rounded-lg border border-brand-border p-3">
              <span className="text-sm font-semibold text-brand-muted">Jumlah</span>
              <div className="flex items-center gap-3">
                <button type="button" aria-label="Kurangi jumlah" onClick={() => setQuantity((value) => Math.max(1, value - 1))} className="grid h-9 w-9 place-items-center rounded-full border border-brand-border"><Minus className="h-4 w-4" /></button>
                <strong className="min-w-5 text-center text-brand-text">{quantity}</strong>
                <button type="button" aria-label="Tambah jumlah" onClick={() => setQuantity((value) => Math.min(10, variantId ? selected.variants.find((variant) => variant.id === variantId)?.stock || 0 : selected.stock, value + 1))} className="grid h-9 w-9 place-items-center rounded-full border border-brand-border"><Plus className="h-4 w-4" /></button>
              </div>
            </div>
            <p className="mt-4 text-sm text-brand-muted">Permintaan akan ditinjau Admin. Pembayaran baru tersedia setelah pre-order disetujui.</p>
            {error && <p className="mt-3 rounded-md bg-red-500/10 p-3 text-sm text-red-500">{error}</p>}
            <ActionButton variant="accent" size="lg" type="button" disabled={processing || Boolean(selected.variants?.length && !variantId)} onClick={submitPreOrder} className="mt-5 min-h-12 w-full">{processing ? 'Mengirim permintaan...' : 'Ajukan Pre-order'}</ActionButton>
          </section>
        </div>
      )}
    </main>
  );
}
