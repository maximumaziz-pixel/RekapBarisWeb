'use client';

import { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, Search, ShoppingBag, ShoppingCart, Sparkles } from 'lucide-react';
import { adminWhatsAppUrl, catalogInquiryMessage } from '../utils/admin-whatsapp.js';

export default function MerchandisePage({ adminWhatsAppNumber = '' }) {
  const [search, setSearch] = useState('');
  const [products, setProducts] = useState([]);
  const [catalogEntries, setCatalogEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [customer, setCustomer] = useState({ name: '', email: '', phone: '' });
  const [error, setError] = useState('');
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([fetch('/api/merch'), fetch('/api/catalog')])
      .then(async ([productsResponse, catalogResponse]) => {
        const [productsData, catalogData] = await Promise.all([productsResponse.json(), catalogResponse.json()]);
        if (!productsResponse.ok || !catalogResponse.ok) {
          throw new Error(productsData.error?.message || catalogData.error?.message || 'Katalog tidak dapat dimuat.');
        }
        if (active) {
          setProducts(productsData.products || []);
          setCatalogEntries(catalogData.entries || []);
        }
      })
      .catch((requestError) => { if (active) setLoadError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const filteredProducts = useMemo(() => {
    const query = search.toLowerCase().trim();
    return products.filter((product) => !query || product.name.toLowerCase().includes(query));
  }, [search]);

  async function buyProduct() {
    setError('');
    if (!customer.name.trim() || !customer.email.trim()) {
      setError('Nama dan email pembeli wajib diisi.');
      return;
    }
    setProcessing(true);
    try {
      const response = await fetch('/api/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'MERCH',
          amount: selected.price * quantity,
          customerName: customer.name,
          customerEmail: customer.email,
          phone: customer.phone,
          itemName: selected.name,
          quantity,
          metadata: { merchandiseId: selected.id },
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message || 'Pesanan tidak dapat diproses.');
      window.location.assign(result.redirectUrl || `/payment/finish?transaction=${result.transactionId}`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setProcessing(false);
    }
  }

  return (
    <main className="min-h-screen bg-brand-bg public-merch-page">
      <section className="relative overflow-hidden bg-brand-blue py-12 text-white public-hud-hero sm:py-16">
        <div className="bg-batik-pattern absolute inset-0 opacity-20" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-gold">Katalog Rekap Baris</p>
          <h1 className="mt-3 text-3xl font-bold font-display sm:text-5xl">Layanan & Produk</h1>
          <p className="mt-4 max-w-xl text-white/75">Layanan, paket, dan produk resmi yang dikelola melalui dashboard.</p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {loadError && <p className="rounded-md bg-red-500/10 p-3 text-sm text-red-500" role="alert">{loadError}</p>}
        {catalogEntries.length > 0 && <div className="mb-10">
          <h2 className="mb-5 text-2xl font-bold text-brand-text">Layanan & Paket</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {catalogEntries.map((entry) => <article key={entry.id} className="border border-brand-border bg-brand-card p-5 hud-card">
              <div className="flex items-center gap-3">
                {entry.imageUrl ? <img className="h-11 w-11 rounded-lg object-cover" src={entry.imageUrl} alt="" loading="lazy" decoding="async" /> : <Sparkles className="h-6 w-6 text-brand-gold" />}
                <div><small className="text-brand-gold">{entry.category}</small><h3 className="font-bold text-brand-text">{entry.title}</h3></div>
              </div>
              {entry.badge && <span className="mt-3 inline-block rounded-full bg-brand-gold/15 px-3 py-1 text-xs font-bold text-brand-gold">{entry.badge}</span>}
              <p className="mt-3 text-sm text-brand-muted">{entry.description}</p>
              {Array.isArray(entry.features) && <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-brand-text">{entry.features.map((feature) => <li key={feature}>{feature}</li>)}</ul>}
              <strong className="mt-4 block text-lg text-brand-gold">{entry.priceText}</strong>
              {entry.priceNote && <small className="mt-1 block text-brand-muted">{entry.priceNote}</small>}
              {adminWhatsAppUrl(adminWhatsAppNumber, catalogInquiryMessage(entry))
                ? <a href={adminWhatsAppUrl(adminWhatsAppNumber, catalogInquiryMessage(entry))} target="_blank" rel="noopener noreferrer" className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-brand-blue px-4 text-sm font-bold text-brand-blue hover:bg-brand-blue/5">
                    <Sparkles className="h-4 w-4" />Pelajari Layanan
                  </a>
                : <button type="button" disabled title="WhatsApp admin belum dikonfigurasi" className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-brand-border px-4 text-sm font-bold text-brand-muted disabled:opacity-60">
                    <Sparkles className="h-4 w-4" />Pelajari Layanan
                  </button>}
            </article>)}
          </div>
        </div>}
        <h2 className="mb-5 text-2xl font-bold text-brand-text">Produk Fisik</h2>
        <label className="relative block max-w-xl">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-gold" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari produk katalog..." className="hud-input min-h-11 w-full border-brand-border bg-brand-card pl-10 pr-3 text-sm text-brand-text outline-none focus:border-brand-gold" />
        </label>

        {loading ? <p className="mt-6 text-sm text-brand-muted">Memuat katalog...</p> : <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
                <button type="button" disabled={!product.stock} onClick={() => { setSelected(product); setQuantity(1); setError(''); }} className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-brand-blue px-4 text-sm font-bold text-white public-hud-button disabled:opacity-50 hover:brightness-110">
                  <ShoppingCart className="h-4 w-4" />{product.stock ? 'Beli Sekarang' : 'Stok Habis'}
                </button>
              </div>
            </article>
          ))}
          {!filteredProducts.length && <p className="text-sm text-brand-muted">Belum ada produk fisik yang cocok.</p>}
        </div>}
      </section>

      {selected && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/70 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
          <section className="max-h-[92vh] w-full max-w-md overflow-y-auto border border-brand-gold/30 bg-brand-surface p-6 shadow-2xl hud-card" role="dialog" aria-modal="true" aria-labelledby="merch-order-title">
            <p className="text-xs font-bold uppercase text-brand-gold">Pesanan Produk</p>
            <h2 id="merch-order-title" className="mt-1 text-xl font-bold text-brand-text">{selected.name}</h2>
            <p className="mt-1 text-brand-gold">Rp{selected.price.toLocaleString('id-ID')}</p>
            <div className="mt-5 flex items-center justify-between rounded-lg border border-brand-border p-3">
              <span className="text-sm font-semibold text-brand-muted">Jumlah</span>
              <div className="flex items-center gap-3">
                <button type="button" aria-label="Kurangi jumlah" onClick={() => setQuantity((value) => Math.max(1, value - 1))} className="grid h-9 w-9 place-items-center rounded-md border border-brand-border"><Minus className="h-4 w-4" /></button>
                <strong className="min-w-5 text-center text-brand-text">{quantity}</strong>
                <button type="button" aria-label="Tambah jumlah" onClick={() => setQuantity((value) => Math.min(selected.stock, value + 1))} className="grid h-9 w-9 place-items-center rounded-md border border-brand-border"><Plus className="h-4 w-4" /></button>
              </div>
            </div>
            <div className="mt-5 space-y-3">
              <input aria-label="Nama pembeli" value={customer.name} onChange={(event) => setCustomer({ ...customer, name: event.target.value })} placeholder="Nama lengkap" className="hud-input min-h-11 w-full px-3 text-sm" />
              <input aria-label="Email pembeli" type="email" value={customer.email} onChange={(event) => setCustomer({ ...customer, email: event.target.value })} placeholder="Email" className="hud-input min-h-11 w-full px-3 text-sm" />
              <input aria-label="Nomor WhatsApp" value={customer.phone} onChange={(event) => setCustomer({ ...customer, phone: event.target.value })} placeholder="No. WhatsApp" className="hud-input min-h-11 w-full px-3 text-sm" />
            </div>
            <div className="mt-5 flex justify-between border-t border-brand-border pt-4"><span className="text-sm text-brand-muted">Total pembayaran</span><strong className="text-brand-gold">Rp{(selected.price * quantity).toLocaleString('id-ID')}</strong></div>
            {error && <p className="mt-3 rounded-md bg-red-500/10 p-3 text-sm text-red-500">{error}</p>}
            <button type="button" disabled={processing} onClick={buyProduct} className="mt-5 min-h-12 w-full rounded-md bg-brand-blue px-4 font-bold text-white public-hud-button disabled:opacity-60">{processing ? 'Menyiapkan pembayaran...' : 'Bayar dengan QRIS'}</button>
          </section>
        </div>
      )}
    </main>
  );
}
