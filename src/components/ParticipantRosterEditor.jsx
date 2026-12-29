import { useEffect, useRef, useState } from "react";
import { Plus, Save, Trash2, Upload, UserRound } from "lucide-react";
import IconButton from "./IconButton.jsx";
import { compressImageFile } from "../utils/compress-image.js";
import { shouldOfferLocalRosterRestore } from "../utils/registration-roster-draft.js";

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
  const serverSavedAtRef = useRef(rosterDraftUpdatedAt || members.reduce((latest, member) =>
    member.updatedAt && (!latest || member.updatedAt > latest) ? member.updatedAt : latest, null));
  const assetUploadSequence = useRef({ logo: 0, document: 0 });
  const photoUploadSequence = useRef(new Map());
  const assetNamesRef = useRef({ logo: "", document: "" });
  const assetInputRefs = useRef({});
  const memberPhotoInputRefs = useRef(new Map());
  const assetStatusesRef = useRef({
    logo: teamLogoKey ? "saved" : "none",
    document: supportingDocumentKey ? "saved" : "none"
  });
  const skipNextDraftSave = useRef(false);
  const draftCleared = useRef(false);
  const logoKeyRef = useRef(teamLogoKey);
  const [draftReady, setDraftReady] = useState(false);
  const [localDraftCandidate, setLocalDraftCandidate] = useState(null);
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

  const updateRoster = (updater) => {
    draftCleared.current = false;
    const nextRoster = updater(rosterRef.current);
    rosterRef.current = nextRoster;
    setRoster(nextRoster);
    requestRosterSave();
  };

  const updateMember = (rowId, updates) => {
    updateRoster((current) => current.map((member) => member.draftId === rowId ? { ...member, ...updates } : member));
  };

  const requestRosterSave = (delay = 1200) => {
    rosterSaveRevision.current += 1;
    rosterSaveRequested.current = true;
    rosterSaveDelay.current = delay;
    setServerSaveStatus("saving");
  };

  const enqueueRosterSave = (currentRoster) => {
    const revision = rosterSaveRevision.current;
    const membersPayload = currentRoster.map(({ id, draftId: rowId, name, nisn, gender, position, draftPhotoKey }) => ({
      ...(id ? { id } : {}),
      draftId: rowId,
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
          const savedRoster = rosterRef.current.map((member) => member.draftPhotoKey
            ? { ...member, photoStatus: "saved" }
            : member);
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

  const uploadMemberPhoto = (rowId, file) => {
    const sequence = (photoUploadSequence.current.get(rowId) || 0) + 1;
    photoUploadSequence.current.set(rowId, sequence);
    updateMember(rowId, { photoStatus: "uploading", photoFile: file });
    persistDraft(registrationId, rosterRef.current, assetNamesRef.current, assetStatusesRef.current);
    return enqueueUpload(async () => {
    try {
      const prepared = await compressImageFile(file, { maxWidth: 1000, quality: 0.78 });
      if (prepared.size > 2 * 1024 * 1024) throw new Error("Ukuran foto personil setelah dikompresi melebihi batas 2 MB.");
      const formData = new FormData();
      formData.set("kind", "member-photo");
      formData.set("rowId", rowId);
      formData.set("file", prepared);
      const response = await fetch(`/api/participant/registrations/${encodeURIComponent(registrationId)}/draft-file`, {
        method: "POST",
        credentials: "include",
        body: formData
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Foto personil tidak dapat diunggah.");
      if (photoUploadSequence.current.get(rowId) === sequence) {
        const nextRoster = rosterRef.current.map((member) => member.draftId === rowId
          ? { ...member, draftPhotoKey: result.assetKey, photoStatus: "pending-save", photoFile: null }
          : member);
        rosterRef.current = nextRoster;
        setRoster(nextRoster);
        requestRosterSave(0);
        persistDraft(registrationId, nextRoster, assetNamesRef.current, assetStatusesRef.current);
      }
    } catch (uploadError) {
      if (photoUploadSequence.current.get(rowId) === sequence) {
        updateMember(rowId, { photoStatus: "failed", photoFile: file });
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

  const addMember = async () => {
    setError("");
    await uploadQueue.current;
    persistDraft(registrationId, rosterRef.current, assetNamesRef.current, assetStatusesRef.current);
    if (rosterRef.current.some((member) => member.photoStatus === "failed")) {
      setError("Coba lagi mengunggah foto yang gagal sebelum menambah personil.");
      return;
    }
    if (rosterRef.current.length >= maxMembers) return;
    updateRoster((current) => [...current, {
      draftId: draftId(),
      name: "",
      nisn: "",
      gender: "",
      position: "PASUKAN",
      draftPhotoKey: "",
      photoStatus: "none",
      photoFile: null
    }]);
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
        throw new Error("Foto wajib diunggah dan tersimpan untuk setiap personil baru.");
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
        const savedRoster = result.rosterMembers.map(memberFromServer);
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
    {localDraftCandidate && <div className="participant-roster-recovery" role="status">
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
        <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => {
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
          {savedTeamLogoKey
            ? <img src={`/api/participant/registrations/${encodeURIComponent(registrationId)}/file/logo?v=${encodeURIComponent(savedTeamLogoKey)}`} alt="Logo pasukan" decoding="async" loading="lazy" />
            : <TrophyFallback />}
        </div>
        <label className="participant-roster-identity-field">Logo / foto pasukan <strong>*</strong>
          <input ref={(input) => { assetInputRefs.current.logo = input; }} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => {
            selectAsset("logo", event.target.files?.[0] || null);
            event.target.value = "";
          }} />
          <small>{assetNames.logo || (savedTeamLogoKey ? "Logo tersimpan di server · pilih file untuk mengganti" : "JPG, PNG, atau WebP · maks. 3 MB")}</small>
          <UploadStatus status={assetStatuses.logo} />
          {assetStatuses.logo === "failed" && <button type="button" disabled={busy} className="participant-upload-retry" onClick={(event) => { event.preventDefault(); event.stopPropagation(); retryAsset("logo"); }}>Coba Lagi</button>}
        </label>
      </div>
    </section>
    <section className="participant-roster-document-section">
      <div className="participant-roster-section-heading"><span>2</span><div><h3>Upload Dokumen Pendukung</h3><p>Surat rekomendasi atau surat tugas, jika diperlukan.</p></div></div>
      <div className="participant-roster-document-content">
        <label className="participant-roster-identity-field participant-roster-document">Dokumen pendukung <small>Opsional</small>
          <input ref={(input) => { assetInputRefs.current.document = input; }} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy} onChange={(event) => {
            selectAsset("document", event.target.files?.[0] || null);
            event.target.value = "";
          }} />
          <small>{assetNames.document || (savedSupportingDocumentKey ? "Dokumen tersimpan di server · pilih file untuk mengganti" : "Surat rekomendasi / tugas · maks. 5 MB")}</small>
          <UploadStatus status={assetStatuses.document} />
          {assetStatuses.document === "failed" && <button type="button" disabled={busy} className="participant-upload-retry" onClick={(event) => { event.preventDefault(); event.stopPropagation(); retryAsset("document"); }}>Coba Lagi</button>}
          {savedSupportingDocumentKey && <a href={`/api/participant/registrations/${encodeURIComponent(registrationId)}/file/document`} target="_blank" rel="noreferrer">Lihat dokumen tersimpan</a>}
        </label>
      </div>
    </section>
    <section className="participant-roster-members">
      <div className="participant-roster-heading"><div><span className="eyebrow">3 · DATA PERSONIL</span><h3>Upload Data Personil</h3><p>Isi nama, jenis kelamin, posisi, dan foto setiap anggota.</p></div><span>{roster.length}/{maxMembers} personil</span></div>
    <div className={`participant-roster-server-status is-${serverSaveStatus}`} role="status" aria-live="polite">
      <span>{serverStatusLabel}</span>
      {serverSaveStatus === "failed" && <button type="button" onClick={retryRosterSave}>Coba Lagi</button>}
    </div>
    <div className="participant-roster-list">
      {roster.map((member, index) => <article className="participant-roster-row participant-roster-member-card" key={member.draftId}>
        <span className="participant-roster-avatar">
          {member.draftPhotoKey
            ? <img src={`/api/participant/registrations/${encodeURIComponent(registrationId)}/draft-files/${encodeURIComponent(member.draftPhotoKey)}`} alt={`Foto ${member.name || `personil ${index + 1}`}`} decoding="async" loading="lazy" />
            : member.id
              ? <img src={`/api/participant/roster/${encodeURIComponent(member.id)}/photo?v=${encodeURIComponent(member.updatedAt || "")}`} alt="" decoding="async" loading="lazy" />
              : <UserRound size={20} />}
        </span>
        <div className="participant-roster-member-summary">
          <strong>{member.name || `Personil ${index + 1}`}</strong>
          <span>{positions.find(([value]) => value === member.position)?.[1] || legacyPositionLabels[member.position] || "Pasukan"}</span>
        </div>
        <div className="participant-roster-member-fields">
          <label>Nama personil<input required minLength="2" maxLength="120" disabled={busy} value={member.name} onChange={(event) => updateMember(member.draftId, { name: event.target.value })} placeholder="Nama lengkap peserta" /></label>
          <label>NISN<input inputMode="numeric" maxLength="20" disabled={busy} value={member.nisn} onChange={(event) => updateMember(member.draftId, { nisn: event.target.value.replace(/\D/g, "") })} placeholder="Nomor induk siswa nasional" /></label>
          <div className="participant-roster-choice"><span>Jenis kelamin</span><div role="group" aria-label={`Jenis kelamin personil ${index + 1}`}>
            {[["LAKI_LAKI", "Laki-laki"], ["PEREMPUAN", "Perempuan"]].map(([value, label]) => <button key={value} type="button" disabled={busy} className={member.gender === value ? "is-selected" : ""} aria-pressed={member.gender === value} onClick={() => updateMember(member.draftId, { gender: value })}>{label}</button>)}
          </div></div>
          <div className="participant-roster-choice"><span>Posisi</span><div role="group" aria-label={`Posisi personil ${index + 1}`}>
            {positions.map(([value, label]) => <button key={value} type="button" disabled={busy} className={member.position === value ? "is-selected" : ""} aria-pressed={member.position === value} onClick={() => updateMember(member.draftId, { position: value })}>{label}</button>)}
            {legacyPositionLabels[member.position] && <span className="participant-roster-legacy-position">Tersimpan: {legacyPositionLabels[member.position]}</span>}
          </div></div>
          <label className="participant-roster-upload"><span><Upload size={15} />{member.id || member.draftPhotoKey ? "Ganti Foto" : "Unggah Foto"}</span><input ref={(input) => {
          if (input) memberPhotoInputRefs.current.set(member.draftId, input);
          else memberPhotoInputRefs.current.delete(member.draftId);
        }} type="file" accept="image/jpeg,image/png,image/webp,application/octet-stream" onChange={(event) => {
          const photo = event.target.files?.[0] || null;
          event.target.value = "";
          if (photo && photo.size > 32 * 1024 * 1024) {
            updateMember(member.draftId, { photoStatus: "failed", photoFile: photo });
            setError("Ukuran foto sumber melebihi batas 32 MB.");
            return;
          }
          if (photo) uploadMemberPhoto(member.draftId, photo).catch((uploadError) => {
            setError(uploadError instanceof Error ? uploadError.message : "Foto personil tidak dapat diunggah.");
          });
          setError("");
        }} disabled={busy} /><small>{member.photoStatus === "saved" ? "Foto tersimpan di server · pilih file untuk mengganti" : "JPEG, PNG, atau WebP · maks. 2 MB"}</small>
          <span className="participant-upload-feedback">
          <UploadStatus status={member.photoStatus} />
          {member.photoStatus === "failed" && <button type="button" disabled={busy} className="participant-upload-retry" onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            if (member.photoFile) uploadMemberPhoto(member.draftId, member.photoFile).catch((uploadError) => setError(uploadError.message));
            else memberPhotoInputRefs.current.get(member.draftId)?.click();
          }}>Coba Lagi</button>}
          </span>
          </label>
        </div>
        <IconButton
          icon={Trash2}
          label={`Hapus personil ${member.name || index + 1}`}
          variant="danger"
          className="participant-roster-remove"
          type="button"
          disabled={busy || member.photoStatus === "uploading"}
          onClick={() => updateRoster((current) => current.filter((row) => row.draftId !== member.draftId))}
        />
      </article>)}
      {!roster.length && <div className="participant-roster-empty">Belum ada data personil. Tambahkan peserta untuk mengisi daftar ulang.</div>}
    </div>
    <div className="participant-roster-actions">
      <button className="button button-outline" type="button" disabled={busy || roster.length >= maxMembers} onClick={() => { void addMember(); }}><Plus size={15} />Tambah Personil</button>
      <button className="button button-primary" type="submit" disabled={busy || roster.length < 1}>{busy ? "Menyimpan..." : "Simpan Data Personil"}<Save size={15} /></button>
    </div>
    </section>
  </form>;
}

function TrophyFallback() {
  return <span className="participant-roster-logo-placeholder"><UserRound size={23} /><small>Pilih logo pasukan</small></span>;
}
