'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  markJuriScoreSubmitted,
  readJuriScoreDrafts,
  removeJuriScoreDraft,
} from './score-drafts.js';
import { getJuriAssignmentProgress, getJuriAssignmentTierId } from './assignment-utils.js';

export default function useJuriAssignments(events) {
  const router = useRouter();
  const [drafts, setDrafts] = useState({});
  const [recentlyScored, setRecentlyScored] = useState(() => new Set());
  const [sendingDraft, setSendingDraft] = useState('');
  const [notice, setNotice] = useState('');
  const [isOnline, setIsOnline] = useState(true);
  const [loadingDrafts, setLoadingDrafts] = useState(true);

  const refreshDrafts = useCallback(() => {
    try {
      setDrafts(readJuriScoreDrafts(window.localStorage, events));
    } finally {
      setLoadingDrafts(false);
    }
  }, [events]);

  useEffect(() => {
    refreshDrafts();
    setIsOnline(window.navigator.onLine);
    const updateNetworkStatus = () => setIsOnline(window.navigator.onLine);
    const markSubmitted = (event) => {
      const { eventId, participantId, tierId } = event.detail || {};
      if (!eventId || !participantId) return;
      setRecentlyScored((current) => new Set(current).add(`${eventId}:${participantId}:${tierId || 'default'}`));
    };
    window.addEventListener('storage', refreshDrafts);
    window.addEventListener('juri-draft-updated', refreshDrafts);
    window.addEventListener('online', updateNetworkStatus);
    window.addEventListener('offline', updateNetworkStatus);
    window.addEventListener('juri-score-submitted', markSubmitted);
    return () => {
      window.removeEventListener('storage', refreshDrafts);
      window.removeEventListener('juri-draft-updated', refreshDrafts);
      window.removeEventListener('online', updateNetworkStatus);
      window.removeEventListener('offline', updateNetworkStatus);
      window.removeEventListener('juri-score-submitted', markSubmitted);
    };
  }, [refreshDrafts]);

  const progress = useMemo(
    () => getJuriAssignmentProgress(events, recentlyScored, drafts),
    [events, recentlyScored, drafts]
  );

  const sendDraft = useCallback(async (event, participant, draft) => {
    const tierId = draft.tierId || getJuriAssignmentTierId(participant);
    const key = `${event.id}:${participant.id}:${tierId}`;
    setSendingDraft(key);
    setNotice('');
    try {
      const response = await fetch('/api/juri/score', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: event.id,
          participantId: participant.id,
          tierId,
          scores: draft.scores,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Draft penilaian tidak dapat dikirim.');
      try {
        markJuriScoreSubmitted(window.localStorage, event.id, participant.id, tierId);
      } catch (storageError) {
        console.error('Status submission tersimpan, tetapi draft lokal lama tidak dapat ditandai.', storageError);
      }
      removeJuriScoreDraft(window.localStorage, event.id, participant.id, tierId, draft.legacyKey);
      setRecentlyScored((current) => new Set(current).add(key));
      refreshDrafts();
      setNotice(result.message || 'Draft berhasil dikirim ke server.');
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Draft penilaian tidak dapat dikirim.');
    } finally {
      setSendingDraft('');
    }
  }, [refreshDrafts, router]);

  return {
    drafts,
    isOnline,
    loadingDrafts,
    notice,
    progress,
    recentlyScored,
    refreshDrafts,
    sendDraft,
    sendingDraft,
  };
}
