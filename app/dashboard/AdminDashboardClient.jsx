'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { io } from 'socket.io-client';
import ProfileSettingsModal from '../../src/components/ProfileSettingsModal.jsx';
import { compressImageFile } from '../../src/utils/compress-image.js';
import { isValidDateDdMmYyyy } from '../../src/utils/eventDates.js';
import AdminDashboardShell from './AdminDashboardShell.jsx';
import AdminEventSummaryPanel from './AdminEventSummaryPanel.jsx';
import { resolveAdminMenuSelection, resolveAdminSection } from '../../src/config/adminMenu.js';

const DashboardPage = dynamic(
  () => import('../../src/AppShared.jsx').then((module) => module.DashboardPage),
  { ssr: false, loading: () => <main className="min-h-screen bg-brand-bg p-8 text-brand-muted">Memuat dashboard...</main> },
);

const emptyEventForm = {
  name: '',
  category: '',
  institution: '',
  contactPersonName: '',
  contactPersonPhone: '',
  bankName: '',
  bankAccountNumber: '',
  description: '',
  posterFile: null,
  location: '',
  quota: '',
  rulesUrl: '',
  tiers: [{ id: 'tier-1', name: 'Tingkat 1', registrationFee: 0, competitionDate: '', system: 'REGULAR', maxPerformanceTime: '' }],
};

const emptyProductForm = { name: '', description: '', imageUrl: '', price: '', stock: '', variants: '' };
const emptyStaffData = { users: [], userMetrics: {}, events: [], payments: [], products: [], merchOrders: [], catalogEntries: [] };
const staffRequests = [
  ['summary', '/admin/summary', 'summary'],
  ['userMetrics', '/admin/users/metrics', 'metrics'],
  ['events', '/admin/events', 'events'],
  ['payments', '/admin/payments', 'payments'],
  ['products', '/admin/products', 'products'],
  ['merchOrders', '/admin/merch/orders', 'orders'],
  ['catalogEntries', '/admin/catalog', 'entries'],
];
const summaryFields = [
  'users',
  'pendingUsers',
  'events',
  'pendingEvents',
  'settledPayments',
  'revenue',
  'votingVotes',
  'ticketSales',
  'merchRevenue',
  'merchProducts',
];

function selectionFromLocation(role) {
  const params = new URLSearchParams(window.location.search);
  return resolveAdminMenuSelection(params.get('menu'), params.get('tab'), role);
}

function writeAdminSelection(selection, method = 'pushState', clearResultTab = false) {
  const params = new URLSearchParams(window.location.search);
  params.set('menu', selection.menuId);
  params.set('tab', selection.tabId);
  if (clearResultTab) params.delete('resultTab');
  const query = params.toString();
  window.history[method](null, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
}

async function request(path, options = {}) {
  const normalizedPath = path.startsWith('/api/') ? path : `/api${path}`;
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = new Headers(options.headers || {});
  if (!isFormData && options.body && !(options.body instanceof Blob) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(normalizedPath, {
    credentials: 'include',
    ...options,
    headers,
  });
  const contentType = response.headers.get('content-type') || '';
  const result = response.status === 204 || !contentType.includes('application/json')
    ? null
    : await response.json();
  if (!response.ok) {
    throw new Error(result?.error || `Permintaan gagal (HTTP ${response.status}).`);
  }
  if (response.status !== 204 && !contentType.includes('application/json')) {
    throw new Error('Server mengembalikan respons yang tidak valid.');
  }
  return result;
}

function eventPayload(form) {
  if (form.tiers.some((tier) => !isValidDateDdMmYyyy(tier.competitionDate))) {
    throw new Error('Tanggal Perlombaan setiap tingkatan wajib menggunakan format dd-mm-yyyy.');
  }
  const { posterFile, receiptStampFile, receiptSignatureFile, ...fields } = form;
  delete fields.posterUrl;
  delete fields.receiptStampUrl;
  delete fields.receiptSignatureUrl;
  return {
    ...fields,
    quota: form.quota === '' ? null : Number(form.quota),
    tiers: form.tiers.map((tier) => ({
      ...tier,
      registrationFee: tier.registrationFee === '' ? 0 : Number(tier.registrationFee),
    })),
  };
}

export default function AdminDashboardClient() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const userRoleRef = useRef(null);
  const [summary, setSummary] = useState(null);
  const [manualPendingCount, setManualPendingCount] = useState(0);
  const [data, setData] = useState(emptyStaffData);
  const [userPagination, setUserPagination] = useState({ page: 1, limit: 100, total: 0, totalPages: 0 });
  const userQueryRef = useRef({ page: 1, limit: 100 });
  const userRequestId = useRef(0);
  const [section, setSection] = useState('overview');
  const [selectionReady, setSelectionReady] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);
  const [productForm, setProductForm] = useState(emptyProductForm);
  const [productImageFile, setProductImageFile] = useState(null);
  const [eventForm, setEventForm] = useState(emptyEventForm);

  const loadUsers = useCallback(async (filters = userQueryRef.current) => {
    const query = { page: 1, limit: 100, ...filters };
    userQueryRef.current = query;
    const requestId = ++userRequestId.current;
    const params = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
    });
    const result = await request(`/admin/users?${params}`);
    const response = {
      users: Array.isArray(result?.users) ? result.users : [],
      pagination: result?.pagination || { page: query.page, limit: query.limit, total: result?.users?.length || 0, totalPages: 1 },
    };
    if (requestId === userRequestId.current) {
      setData((current) => ({ ...current, users: response.users }));
      setUserPagination(response.pagination);
    }
    return response;
  }, []);

  const refreshDashboard = useCallback(async () => {
    const requests = staffRequests.filter(([name]) => name !== 'payments' || userRoleRef.current === 'ADMIN');
    const results = await Promise.allSettled(requests.map(([, path]) => request(path)));
    const nextData = {};
    const failed = [];
    results.forEach((result, index) => {
      const [name, , key] = requests[index];
      if (result.status === 'fulfilled') {
        if (name === 'summary') {
          const value = result.value?.summary;
          if (value && typeof value === 'object' && summaryFields.every((field) => Number.isFinite(value[field]))) {
            setSummary(value);
          } else {
            failed.push(name);
          }
        } else nextData[name] = Array.isArray(result.value?.[key]) ? result.value[key] : result.value?.[key] || {};
      } else {
        failed.push(name);
      }
    });
    try {
      await loadUsers();
    } catch {
      failed.push('users');
    }
    if (Object.keys(nextData).length) setData((current) => ({ ...current, ...nextData }));
    if (failed.length) {
      const message = `Sebagian data dashboard belum dapat dimuat: ${failed.join(', ')}.`;
      setError(message);
      throw new Error(message);
    }
    setError('');
  }, [loadUsers]);

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      try {
        const result = await request('/auth/me');
        if (!active) return;
        userRoleRef.current = result.user.role;
        setUser(result.user);
        await refreshDashboard();
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Dashboard tidak dapat dimuat.');
      }
    };
    initialize();
    return () => { active = false; };
  }, [refreshDashboard]);

  useEffect(() => {
    if (!user?.role) return undefined;
    const applyLocation = () => {
      const selection = selectionFromLocation(user.role);
      setSection(selection.section);
      const params = new URLSearchParams(window.location.search);
      if (params.get('menu') !== selection.menuId || params.get('tab') !== selection.tabId) {
        writeAdminSelection(selection, 'replaceState');
      }
      setSelectionReady(true);
    };
    applyLocation();
    window.addEventListener('popstate', applyLocation);
    return () => window.removeEventListener('popstate', applyLocation);
  }, [user?.role]);

  useEffect(() => {
    if (!['ADMIN', 'TEAM', 'TIM_REKAP'].includes(user?.role)) return undefined;
    let active = true;
    let refreshTimer;
    const refreshCount = () => request('/admin/voting/manual-payments?type=ALL&status=PENDING&page=1&pageSize=1')
      .then((result) => {
        if (active) setManualPendingCount(result.overallStatusSummary?.pending ?? result.statusSummary?.pending ?? 0);
      })
      .catch((loadError) => console.warn('Jumlah transaksi QRIS Manual menunggu gagal dimuat:', loadError.message));
    const socket = io();
    socket.on('connect', () => socket.emit('manual-payments:subscribe'));
    socket.on('manual-payment:created', () => {
      if (refreshTimer) return;
      refreshTimer = window.setTimeout(() => {
        refreshTimer = null;
        void refreshCount();
      }, 400);
    });
    void refreshCount();
    return () => {
      active = false;
      socket.disconnect();
      if (refreshTimer) window.clearTimeout(refreshTimer);
    };
  }, [user?.role]);

  const send = async (path, options) => request(path, options);
  const loadEventSummary = useCallback((eventId) => (
    request(`/admin/events/${encodeURIComponent(eventId)}/summary`, { cache: 'no-store' })
  ), []);
  const refreshMerchOrders = useCallback(async () => {
    const [orderResult, productResult] = await Promise.all([
      request('/admin/merch/orders'),
      request('/admin/products'),
    ]);
    setData((current) => ({ ...current, merchOrders: orderResult.orders, products: productResult.products }));
    return orderResult.orders;
  }, []);
  const refreshCatalog = useCallback(async () => {
    await refreshDashboard();
  }, [refreshDashboard]);

  const uploadPoster = async (eventId, file) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      throw new Error('Poster harus JPEG, PNG, atau WebP.');
    }
    const compressed = await compressImageFile(file);
    if (compressed.size > 5 * 1024 * 1024) throw new Error('Ukuran poster maksimal 5 MB.');
    await request(`/events/${encodeURIComponent(eventId)}/poster`, {
      method: 'PUT',
      headers: { 'Content-Type': compressed.type },
      body: compressed,
    });
  };

  const createEvent = async (event) => {
    event.preventDefault();
    setBusyId('event-create');
    setError('');
    try {
      const payload = eventPayload(eventForm);
      const result = await request('/events', { method: 'POST', body: JSON.stringify(payload) });
      if (eventForm.posterFile) {
        try {
          await uploadPoster(result.event.id, eventForm.posterFile);
        } catch (uploadError) {
          setNotice(`Event tersimpan, tetapi poster gagal diunggah: ${uploadError.message}`);
        }
      }
      setEventForm(emptyEventForm);
      await refreshDashboard();
      setNotice((current) => current || 'Event berhasil diajukan.');
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Event tidak dapat disimpan.');
    } finally {
      setBusyId('');
    }
  };

  const updateEvent = async (eventId) => {
    setBusyId(`event-update-${eventId}`);
    setError('');
    try {
      const payload = eventPayload(eventForm);
      const result = await request(`/events/${encodeURIComponent(eventId)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      if (eventForm.posterFile) await uploadPoster(eventId, eventForm.posterFile);
      const { receiptStampFile, receiptSignatureFile } = eventForm;
      if (receiptStampFile || receiptSignatureFile) {
        const assets = new FormData();
        if (receiptStampFile) assets.append('stamp', receiptStampFile);
        if (receiptSignatureFile) assets.append('signature', receiptSignatureFile);
        await request(`/organizer/events/${encodeURIComponent(eventId)}/receipt-assets`, {
          method: 'POST',
          body: assets,
        });
      }
      await refreshDashboard();
      setNotice('Perubahan event berhasil disimpan.');
      return result;
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Event tidak dapat diperbarui.');
      throw actionError;
    } finally {
      setBusyId('');
    }
  };

  const createProduct = async (event) => {
    event.preventDefault();
    setBusyId('product-create');
    setError('');
    try {
      let imageUrl = productForm.imageUrl;
      if (productImageFile) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(productImageFile.type)) {
          throw new Error('Foto produk harus JPEG, PNG, atau WebP.');
        }
        const uploaded = await request('/admin/products/image', {
          method: 'POST',
          headers: { 'Content-Type': productImageFile.type },
          body: productImageFile,
        });
        imageUrl = uploaded.imageUrl;
      }
      const variants = productForm.variants.split(',').filter(Boolean).map((item) => {
        const [size, stock] = item.split(':');
        return { size: size.trim(), stock: Number(stock) };
      });
      await request('/admin/products', {
        method: 'POST',
        body: JSON.stringify({
          ...productForm,
          imageUrl,
          price: Number(productForm.price),
          stock: Number(productForm.stock),
          variants,
        }),
      });
      setProductForm(emptyProductForm);
      setProductImageFile(null);
      await refreshDashboard();
      setNotice('Produk katalog ditambahkan.');
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Produk tidak dapat dibuat.');
    } finally {
      setBusyId('');
    }
  };

  const withRefresh = async (operation, successMessage) => {
    setError('');
    try {
      const result = await operation();
      await refreshDashboard();
      if (successMessage) setNotice(successMessage);
      return result;
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Permintaan tidak dapat diproses.');
      throw actionError;
    }
  };

  const updateUserStatus = async (id, status, reason = '') => withRefresh(
    () => request(`/admin/users/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, ...(reason ? { reason } : {}) }),
    }),
    'Perubahan status akun berhasil disimpan.',
  );
  const updateEventStatus = async (id, status) => withRefresh(
    () => request(`/admin/events/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    'Perubahan status event berhasil disimpan.',
  );
  const updateProduct = async (id, changes) => withRefresh(
    () => request(`/admin/products/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(changes) }),
    'Stok katalog berhasil diperbarui.',
  );
  const updateVariant = async (id, stock) => withRefresh(
    () => request(`/admin/product-variants/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ stock }) }),
    'Stok varian katalog berhasil diperbarui.',
  );
  const updateOrder = async (id, status) => withRefresh(
    () => request(`/admin/merch/orders/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    status === 'APPROVED' ? 'PO disetujui. Pemesan sekarang dapat melanjutkan pembayaran.' : 'Permintaan PO ditolak.',
  );
  const deleteUser = async (account) => withRefresh(
    () => request(`/admin/users/${encodeURIComponent(account.id)}`, { method: 'DELETE' }),
    'Akun berhasil dihapus.',
  );

  const logout = async () => {
    setError('');
    try {
      await request('/auth/logout', { method: 'POST' });
      router.replace('/login');
      router.refresh();
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : 'Logout tidak dapat diproses.');
    }
  };

  const retryDashboard = async () => {
    setError('');
    try {
      const result = await request('/auth/me');
      userRoleRef.current = result.user.role;
      setUser(result.user);
      await refreshDashboard();
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Dashboard tidak dapat dimuat.');
    }
  };

  const onRequest = (path, options) => {
    const accountPath = path === '/profile' || path === '/profile/photo';
    const resolved = accountPath ? `/account${path}` : path;
    return send(resolved, options);
  };

  const selectAdminMenu = (menuId, tabId) => {
    const selection = resolveAdminMenuSelection(menuId, tabId, user?.role);
    setSection(selection.section);
    if (selectionReady) writeAdminSelection(selection, 'pushState', true);
  };
  const selectAdminSection = (sectionId) => {
    const selection = resolveAdminSection(sectionId, user?.role);
    setSection(selection.section);
    if (selectionReady) writeAdminSelection(selection, 'pushState', true);
  };

  if (error && !user) return <main className="min-h-screen bg-brand-bg p-8 text-brand-text"><p role="alert">{error}</p><button className="button button-primary mt-4" type="button" onClick={retryDashboard}>Coba lagi</button><a className="ml-4" href="/login">Kembali ke login</a></main>;
  if (user && !summary && error) return <main className="min-h-screen bg-brand-bg p-8 text-brand-text"><p role="alert">{error}</p><button className="button button-primary mt-4" type="button" onClick={retryDashboard}>Coba lagi</button></main>;
  if (!user || !summary) return <main className="dashboard-wait min-h-screen bg-brand-bg p-8 text-brand-muted" role="status"><span className="loader-orbit" />Memuat dashboard...</main>;

  return <>
    {error && <div className="toast toast-error" role="alert">{error}<button type="button" onClick={retryDashboard}>Coba lagi</button><button type="button" onClick={() => setError('')}>Tutup</button></div>}
    {notice && <div className="toast toast-success" role="status">{notice}<button type="button" onClick={() => setNotice('')}>Tutup</button></div>}
    <div className="contents [&_.dashboard-content]:!border-0 [&_.dashboard-content]:!bg-transparent [&_.dashboard-content]:!p-0 [&_.dashboard-content]:!shadow-none [&_.dashboard-welcome]:mb-5 [&_.dashboard-welcome]:flex-wrap [&_.dashboard-welcome]:gap-3 [&_.dashboard-metric-grid]:grid-cols-2 [&_.dashboard-metric-grid]:gap-3 [&_.dashboard-metric-grid]:md:grid-cols-2 [&_.dashboard-metric-grid]:md:gap-4 [&_.dashboard-metric-grid]:lg:grid-cols-4 [&_.dashboard-metric-grid]:lg:gap-6 [&_.dashboard-metric-grid_.metric-card]:rounded-none [&_.dashboard-metric-grid_.metric-card]:border [&_.dashboard-metric-grid_.metric-card]:border-slate-200/80 [&_.dashboard-metric-grid_.metric-card]:p-4 [&_.dashboard-metric-grid_.metric-card]:dark:border-white/10 [&_.dashboard-metric-grid_.metric-card]:md:p-5 [&_.dashboard-metric-grid_.metric-card]:lg:p-6">
      {section === 'overview' || section === 'event-summary' ? (
        <AdminDashboardShell
          user={user}
          summary={summary}
          manualPendingCount={manualPendingCount}
          activeSection={section}
          onSelect={selectAdminMenu}
          onLogout={logout}
          onEditProfile={() => setProfileOpen(true)}
        >
          {section === 'event-summary' ? <AdminEventSummaryPanel events={data.events} onLoadSummary={loadEventSummary} /> : null}
        </AdminDashboardShell>
      ) : <DashboardPage
        user={user}
        summary={summary}
        data={data}
        manualPendingCount={manualPendingCount}
        onManualPendingCount={setManualPendingCount}
        userPagination={userPagination}
        onLoadUsers={loadUsers}
        section={section}
        setSection={selectAdminSection}
        busyId={busyId}
        productForm={productForm}
        setProductForm={setProductForm}
        setProductImageFile={setProductImageFile}
        eventForm={eventForm}
        setEventForm={setEventForm}
        products={data.products}
        onEventCreate={createEvent}
        onEventUpdate={updateEvent}
        onProductCreate={createProduct}
        onProductUpdate={updateProduct}
        onVariantUpdate={updateVariant}
        onUserStatus={updateUserStatus}
        onUserDelete={deleteUser}
        onEventStatus={updateEventStatus}
        onRequest={onRequest}
        onOrderStatus={updateOrder}
        onRefreshMerchOrders={refreshMerchOrders}
        onRefresh={refreshDashboard}
        onRefreshCatalog={refreshCatalog}
        onLogout={logout}
        onEditProfile={() => setProfileOpen(true)}
        syncAdminQuery
      />}
    </div>
    {profileOpen && <ProfileSettingsModal
      user={user}
      onRequest={onRequest}
      onClose={() => setProfileOpen(false)}
      onSaved={(updatedUser) => setUser((current) => ({ ...current, ...updatedUser }))}
    />}
  </>;
}
