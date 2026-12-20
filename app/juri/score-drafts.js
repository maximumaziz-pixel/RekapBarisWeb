export const JURI_SCORE_DRAFT_PREFIX = 'rekapbaris:juri-score-draft:';
export const LEGACY_JURI_SCORE_DRAFT_PREFIX = 'juri-score-draft:';
const JURI_SCORE_SUBMISSION_PREFIX = 'rekapbaris:juri-score-submitted:';

export function getJuriScoreDraftKey(eventId, participantId, tierId) {
  return `${JURI_SCORE_DRAFT_PREFIX}${eventId}:${participantId}:${tierId || 'default'}`;
}

export function getJuriScoreSubmissionKey(eventId, participantId, tierId) {
  return `${JURI_SCORE_SUBMISSION_PREFIX}${eventId}:${participantId}:${tierId || 'default'}`;
}

export function getJuriScoreDraftContext(storageKey, draft, regularTierId) {
  const prefixes = [JURI_SCORE_DRAFT_PREFIX, LEGACY_JURI_SCORE_DRAFT_PREFIX];
  const prefix = prefixes.find((candidate) => storageKey.startsWith(candidate));
  if (!prefix || !draft?.eventId || !draft?.participantId) return null;

  const identity = `${prefix}${draft.eventId}:${draft.participantId}`;
  if (!storageKey.startsWith(identity)) return null;

  const keyTierId = storageKey.slice(identity.length).replace(/^:/, '');
  const explicitTierId = (typeof draft.tierId === 'string' && draft.tierId) || keyTierId;
  const tierId = explicitTierId || regularTierId || 'default';

  return {
    tierId,
    hasExplicitTierId: Boolean(explicitTierId),
    isLegacyKey: storageKey !== getJuriScoreDraftKey(draft.eventId, draft.participantId, tierId),
  };
}

export function hasLegacyJuriScoreDraft(storage, eventId, participantId, tierId) {
  for (let index = 0; index < storage.length; index += 1) {
    const storageKey = storage.key(index);
    if (!storageKey?.startsWith(JURI_SCORE_DRAFT_PREFIX)
      && !storageKey?.startsWith(LEGACY_JURI_SCORE_DRAFT_PREFIX)) continue;
    try {
      const parsedDraft = JSON.parse(storage.getItem(storageKey));
      if (parsedDraft?.eventId !== eventId || parsedDraft?.participantId !== participantId) continue;
      const context = getJuriScoreDraftContext(storageKey, parsedDraft, tierId || 'default');
      if (context?.isLegacyKey && (!tierId || context.tierId === tierId)) return true;
    } catch {
      continue;
    }
  }
  return false;
}

export function shouldKeepLegacyJuriDraft(storage, eventId, participantId, tierId) {
  return !storage.getItem(getJuriScoreSubmissionKey(eventId, participantId, tierId));
}

export function getJuriScoreDraft(storage, eventId, participantId, tierId) {
  let selectedDraft = null;
  let selectedLegacyDraft = null;
  const legacyKeys = [];
  for (let index = 0; index < storage.length; index += 1) {
    const storageKey = storage.key(index);
    if (!storageKey?.startsWith(JURI_SCORE_DRAFT_PREFIX)
      && !storageKey?.startsWith(LEGACY_JURI_SCORE_DRAFT_PREFIX)) continue;
    try {
      const draft = JSON.parse(storage.getItem(storageKey));
      if (draft?.eventId !== eventId || draft?.participantId !== participantId || !Array.isArray(draft.scores)) continue;
      const context = getJuriScoreDraftContext(storageKey, draft, tierId);
      if (!context || context.tierId !== tierId) continue;
      if (context.isLegacyKey && !shouldKeepLegacyJuriDraft(storage, eventId, participantId, tierId)) continue;
      const candidateDraft = {
        ...draft,
        tierId: context.tierId,
        hasExplicitTierId: context.hasExplicitTierId,
        isLegacyKey: context.isLegacyKey,
        ...(context.isLegacyKey ? { legacyKey: storageKey } : {}),
      };
      if (context.isLegacyKey) {
        legacyKeys.push(storageKey);
        if (shouldReplaceJuriDraft(selectedLegacyDraft, candidateDraft)) {
          selectedLegacyDraft = candidateDraft;
        }
      }
      if (shouldReplaceJuriDraft(selectedDraft, candidateDraft)) selectedDraft = candidateDraft;
    } catch {
      continue;
    }
  }
  if (!selectedDraft) return null;
  if (!selectedLegacyDraft?.legacyKey) return selectedDraft;
  return {
    ...selectedDraft,
    legacyKey: selectedLegacyDraft.legacyKey,
    legacyKeys,
  };
}

export function readJuriScoreDrafts(storage, events) {
  const loadedDrafts = {};
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (!key?.startsWith(JURI_SCORE_DRAFT_PREFIX)
      && !key?.startsWith(LEGACY_JURI_SCORE_DRAFT_PREFIX)) continue;
    try {
      const draft = JSON.parse(storage.getItem(key));
      if (!draft?.eventId || !draft?.participantId || !Array.isArray(draft.scores)) continue;
      const event = events.find((item) => item.id === draft.eventId);
      const regularParticipant = event?.participants?.find((participant) => (
        participant.id === draft.participantId
        && event.tiers?.find((tier) => tier.id === participant.phaseTierId)?.system !== 'GRAND_FINAL'
      ));
      const draftContext = getJuriScoreDraftContext(
        key,
        draft,
        regularParticipant?.phaseTierId || 'default'
      );
      if (!draftContext) continue;
      const { tierId, hasExplicitTierId } = draftContext;
      if (draftContext.isLegacyKey && !shouldKeepLegacyJuriDraft(
        storage,
        draft.eventId,
        draft.participantId,
        tierId
      )) continue;
      const draftKey = getJuriScoreDraftKey(draft.eventId, draft.participantId, tierId);
      const candidateDraft = {
        ...draft,
        tierId,
        hasExplicitTierId,
        isLegacyKey: draftContext.isLegacyKey,
        ...(draftContext.isLegacyKey ? { legacyKey: key } : {}),
      };
      if (shouldReplaceJuriDraft(loadedDrafts[draftKey], candidateDraft)) {
        loadedDrafts[draftKey] = candidateDraft;
      }
    } catch (error) {
      console.error('Draft penilaian tersimpan tidak dapat dibaca.', error);
    }
  }
  return loadedDrafts;
}

export function markJuriScoreSubmitted(storage, eventId, participantId, tierId) {
  if (!hasLegacyJuriScoreDraft(storage, eventId, participantId, tierId)) return;
  storage.setItem(getJuriScoreSubmissionKey(eventId, participantId, tierId), new Date().toISOString());
}

export function removeJuriScoreDraft(storage, eventId, participantId, tierId, legacyKey) {
  const legacyKeys = Array.isArray(legacyKey) ? legacyKey : (legacyKey ? [legacyKey] : []);
  for (const key of legacyKeys) {
    if (!key) continue;
    const raw = storage.getItem(key);
    if (raw === null) continue;
    const legacyDraft = JSON.parse(raw);
    const legacyContext = getJuriScoreDraftContext(key, legacyDraft, tierId);
    if (legacyDraft?.eventId !== eventId || legacyDraft?.participantId !== participantId
      || !legacyContext?.isLegacyKey || legacyContext.tierId !== tierId) {
      throw new Error('Draft legacy tidak sesuai dengan tier submission.');
    }
    storage.removeItem(key);
  }
  storage.removeItem(getJuriScoreDraftKey(eventId, participantId, tierId));
}

export function shouldReplaceJuriDraft(existingDraft, candidateDraft) {
  if (!candidateDraft.hasExplicitTierId) return !existingDraft?.hasExplicitTierId;
  if (!existingDraft) return true;
  if (!existingDraft.hasExplicitTierId) return true;

  const candidateIsLegacy = candidateDraft.isLegacyKey ?? Boolean(candidateDraft.legacyKey);
  const existingIsLegacy = existingDraft.isLegacyKey ?? Boolean(existingDraft.legacyKey);
  if (candidateIsLegacy !== existingIsLegacy) return !candidateIsLegacy;

  const candidateSavedAt = Date.parse(candidateDraft.savedAt || '');
  const existingSavedAt = Date.parse(existingDraft.savedAt || '');
  return Number.isFinite(candidateSavedAt)
    && Number.isFinite(existingSavedAt)
    && candidateSavedAt > existingSavedAt;
}
