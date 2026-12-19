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

export function hasLegacyJuriScoreDraft(storage, eventId, participantId) {
  for (const prefix of [JURI_SCORE_DRAFT_PREFIX, LEGACY_JURI_SCORE_DRAFT_PREFIX]) {
    const legacyDraft = storage.getItem(`${prefix}${eventId}:${participantId}`);
    if (!legacyDraft) continue;
    try {
      const parsedDraft = JSON.parse(legacyDraft);
      if (typeof parsedDraft?.tierId !== 'string' || !parsedDraft.tierId) return true;
    } catch {
      continue;
    }
  }
  return false;
}

export function shouldKeepLegacyJuriDraft(storage, eventId, participantId, tierId) {
  return !storage.getItem(getJuriScoreSubmissionKey(eventId, participantId, tierId));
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
