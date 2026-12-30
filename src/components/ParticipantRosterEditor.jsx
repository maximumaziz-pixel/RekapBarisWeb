import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Search, Save, UsersRound, UserRound } from "lucide-react";
import { compressImageFile } from "../utils/compress-image.js";
import { shouldOfferLocalRosterRestore } from "../utils/registration-roster-draft.js";
import {
  findRosterMemberForMaster,
  snapshotMasterMember
} from "../utils/registration-member-selection.js";

const maxMembers = 30;
const positions = [
  ["DANTON", "Danton"],
  ["PASUKAN", "Pasukan"],
  ["PELATIH", "Pelatih"],
  ["MANAJER", "Manajer"]
];
const legacyPositionLabels = { KOMANDAN: "Komandan", OFFICIAL: "Official" };

const draftStorageKey = (registrationId) => `registration-roster-draft:${registrationId}`;
const draftId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;

function memberFromServer(member) {
  return {
    id: member.id,
    draftId: member.draftId || `member-${member.id}`,
    masterMemberId: member.masterMemberId || "",
    syncMasterSnapshot: false,
    name: member.name,
    nisn: member.nisn || "",
    gender: member.gender || "",
    position: member.position || "PASUKAN",
    draftPhotoKey: member.draftPhotoKey || "",
    photoStatus: member.draftPhotoKey || member.id ? "saved" : "none",
    photoFile: null,
    updatedAt: member.updatedAt
  };
}

function SafeRosterImage({ src, alt = "", fallback }) {
  const [failedSrc, setFailedSrc] = useState("");
  if (!src || failedSrc === src) return fallback;
  return <img src={src} alt={alt} decoding="async" loading="lazy" onError={() => setFailedSrc(src)} />;
}

function UploadStatus({ status }) {
  if (!status || status === "none") return null;
  const labels = {
    uploading: "Mengunggah...",
    "pending-save": "Foto terunggah · menyimpan data ke server...",
    saved: "Tersimpan di server",
    failed: "Gagal"
  };
  return <span className={`participant-upload-status is-${status}`} role="status">{labels[status]}</span>;
}

function persistDraft(registrationId, roster, assetNames, assetStatuses) {
  try {
    window.localStorage.setItem(draftStorageKey(registrationId), JSON.stringify({
      savedAt: new Date().toISOString(),
      roster: roster.map((member) => ({
        ...(member.id ? { id: member.id } : {}),
        draftId: member.draftId,
        ...(member.masterMemberId ? { masterMemberId: member.masterMemberId } : {}),
        ...(member.syncMasterSnapshot ? { syncMasterSnapshot: true } : {}),
        name: member.name,
        nisn: member.nisn,
        gender: member.gender,
        position: member.position,
        ...(member.draftPhotoKey ? { draftPhotoKey: member.draftPhotoKey } : {}),
        ...(member.photoStatus === "failed" || member.photoStatus === "uploading" ? { photoStatus: "failed" } : {})
      })),
      logoName: assetNames.logo,
      documentName: assetNames.document,
      logoStatus: assetStatuses.logo,
      documentStatus: assetStatuses.document
    }));
  } catch (storageError) {
    console.warn("Could not save registration draft:", storageError);
  }
}

export default function ParticipantRosterEditor({
  registrationId,
  teamLogoKey = "",
  supportingDocumentKey = "",
  paymentProofAvailable = false,
  registrationFee = 0,
  allowPaymentProofUpload = false,
  members = [],
  rosterDraftUpdatedAt = null,
  hasServerRosterDraft = false,
  isReRegistrationRevision = false,
  readOnly = false,
  onSaved
}) {
  const [roster, setRoster] = useState(() => members.map(memberFromServer));
  const rosterRef = useRef(roster);
  const initialMembers = useRef(members);
  const uploadQueue = useRef(Promise.resolve());
  const rosterSaveQueue = useRef(Promise.resolve());
  const rosterSaveRevision = useRef(0);
  const rosterSaveRequested = useRef(false);
  const rosterSaveTimer = useRef(null);
  const rosterSaveDelay = useRef(1200);
  const masterMembersRef = useRef([]);
  const masterMemberListLoaded = useRef(false);
  const serverSavedAtRef = useRef(rosterDraftUpdatedAt || members.reduce((latest, member) =>
    member.updatedAt && (!latest || member.updatedAt > latest) ? member.updatedAt : latest, null));
  const assetUploadSequence = useRef({ logo: 0, document: 0 });
  const assetNamesRef = useRef({ logo: "", document: "" });
  const assetInputRefs = useRef({});
  const assetStatusesRef = useRef({
    logo: teamLogoKey ? "saved" : "none",
    document: supportingDocumentKey ? "saved" : "none"
  });
  const skipNextDraftSave = useRef(false);
  const draftCleared = useRef(false);
  const logoKeyRef = useRef(teamLogoKey);
  const [draftReady, setDraftReady] = useState(false);
  const [localDraftCandidate, setLocalDraftCandidate] = useState(null);
  const [masterMembers, setMasterMembers] = useState([]);
  const [masterMembersLoading, setMasterMembersLoading] = useState(true);
  const [masterMembersError, setMasterMembersError] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [positionFilter, setPositionFilter] = useState("ALL");
  const [serverSaveStatus, setServerSaveStatus] = useState(
    hasServerRosterDraft || members.length ? "saved" : "idle"
  );
  const [serverSavedAt, setServerSavedAt] = useState(serverSavedAtRef.current);
  const [assetNames, setAssetNames] = useState({ logo: "", document: "" });
  const [assetStatuses, setAssetStatuses] = useState({
    logo: teamLogoKey ? "saved" : "none",
    document: supportingDocumentKey ? "saved" : "none"
  });
  const [assetRetryFiles, setAssetRetryFiles] = useState({ logo: null, document: null });
  const [paymentProof, setPaymentProof] = useState(null);
  const [savedTeamLogoKey, setSavedTeamLogoKey] = useState(teamLogoKey);
  const [savedSupportingDocumentKey, setSavedSupportingDocumentKey] = useState(supportingDocumentKey);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const restoreDraft = async () => {
    let savedDraft = null;
    try {
      const serialized = window.localStorage.getItem(draftStorageKey(registrationId));
      if (serialized) savedDraft = JSON.parse(serialized);
    } catch (storageError) {
      console.warn("Could not restore registration draft:", storageError);
    }
    if (savedDraft && shouldOfferLocalRosterRestore(savedDraft, initialMembers.current, rosterDraftUpdatedAt)) {
      setLocalDraftCandidate(savedDraft);
    }
    setDraftReady(true);
    };
    void restoreDraft();
  }, [registrationId, rosterDraftUpdatedAt]);

  useEffect(() => {
    let active = true;
    const loadMasterMembers = async () => {
      setMasterMembersLoading(true);
      setMasterMembersError("");
      try {
        const response = await fetch("/api/participant/members", {
          credentials: "include",
          cache: "no-store"
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Data Anggota tidak dapat dimuat.");
        if (active) {
          const fetchedMembers = Array.isArray(result.members) ? result.members : [];
          masterMembersRef.current = fetchedMembers;
          masterMemberListLoaded.current = true;
          setMasterMembers(fetchedMembers);
        }
      } catch (loadError) {
        if (active) {
          setMasterMembersError(loadError instanceof Error ? loadError.message : "Data Anggota tidak dapat dimuat.");
        }
      } finally {
        if (active) setMasterMembersLoading(false);
      }
    };
    void loadMasterMembers();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!draftReady) return undefined;
    if (draftCleared.current || localDraftCandidate) return undefined;
    if (skipNextDraftSave.current) {
      skipNextDraftSave.current = false;
      return undefined;
    }
    const timeout = window.setTimeout(() => {
      persistDraft(registrationId, roster, assetNames, assetStatuses);
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [draftReady, registrationId, roster, assetNames, assetStatuses, localDraftCandidate]);

  useEffect(() => {
    if (!draftReady || !rosterSaveRequested.current) return undefined;
    window.clearTimeout(rosterSaveTimer.current);
    rosterSaveTimer.current = window.setTimeout(() => {
      rosterSaveRequested.current = false;
      void enqueueRosterSave(rosterRef.current);
    }, rosterSaveDelay.current);
    return () => window.clearTimeout(rosterSaveTimer.current);
  }, [draftReady, roster]);

  useEffect(() => {
    const flushPendingSave = () => {
      if (!draftReady || !rosterSaveRequested.current || draftCleared.current) return;
      window.clearTimeout(rosterSaveTimer.current);
      rosterSaveRequested.current = false;
      void enqueueRosterSave(rosterRef.current);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") flushPendingSave();
    };
    const persistBeforePageHide = () => {
      if (!draftCleared.current) {
        persistDraft(registrationId, rosterRef.current, assetNamesRef.current, assetStatusesRef.current);
      }
      flushPendingSave();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", persistBeforePageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", persistBeforePageHide);
    };
  }, [draftReady, registrationId]);

  const updateRoster = (updater, delay = 1200) => {
    if (readOnly) return;
    draftCleared.current = false;
    const nextRoster = updater(rosterRef.current);
    rosterRef.current = nextRoster;
    setRoster(nextRoster);
    requestRosterSave(delay);
  };

  const toggleMasterMember = (masterMember, checked) => {
    const existing = findRosterMemberForMaster(masterMember, rosterRef.current, masterMembersRef.current);
    if (checked) {
      if (existing) {
        updateRoster((current) => current.map((member) => member.draftId === existing.draftId
          ? snapshotMasterMember(masterMember, member)
          : member), 0);
        return;
      }
      if (rosterRef.current.length >= maxMembers) {
        setError(`Maksimal ${maxMembers} personil dapat dipilih untuk satu event.`);
        return;
      }
      updateRoster((current) => [...current, snapshotMasterMember(masterMember)], 0);
      return;
    }
    if (existing) {
      updateRoster((current) => current.filter((member) => member.draftId !== existing.draftId), 0);
    }
  };

  const updateEventPosition = (row, position) => {
    const matchedMaster = row.masterMemberId
      ? masterMembersRef.current.find((member) => member.id === row.masterMemberId)
      : masterMembersRef.current.find((member) =>
          findRosterMemberForMaster(member, [row], masterMembersRef.current) === row);
    updateRoster((current) => current.map((member) => member.draftId === row.draftId
      ? {
          ...member,
          position,
          ...(matchedMaster ? {
            masterMemberId: matchedMaster.id,
            masterPhotoUrl: matchedMaster.photoUrl || member.masterPhotoUrl || "",
            syncMasterSnapshot: true
          } : {})
        }
      : member));
  };

  const removeSelectedMember = (row) => {
    updateRoster((current) => current.filter((member) => member.draftId !== row.draftId), 0);
  };

  const filteredMasterMembers = masterMembers.filter((member) => {
    const query = memberSearch.trim().toLocaleLowerCase("id-ID");
    const searchMatches = !query
      || member.fullName.toLocaleLowerCase("id-ID").includes(query)
      || String(member.nisn || "").toLocaleLowerCase("id-ID").includes(query);
    return searchMatches && (positionFilter === "ALL" || member.defaultPosition === positionFilter);
  });

  const requestRosterSave = (delay = 1200) => {
    rosterSaveRevision.current += 1;
    rosterSaveRequested.current = true;
    rosterSaveDelay.current = delay;
    setServerSaveStatus("saving");
  };

  const enqueueRosterSave = (currentRoster) => {
    const revision = rosterSaveRevision.current;
    const currentMasterIds = new Set(masterMembersRef.current.map((member) => member.id));
    const membersPayload = currentRoster.map(({ id, draftId: rowId, masterMemberId, syncMasterSnapshot, name, nisn, gender, position, draftPhotoKey }) => ({
      ...(id ? { id } : {}),
      draftId: rowId,
      ...(masterMemberId && (!masterMemberListLoaded.current || currentMasterIds.has(masterMemberId)) ? { masterMemberId } : {}),
      ...(syncMasterSnapshot ? { syncFromMaster: true } : {}),
      name,
      nisn,
      gender,
      position,
      ...(draftPhotoKey ? { photoKey: draftPhotoKey } : {})
    }));
    const save = async () => {
      try {
        const response = await fetch(`/api/participant/registrations/${encodeURIComponent(registrationId)}/roster`, {
          method: "PATCH",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ members: membersPayload }),
          cache: "no-store",
          keepalive: true
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Draf data personil tidak dapat disimpan ke server.");
        if (revision === rosterSaveRevision.current) {
          const savedTime = result.savedAt || new Date().toISOString();
          serverSavedAtRef.current = savedTime;
          setServerSavedAt(savedTime);
          setServerSaveStatus("saved");
          const savedByDraftId = new Map((Array.isArray(result.members) ? result.members : [])
            .map((member) => [member.draftId, member]));
          const masterById = new Map(masterMembersRef.current.map((member) => [member.id, member]));
          const savedRoster = rosterRef.current.map((member) => {
            const saved = savedByDraftId.get(member.draftId);
            const masterMember = masterById.get(saved?.masterMemberId || member.masterMemberId);
            return {
              ...member,
              ...(saved ? {
                id: saved.id || member.id,
                masterMemberId: saved.masterMemberId || member.masterMemberId,
                name: saved.name,
                nisn: saved.nisn || "",
                gender: saved.gender || "",
                position: saved.position || member.position,
                draftPhotoKey: saved.draftPhotoKey || "",
                syncMasterSnapshot: false,
                photoStatus: saved.draftPhotoKey ? "saved" : member.photoStatus
              } : member.draftPhotoKey ? { photoStatus: "saved" } : {}),
              ...(masterMember ? { masterPhotoUrl: masterMember.photoUrl || "" } : {})
            };
          });
          rosterRef.current = savedRoster;
          setRoster(savedRoster);
          persistDraft(registrationId, savedRoster, assetNamesRef.current, assetStatusesRef.current);
        }
      } catch (saveError) {
        if (revision === rosterSaveRevision.current) setServerSaveStatus("failed");
        console.error("Could not autosave participant roster to server:", saveError);
      }
    };
    rosterSaveQueue.current = rosterSaveQueue.current.catch(() => undefined).then(save);
    return rosterSaveQueue.current;
  };

  const updateAssetStatus = (kind, status) => {
    const nextStatuses = { ...assetStatusesRef.current, [kind]: status };
    assetStatusesRef.current = nextStatuses;
    setAssetStatuses(nextStatuses);
    return nextStatuses;
  };

  const enqueueUpload = (task) => {
    const result = uploadQueue.current.then(task, task);
    uploadQueue.current = result.then(() => undefined, () => undefined);
    return result;
  };

  const uploadAsset = (kind, file) => {
    const sequence = assetUploadSequence.current[kind] + 1;
    assetUploadSequence.current[kind] = sequence;
    updateAssetStatus(kind, "uploading");
    setAssetRetryFiles((current) => ({ ...current, [kind]: file }));
    return enqueueUpload(async () => {
      try {
        const prepared = file.type.startsWith("image/")
          ? await compressImageFile(file, { maxWidth: kind === "logo" ? 1200 : 1600, quality: 0.8 })
          : file;
        const maxBytes = kind === "logo" ? 3 : 5;
        if (prepared.size > maxBytes * 1024 * 1024) throw new Error(`Ukuran ${kind === "logo" ? "logo" : "dokumen"} setelah dikompresi maksimal ${maxBytes} MB.`);
        const formData = new FormData();
        formData.set("kind", kind);
        formData.set("file", prepared);
      const response = await fetch(`/api/participant/registrations/${encodeURIComponent(registrationId)}/draft-file`, {
        method: "POST",
        credentials: "include",
        body: formData
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "File tidak dapat diunggah.");
      if (kind === "logo") {
        logoKeyRef.current = result.assetKey;
        setSavedTeamLogoKey(result.assetKey);
      }
      else setSavedSupportingDocumentKey(result.assetKey);
      if (sequence === assetUploadSequence.current[kind]) {
        const nextNames = { ...assetNamesRef.current, [kind]: file.name };
        assetNamesRef.current = nextNames;
        setAssetNames(nextNames);
        const nextStatuses = updateAssetStatus(kind, "saved");
        setAssetRetryFiles((current) => ({ ...current, [kind]: null }));
        persistDraft(registrationId, rosterRef.current, nextNames, nextStatuses);
      }
      } catch (uploadError) {
        if (sequence === assetUploadSequence.current[kind]) {
          const nextStatuses = updateAssetStatus(kind, "failed");
          persistDraft(registrationId, rosterRef.current, assetNamesRef.current, nextStatuses);
        }
        throw uploadError;
      }
    });
  };

  const selectAsset = (kind, file) => {
    if (!file) return;
    draftCleared.current = false;
    const acceptedTypes = kind === "logo"
      ? ["image/jpeg", "image/png", "image/webp"]
      : ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    if (!acceptedTypes.includes(file.type) || (kind === "document" && file.type === "application/pdf" && file.size > 5 * 1024 * 1024)) {
      const nextStatuses = updateAssetStatus(kind, "failed");
      setError(kind === "logo"
        ? "Logo pasukan harus JPEG, PNG, atau WebP."
        : "Dokumen harus JPEG, PNG, WebP, atau PDF dengan ukuran maksimal 5 MB.");
      persistDraft(registrationId, rosterRef.current, assetNamesRef.current, nextStatuses);
      return;
    }
    setError("");
    const nextNames = { ...assetNamesRef.current, [kind]: file.name };
    assetNamesRef.current = nextNames;
    setAssetNames(nextNames);
    const nextStatuses = updateAssetStatus(kind, "uploading");
    persistDraft(registrationId, rosterRef.current, nextNames, nextStatuses);
    uploadAsset(kind, file).catch((uploadError) => {
      setError(uploadError instanceof Error ? uploadError.message : "File tidak dapat diunggah.");
    });
  };

  const retryAsset = (kind) => {
    const file = assetRetryFiles[kind];
    if (file) uploadAsset(kind, file).catch((uploadError) => {
      setError(uploadError instanceof Error ? uploadError.message : "File tidak dapat diunggah.");
    });
    else assetInputRefs.current[kind]?.click();
  };

  const restoreLocalDraft = async () => {
    if (!localDraftCandidate || !Array.isArray(localDraftCandidate.roster)) return;
    const serverMembers = new Map(initialMembers.current.filter((member) => member.id).map((member) => [member.id, member]));
    const restored = localDraftCandidate.roster.flatMap((draftMember) => {
      if (draftMember.id && !serverMembers.has(draftMember.id)) return [];
      const serverMember = draftMember.id ? serverMembers.get(draftMember.id) : null;
      if (serverMember) serverMembers.delete(draftMember.id);
      return [{
        ...(serverMember ? memberFromServer(serverMember) : {}),
        id: serverMember?.id,
        draftId: typeof draftMember.draftId === "string" ? draftMember.draftId : draftId(),
        name: typeof draftMember.name === "string" ? draftMember.name : serverMember?.name || "",
        syncMasterSnapshot: draftMember.syncMasterSnapshot === true,
        nisn: typeof draftMember.nisn === "string" ? draftMember.nisn : serverMember?.nisn || "",
        gender: typeof draftMember.gender === "string" ? draftMember.gender : serverMember?.gender || "",
        position: typeof draftMember.position === "string" ? draftMember.position : serverMember?.position || "PASUKAN",
        draftPhotoKey: typeof draftMember.draftPhotoKey === "string" ? draftMember.draftPhotoKey : serverMember?.draftPhotoKey || "",
        photoStatus: draftMember.draftPhotoKey ? "pending-save"
          : serverMember ? serverMember.photoStatus
            : draftMember.photoStatus === "failed" ? "failed" : "none",
        photoFile: null,
        updatedAt: serverMember?.updatedAt
      }];
    });
    for (const member of serverMembers.values()) restored.push(memberFromServer(member));

    const recoverable = await Promise.all(restored.filter((member) => !member.draftPhotoKey && member.draftId)
      .map(async (member) => {
        try {
          const response = await fetch(`/api/participant/registrations/${encodeURIComponent(registrationId)}/draft-photo/${encodeURIComponent(member.draftId)}`, {
            credentials: "include",
            cache: "no-store"
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || "Foto draf tidak dapat dipulihkan.");
          return [member.draftId, result.assetKey || null];
        } catch (recoveryError) {
          console.warn("Could not recover uploaded roster photo:", recoveryError);
          return [member.draftId, null];
        }
      }));
    const recoveredByRow = new Map(recoverable);
    const nextRoster = restored.map((member) => {
      const assetKey = recoveredByRow.get(member.draftId);
      return assetKey
        ? { ...member, draftPhotoKey: assetKey, photoStatus: "pending-save" }
        : member;
    });
    const restoredAssetNames = {
      logo: typeof localDraftCandidate.logoName === "string" ? localDraftCandidate.logoName : "",
      document: typeof localDraftCandidate.documentName === "string" ? localDraftCandidate.documentName : ""
    };
    assetNamesRef.current = restoredAssetNames;
    setAssetNames(restoredAssetNames);
    setLocalDraftCandidate(null);
    updateRoster(() => nextRoster);
  };

  const ignoreLocalDraft = () => {
    setLocalDraftCandidate(null);
    try {
      window.localStorage.removeItem(draftStorageKey(registrationId));
    } catch (storageError) {
      console.warn("Could not clear ignored registration draft:", storageError);
    }
  };

  const retryRosterSave = () => {
    window.clearTimeout(rosterSaveTimer.current);
    requestRosterSave(0);
    rosterSaveRequested.current = false;
    void enqueueRosterSave(rosterRef.current);
  };

  const saveRoster = async (event) => {
    event.preventDefault();
    if (readOnly) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await uploadQueue.current;
      window.clearTimeout(rosterSaveTimer.current);
      if (rosterSaveRequested.current) {
        rosterSaveRequested.current = false;
        await enqueueRosterSave(rosterRef.current);
      } else {
        await rosterSaveQueue.current;
      }
      const submittedRoster = rosterRef.current;
      if (submittedRoster.length < 1 || submittedRoster.length > maxMembers) {
        throw new Error(`Daftar personil harus berisi 1 sampai ${maxMembers} orang.`);
      }
      if (submittedRoster.some((member) => typeof member.name !== "string" || member.name.trim().length < 2
        || typeof member.nisn !== "string" || member.nisn.trim().length > 20)) {
        throw new Error("Isi nama setiap personil minimal 2 karakter dan pastikan NISN maksimal 20 karakter.");
      }
      if (submittedRoster.some((member) => !member.gender || !member.position)) {
        throw new Error("Pilih jenis kelamin dan posisi setiap personil.");
      }
      if (submittedRoster.some((member) => !member.id && !member.draftPhotoKey)) {
        throw new Error("Foto anggota belum tersedia. Tambahkan foto di Data Anggota, lalu pilih kembali personil tersebut.");
      }
      if (submittedRoster.some((member) => member.photoStatus === "uploading" || member.photoStatus === "failed")) {
        throw new Error("Pastikan semua foto personil sudah tersimpan sebelum mengajukan.");
      }
      if (!logoKeyRef.current) throw new Error("Logo atau foto pasukan wajib diunggah.");
      if (allowPaymentProofUpload && registrationFee > 0 && !paymentProofAvailable && !paymentProof) {
        throw new Error("Unggah bukti pembayaran untuk mengajukan ulang pendaftaran.");
      }
      const formData = new FormData();
      formData.set("members", JSON.stringify(submittedRoster.map(({ id, draftId: rowId, name, nisn, gender, position, draftPhotoKey }) => ({
        ...(id ? { id } : {}),
        draftId: rowId,
        ...(draftPhotoKey ? { photoKey: draftPhotoKey } : {}),
        name: name.trim(),
        nisn: nisn.trim(),
        gender,
        position
      }))));
      if (paymentProof?.type.startsWith("image/")) {
        formData.set("paymentProof", await compressImageFile(paymentProof));
      } else if (paymentProof) {
        formData.set("paymentProof", paymentProof);
      }
      const response = await fetch(`/api/participant/registrations/${encodeURIComponent(registrationId)}/roster`, {
        method: "POST",
        credentials: "include",
        body: formData
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Data personil tidak dapat disimpan.");
      setNotice(result.message || "Daftar personil berhasil disimpan.");
      const savedTime = new Date().toISOString();
      serverSavedAtRef.current = savedTime;
      setServerSavedAt(savedTime);
      setServerSaveStatus("saved");
      if (result.teamLogoKey) {
        logoKeyRef.current = result.teamLogoKey;
        setSavedTeamLogoKey(result.teamLogoKey);
      }
      if (result.supportingDocumentKey) setSavedSupportingDocumentKey(result.supportingDocumentKey);
      if (Array.isArray(result.rosterMembers)) {
        const savedRoster = result.registrationStatus === "APPROVED"
          ? submittedRoster.map((member) => ({
              ...member,
              photoFile: null,
              syncMasterSnapshot: false,
              photoStatus: "saved"
            }))
          : result.rosterMembers.map(memberFromServer);
        rosterRef.current = savedRoster;
        setRoster(savedRoster);
      }
      setPaymentProof(null);
      draftCleared.current = true;
      rosterSaveRequested.current = false;
      skipNextDraftSave.current = true;
      try {
        window.localStorage.removeItem(draftStorageKey(registrationId));
      } catch (storageError) {
        console.warn("Could not clear saved registration draft:", storageError);
      }
      if (result.registrationStatus === "PENDING") window.location.reload();
      await onSaved?.();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Data personil tidak dapat disimpan.");
    } finally {
      setBusy(false);
    }
  };

  const serverStatusLabel = serverSaveStatus === "saving"
    ? "Menyimpan ke server..."
    : serverSaveStatus === "failed"
      ? "Gagal menyimpan ke server — Coba Lagi"
      : serverSaveStatus === "saved"
        ? `Tersimpan di server${serverSavedAt ? ` (${new Date(serverSavedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })})` : ""}`
        : "Belum ada data personil tersimpan di server.";

  return <form className="participant-roster-editor" onSubmit={saveRoster}>
    {error && <div className="form-alert form-alert-error" role="alert">{error}</div>}
    {notice && <div className="form-alert form-alert-success" role="status">{notice}</div>}
    {readOnly && <div className="participant-roster-readonly" role="status">
      Daftar ulang sedang menunggu persetujuan. Data personil dan berkas hanya dapat dilihat.
    </div>}
    {!readOnly && localDraftCandidate && <div className="participant-roster-recovery" role="status">
      <div>
        <strong>Draf lokal belum tersimpan di server</strong>
        <p>Draf ini lebih baru atau lebih lengkap daripada data server pada perangkat ini.</p>
      </div>
      <div>
        <button type="button" onClick={() => { void restoreLocalDraft(); }}>Pulihkan &amp; Simpan ke Server</button>
        <button type="button" onClick={ignoreLocalDraft}>Abaikan</button>
      </div>
    </div>}
    {allowPaymentProofUpload && <section className="participant-roster-document-section">
      <div className="participant-roster-section-heading"><span>!</span><div><h3>Perbaiki Bukti Pembayaran</h3><p>Pilih file baru bila bukti sebelumnya perlu diperbaiki.</p></div></div>
      <label className="participant-roster-identity-field participant-roster-document">
        Bukti pembayaran {registrationFee > 0 && !paymentProofAvailable && <strong>*</strong>}
        <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy || readOnly} onChange={(event) => {
          const file = event.target.files?.[0] || null;
          if (file && (file.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(file.type))) {
            event.target.value = "";
            setPaymentProof(null);
            setError("Bukti pembayaran harus JPEG, PNG, WebP, atau PDF dengan ukuran maksimal 5 MB.");
            return;
          }
          setPaymentProof(file);
          setError("");
        }} />
        <small>{paymentProof?.name || (paymentProofAvailable ? "Bukti pembayaran tersimpan · pilih file untuk mengganti" : "JPG, PNG, WebP, atau PDF · maks. 5 MB")}</small>
      </label>
    </section>}
    <section className="participant-roster-identity">
      <div className="participant-roster-section-heading"><span>1</span><div><h3>Upload Logo / Foto Pasukan</h3><p>Gunakan gambar yang jelas untuk identitas tim.</p></div></div>
      <div className="participant-roster-identity-grid">
        <div className="participant-roster-logo-preview">
          <SafeRosterImage
            src={savedTeamLogoKey ? `/api/participant/registrations/${encodeURIComponent(registrationId)}/file/logo?v=${encodeURIComponent(savedTeamLogoKey)}` : ""}
            alt="Logo pasukan"
            fallback={<TrophyFallback />}
          />
        </div>
        <label className="participant-roster-identity-field">Logo / foto pasukan <strong>*</strong>
          <input ref={(input) => { assetInputRefs.current.logo = input; }} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy || readOnly} onChange={(event) => {
            selectAsset("logo", event.target.files?.[0] || null);
            event.target.value = "";
          }} />
          <small>{assetNames.logo || (savedTeamLogoKey ? "Logo tersimpan di server · pilih file untuk mengganti" : "JPG, PNG, atau WebP · maks. 3 MB")}</small>
          <UploadStatus status={assetStatuses.logo} />
          {assetStatuses.logo === "failed" && <button type="button" disabled={busy || readOnly} className="participant-upload-retry" onClick={(event) => { event.preventDefault(); event.stopPropagation(); retryAsset("logo"); }}>Coba Lagi</button>}
        </label>
      </div>
    </section>
    <section className="participant-roster-document-section">
      <div className="participant-roster-section-heading"><span>2</span><div><h3>Upload Dokumen Pendukung</h3><p>Surat rekomendasi atau surat tugas, jika diperlukan.</p></div></div>
      <div className="participant-roster-document-content">
        <label className="participant-roster-identity-field participant-roster-document">Dokumen pendukung <small>Opsional</small>
          <input ref={(input) => { assetInputRefs.current.document = input; }} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy || readOnly} onChange={(event) => {
            selectAsset("document", event.target.files?.[0] || null);
            event.target.value = "";
          }} />
          <small>{assetNames.document || (savedSupportingDocumentKey ? "Dokumen tersimpan di server · pilih file untuk mengganti" : "Surat rekomendasi / tugas · maks. 5 MB")}</small>
          <UploadStatus status={assetStatuses.document} />
          {assetStatuses.document === "failed" && <button type="button" disabled={busy || readOnly} className="participant-upload-retry" onClick={(event) => { event.preventDefault(); event.stopPropagation(); retryAsset("document"); }}>Coba Lagi</button>}
          {savedSupportingDocumentKey && <a href={`/api/participant/registrations/${encodeURIComponent(registrationId)}/file/document`} target="_blank" rel="noreferrer">Lihat dokumen tersimpan</a>}
        </label>
      </div>
    </section>
    <section className="participant-roster-members">
      <div className="participant-roster-heading">
        <div><span className="eyebrow">3 · DATA PERSONIL</span><h3>Pilih Data Anggota</h3><p>Centang anggota untuk membuat snapshot personil khusus event ini.</p></div>
        <span>{roster.length}/{maxMembers} personil dipilih</span>
      </div>
      <div className={`participant-roster-server-status is-${serverSaveStatus}`} role="status" aria-live="polite">
        <span>{serverStatusLabel}</span>
        {!readOnly && serverSaveStatus === "failed" && <button type="button" onClick={retryRosterSave}>Coba Lagi</button>}
      </div>
      <div className="participant-roster-picker-toolbar">
        <label className="participant-roster-search">
          <Search size={17} aria-hidden="true" />
          <input type="search" value={memberSearch} onChange={(event) => setMemberSearch(event.target.value)} placeholder="Cari nama atau NISN" aria-label="Cari Data Anggota berdasarkan nama atau NISN" />
        </label>
        <label className="participant-roster-filter">Filter posisi
          <select value={positionFilter} onChange={(event) => setPositionFilter(event.target.value)} aria-label="Filter anggota berdasarkan posisi">
            <option value="ALL">Semua posisi</option>
            {positions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>
      <div className="participant-roster-management-link">
        <UsersRound size={17} aria-hidden="true" />
        <span>{masterMembers.length ? "Kelola anggota atau tambahkan anggota baru." : "Belum ada Data Anggota. Tambahkan anggota terlebih dahulu."}</span>
        <Link href="/peserta/anggota">Kelola / Tambah Data Anggota →</Link>
      </div>
      {masterMembersLoading
        ? <div className="participant-roster-empty">Memuat Data Anggota...</div>
        : masterMembersError
          ? <div className="participant-roster-empty" role="alert">{masterMembersError}</div>
          : filteredMasterMembers.length
            ? <div className="participant-roster-picker-list" aria-label="Daftar anggota master">
              {filteredMasterMembers.map((member) => {
                const selectedMember = findRosterMemberForMaster(member, roster, masterMembers);
                return <label className={`participant-roster-picker-card${selectedMember ? " is-selected" : ""}`} key={member.id}>
                  <input type="checkbox" checked={Boolean(selectedMember)} disabled={busy || readOnly} onChange={(event) => toggleMasterMember(member, event.target.checked)} />
                  <span className="participant-roster-picker-avatar">
                    <SafeRosterImage src={member.photoUrl} fallback={<UserRound size={20} aria-hidden="true" />} />
                  </span>
                  <span className="participant-roster-picker-details">
                    <strong>{member.fullName}</strong>
                    <small>{member.nisn || "NISN belum diisi"}</small>
                    <span>{positions.find(([value]) => value === member.defaultPosition)?.[1] || "Pasukan"}</span>
                  </span>
                </label>;
              })}
            </div>
            : <div className="participant-roster-empty">{masterMembers.length ? "Tidak ada anggota yang cocok dengan pencarian atau filter." : "Belum ada anggota di Data Anggota."}</div>}
      <section className="participant-roster-selected">
        <div className="participant-roster-selected-heading">
          <h4>Personil Terpilih</h4><span>{roster.length} personil</span>
        </div>
        {!roster.length
          ? <div className="participant-roster-empty">Belum ada personil dipilih untuk event ini.</div>
          : <div className="participant-roster-list">
            {roster.map((member, index) => {
              const matchedMaster = member.masterMemberId
                ? masterMembers.find((master) => master.id === member.masterMemberId)
                : masterMembers.find((master) => findRosterMemberForMaster(master, [member], masterMembers) === member);
              const photoUrl = member.draftPhotoKey
                ? `/api/participant/registrations/${encodeURIComponent(registrationId)}/draft-files/${encodeURIComponent(member.draftPhotoKey)}`
                : member.masterPhotoUrl || matchedMaster?.photoUrl || (member.id
                  ? `/api/participant/roster/${encodeURIComponent(member.id)}/photo?v=${encodeURIComponent(member.updatedAt || "")}`
                  : "");
              return <article className="participant-roster-selected-row" key={member.draftId}>
                <span className="participant-roster-avatar">
                  <SafeRosterImage src={photoUrl} fallback={<UserRound size={20} aria-hidden="true" />} />
                </span>
                <div className="participant-roster-selected-details">
                  <strong>{member.name || `Personil ${index + 1}`}</strong>
                  <span>{member.nisn || "NISN belum diisi"}</span>
                  {!matchedMaster && <small>Personil tersimpan di event ini</small>}
                  {matchedMaster && member.photoStatus !== "saved" && !matchedMaster.photoUrl && <small>Tambahkan foto di Data Anggota sebelum menyimpan pengajuan.</small>}
                </div>
                <label className="participant-roster-event-position">Posisi event
                  <select value={member.position || "PASUKAN"} disabled={busy || readOnly} onChange={(event) => updateEventPosition(member, event.target.value)}>
                    {positions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    {legacyPositionLabels[member.position] && <option value={member.position}>{legacyPositionLabels[member.position]} (tersimpan)</option>}
                  </select>
                </label>
                {!readOnly && <button className="participant-roster-deselect" type="button" disabled={busy} onClick={() => removeSelectedMember(member)}>Hapus dari pilihan</button>}
              </article>;
            })}
          </div>}
      </section>
      {!readOnly && <div className="participant-roster-actions">
        <span>Pemilihan dan perubahan posisi tersimpan otomatis di server.</span>
        <button className="button button-primary" type="submit" disabled={busy || roster.length < 1}>{busy ? "Menyimpan..." : isReRegistrationRevision ? "Kirim Ulang untuk Verifikasi" : "Simpan Data Personil"}<Save size={15} /></button>
      </div>}
    </section>
  </form>;
}

function TrophyFallback() {
  return <span className="participant-roster-logo-placeholder"><UserRound size={23} /><small>Pilih logo pasukan</small></span>;
}
