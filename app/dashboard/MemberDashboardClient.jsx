'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import ProfileSettingsModal from '../../src/components/ProfileSettingsModal.jsx';
import { compressImageFile } from '../../src/utils/compress-image.js';
import { isValidDateDdMmYyyy } from '../../src/utils/eventDates.js';
import { getOrganizerDefaultSelection, resolveOrganizerMenuSelection } from '../../src/config/organizerMenu.js';

const MemberDashboard = dynamic(
  () => import('../../src/AppShared.jsx').then((module) => module.MemberDashboard),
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

async function request(path, options = {}) {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = new Headers(options.headers || {});
  if (!isFormData && options.body && !(options.body instanceof Blob) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(path.startsWith('/api/') ? path : `/api${path}`, {
    credentials: 'include',
    ...options,
    headers,
  });
  const contentType = response.headers.get('content-type') || '';
  const result = response.status === 204 || !contentType.includes('application/json') ? null : await response.json();
  if (!response.ok) throw new Error(result?.error || `Permintaan gagal (HTTP ${response.status}).`);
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

export default function MemberDashboardClient() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);
  const [eventForm, setEventForm] = useState(emptyEventForm);
  const [organizerSelection, setOrganizerSelection] = useState(null);

  const isOrganizer = ['ORGANIZER', 'PENYELENGGARA'].includes(user?.role);

  useEffect(() => {
    if (!isOrganizer) {
      setOrganizerSelection(null);
      return undefined;
    }
    const syncSelection = () => {
      const params = new URLSearchParams(window.location.search);
      const selection = resolveOrganizerMenuSelection(params.get('menu'), params.get('tab'));
      params.set('menu', selection.menuId);
      params.set('tab', selection.tabId);
      const query = params.toString();
      window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
      setOrganizerSelection(selection);
    };
    syncSelection();
    window.addEventListener('popstate', syncSelection);
    return () => window.removeEventListener('popstate', syncSelection);
  }, [isOrganizer]);

  const selectOrganizerSelection = useCallback((selection) => {
    const params = new URLSearchParams(window.location.search);
    params.set('menu', selection.menuId);
    params.set('tab', selection.tabId);
    const query = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    setOrganizerSelection(selection);
  }, []);

  const refreshDashboard = useCallback(async (account = user) => {
    if (!account) return null;
    const path = account.role === 'EVENT_STAFF' ? '/event-staff/dashboard' : '/dashboard';
    const result = await request(path);
    setData(result);
    return result;
  }, [user]);

  const retryDashboard = async () => {
    setError('');
    try {
      const account = await request('/auth/me');
      setUser(account.user);
      const result = await refreshDashboard(account.user);
      setData(result);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Dashboard tidak dapat dimuat.');
    }
  };

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      try {
        const account = await request('/auth/me');
        if (!active) return;
        setUser(account.user);
        const dashboardPath = account.user.role === 'EVENT_STAFF' ? '/event-staff/dashboard' : '/dashboard';
        const dashboard = await request(dashboardPath);
        if (active) {
          setData(dashboard);
          setError('');
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Dashboard tidak dapat dimuat.');
      }
    };
    initialize();
    return () => { active = false; };
  }, []);

  const saveEventPoster = async (eventId, file) => {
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
    setNotice('');
    try {
      const { event: created } = await request('/events', {
        method: 'POST',
        body: JSON.stringify(eventPayload(eventForm)),
      });
      setNotice('Pengajuan event berhasil dikirim dan menunggu tinjauan Tim Rekap.');
      let posterError = '';
      if (eventForm.posterFile) {
        try {
          await saveEventPoster(created.id, eventForm.posterFile);
        } catch (uploadError) {
          posterError = `Event tersimpan, tetapi poster gagal diunggah: ${uploadError.message}`;
        }
      }
      setEventForm(emptyEventForm);
      await refreshDashboard();
      if (posterError) setError(posterError);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Event tidak dapat diajukan.');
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
      await saveEventPoster(eventId, eventForm.posterFile);
      if (eventForm.receiptStampFile || eventForm.receiptSignatureFile) {
        const assets = new FormData();
        if (eventForm.receiptStampFile) assets.append('stamp', eventForm.receiptStampFile);
        if (eventForm.receiptSignatureFile) assets.append('signature', eventForm.receiptSignatureFile);
        await request(`/organizer/events/${encodeURIComponent(eventId)}/receipt-assets`, {
          method: 'POST',
          body: assets,
        });
      }
      await refreshDashboard();
      return result;
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Event tidak dapat diperbarui.');
      throw actionError;
    } finally {
      setBusyId('');
    }
  };

  const updateEventStatus = async (id, status) => {
    setBusyId(`event-status-${id}`);
    setError('');
    try {
      await request(`/admin/events/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await refreshDashboard();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Status event tidak dapat diperbarui.');
      throw actionError;
    } finally {
      setBusyId('');
    }
  };

  const onRequest = (path, options) => {
    const resolved = path === '/profile' || path === '/profile/photo' ? `/account${path}` : path;
    return request(resolved, options);
  };

  const logout = async () => {
    try {
      await request('/auth/logout', { method: 'POST' });
      router.replace('/login');
      router.refresh();
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : 'Logout tidak dapat diproses.');
    }
  };

  if (error && !user) return <main className="min-h-screen bg-brand-bg p-8 text-brand-text"><p role="alert">{error}</p><a href="/login">Kembali ke login</a></main>;
  if (user && !data && error) return <main className="min-h-screen bg-brand-bg p-8 text-brand-text"><p role="alert">{error}</p><button className="button button-primary mt-4" type="button" onClick={retryDashboard}>Coba lagi</button></main>;
  if (!user || !data) return <main className="min-h-screen bg-brand-bg p-8 text-brand-muted">Memuat dashboard...</main>;

  return <>
    {error && <div className="toast toast-error" role="alert">{error}<button type="button" onClick={() => setError('')}>Tutup</button></div>}
    {notice && <div className="toast toast-success" role="status">{notice}<button type="button" onClick={() => setNotice('')}>Tutup</button></div>}
    <div className="contents [&_.organizer-dashboard-metrics]:grid-cols-2 [&_.organizer-dashboard-metrics]:gap-3 [&_.organizer-dashboard-metrics]:md:grid-cols-2 [&_.organizer-dashboard-metrics]:md:gap-4 [&_.organizer-dashboard-metrics]:lg:grid-cols-4 [&_.organizer-dashboard-metrics]:lg:gap-6 [&_.organizer-dashboard-metrics>article]:rounded-2xl [&_.organizer-dashboard-metrics>article]:border [&_.organizer-dashboard-metrics>article]:border-slate-200/80 [&_.organizer-dashboard-metrics>article]:p-4 [&_.organizer-dashboard-metrics>article]:dark:border-white/10 [&_.organizer-dashboard-metrics>article]:md:p-5 [&_.organizer-dashboard-metrics>article]:lg:p-6 [&_.organizer-dashboard-panel]:rounded-2xl [&_.organizer-dashboard-panel]:p-4 [&_.organizer-dashboard-panel]:md:p-5 [&_.organizer-dashboard-panel]:lg:p-6">
      <MemberDashboard
        user={user}
        data={data}
        isNextApp
        eventForm={eventForm}
        setEventForm={setEventForm}
        onEventCreate={createEvent}
        onEventUpdate={updateEvent}
        onEventStatus={updateEventStatus}
        busyId={busyId}
        onEditProfile={() => setProfileOpen(true)}
        onRefresh={refreshDashboard}
        onLogout={logout}
        transitionView={(updateView) => updateView()}
        organizerSelection={isOrganizer ? organizerSelection || getOrganizerDefaultSelection() : null}
        onOrganizerSelectionChange={selectOrganizerSelection}
      />
    </div>
    {profileOpen && <ProfileSettingsModal
      user={user}
      onRequest={onRequest}
      onClose={() => setProfileOpen(false)}
      onSaved={(updatedUser) => setUser((current) => ({ ...current, ...updatedUser }))}
    />}
  </>;
}
