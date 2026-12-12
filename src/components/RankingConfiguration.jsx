import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown, ArrowLeft, ArrowUp, CalendarDays, Check, ChevronRight, Copy, LayoutDashboard,
  Layers3, Pencil, Plus, Save, Trash2
} from "lucide-react";
import { formatSchoolTeamName } from "../utils/ranking-awards.js";

const RANKING_STAGES = ["tiers", "categories", "assignments", "preview"];
const MANUAL_VALUE = "manual";
const createId = (prefix) => `${prefix}-${crypto.randomUUID()}`;

function readRankingDraft(configuration) {
  const categories = configuration?.settings?.rankingAwards?.categories;
  return {
    categories: (Array.isArray(categories) ? categories : []).filter((category) => category && typeof category === "object").map((category, index) => ({
      id: typeof category.id === "string" && category.id ? category.id : `ranking-category-${index + 1}`,
      name: typeof category.name === "string" ? category.name : "",
      placements: Array.isArray(category.placements) ? category.placements
        .filter((placement) => placement && typeof placement === "object")
        .map((placement, placementIndex) => ({
          id: typeof placement.id === "string" && placement.id ? placement.id : `placement-${index + 1}-${placementIndex + 1}`,
          name: typeof placement.name === "string" ? placement.name : "",
          championshipType: typeof placement.championshipType === "string" && placement.championshipType.trim()
            ? placement.championshipType
            : (typeof category.name === "string" ? category.name : ""),
          scoreType: typeof placement.scoreType === "string" ? placement.scoreType : "",
          rankOrder: placement.rankOrder === MANUAL_VALUE ? MANUAL_VALUE
            : placement.rankOrder === "" || placement.rankOrder === null || placement.rankOrder === undefined
              ? "" : Number(placement.rankOrder)
        })) : []
    })),
    manualResults: Array.isArray(configuration?.settings?.rankingAwards?.manualResults)
      ? configuration.settings.rankingAwards.manualResults.filter((result) => result && typeof result === "object").map((result) => ({
        placementId: typeof result.placementId === "string" ? result.placementId : "",
        displayNumber: typeof result.displayNumber === "string" || typeof result.displayNumber === "number" ? String(result.displayNumber) : "",
        schoolName: typeof result.schoolName === "string" ? result.schoolName : "",
        totalScore: typeof result.totalScore === "string" || typeof result.totalScore === "number" ? String(result.totalScore) : ""
      })) : []
  };
}

function rankingIdForType(scoreType) {
  const normalized = String(scoreType || "").toLocaleLowerCase("id-ID");
  if (normalized.includes("nilai akhir") || normalized.includes("keseluruhan")) return "overall";
  if (normalized.includes("danton")) return "danton";
  if (normalized.includes("kostum")) return "kostum";
  if (normalized.includes("varfor") || normalized.includes("variasi") || normalized.includes("formasi")) return "varfor";
  if (normalized.includes("pbb")) return "pbb";
  return "";
}

export default function RankingConfiguration({
  events = [],
  eventId,
  eventName,
  configuration = {},
  formats = [],
  tiers = [],
  activeTier,
  scoringRankings = [],
  formatId,
  onSave,
  onTierSelect,
  onTiersChange,
  onSaveTiers,
  tierBusy = false,
  busy = false,
  onReturnEventList,
  onReturnDashboard,
  onConfigurationSaved,
  initialStage = "tiers",
  onStageChange
}) {
  const [draft, setDraft] = useState(() => readRankingDraft(configuration));
  const [stage, setStage] = useState(initialStage);
  const [selectedTierId, setSelectedTierId] = useState(activeTier?.id || "");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copySourceEventId, setCopySourceEventId] = useState(eventId || "");
  const [copySourceTiers, setCopySourceTiers] = useState([]);
  const [copySourceTierId, setCopySourceTierId] = useState("");
  const [copySourceBusy, setCopySourceBusy] = useState(false);
  const storageKey = `ranking-config-draft:${eventId}:${activeTier?.id || "tiers"}`;
  const scoreTypes = useMemo(() => {
    const types = configuration?.settings?.scoreFormula?.formulas
      ?.map((formula) => formula.type)
      .filter((type, index) => {
        const formula = configuration.settings.scoreFormula.formulas[index];
        return typeof type === "string" && type.trim()
          && (type === "Nilai Akhir" || formula.terms?.some((term) => term.kind === "category"));
      }) || [];
    return [...new Set(types.length ? types : ["Nilai Akhir"])];
  }, [configuration]);
  const configuredCopySourceTiers = useMemo(() => copySourceTiers.filter((tier) =>
    Array.isArray(tier.configuration?.settings?.rankingAwards?.categories)
      && tier.configuration.settings.rankingAwards.categories.length > 0
  ), [copySourceTiers]);

  useEffect(() => {
    setStage(initialStage);
  }, [initialStage]);

  useEffect(() => {
    setDraft(readRankingDraft(configuration));
    setError("");
    setNotice("");
    try {
      const saved = localStorage.getItem(storageKey);
      if (!saved) return;
      const parsed = JSON.parse(saved);
      if (!parsed || typeof parsed !== "object" || !parsed.draft
        || typeof parsed.draft !== "object" || !Array.isArray(parsed.draft.categories)) {
        throw new Error("Struktur draft tidak valid.");
      }
      if (parsed.tiers !== undefined) {
        if (!Array.isArray(parsed.tiers) || parsed.tiers.some((tier) => (
          !tier || typeof tier.id !== "string" || typeof tier.name !== "string"
        ))) throw new Error("Daftar tingkatan pada draft tidak valid.");
        onTiersChange?.(parsed.tiers);
      }
      if (parsed.stage !== undefined && !RANKING_STAGES.includes(parsed.stage)) {
        throw new Error("Langkah pada draft tidak valid.");
      }
      setDraft(readRankingDraft({ settings: { rankingAwards: parsed.draft } }));
      setStage(typeof parsed.stage === "string" ? parsed.stage : initialStage);
      setNotice("Draft konfigurasi peringkat dipulihkan.");
    } catch (draftError) {
      setError(`Draft konfigurasi peringkat tidak dapat dibaca: ${draftError.message}`);
    }
  }, [configuration, storageKey]);

  useEffect(() => {
    if (activeTier?.id) setSelectedTierId(activeTier.id);
  }, [activeTier?.id]);

  useEffect(() => {
    let active = true;
    if (!copySourceEventId) {
      setCopySourceTiers([]);
      setCopySourceTierId("");
      return undefined;
    }

    setCopySourceBusy(true);
    fetch(`/api/admin/scoring/${encodeURIComponent(copySourceEventId)}`, {
      credentials: "include",
      cache: "no-store"
    }).then(async (response) => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Format sumber tidak dapat dimuat.");
      return Array.isArray(result.tiers) ? result.tiers : [];
    }).then((sourceTiers) => {
      if (!active) return;
      setCopySourceTiers(sourceTiers);
      setCopySourceTierId((current) => sourceTiers.some((tier) => tier.id === current
        && tier.configuration?.settings?.rankingAwards?.categories?.length)
        ? current : sourceTiers.find((tier) => tier.configuration?.settings?.rankingAwards?.categories?.length)?.id || "");
    }).catch((loadError) => {
      if (!active) return;
      setCopySourceTiers([]);
      setCopySourceTierId("");
      setError(loadError instanceof Error ? loadError.message : "Format sumber tidak dapat dimuat.");
    }).finally(() => {
      if (active) setCopySourceBusy(false);
    });

    return () => { active = false; };
  }, [copySourceEventId]);

  const changeStage = (nextStage) => {
    setError("");
    setNotice("");
    setStage(nextStage);
    onStageChange?.(nextStage);
  };

  const addCategory = () => setDraft((current) => ({
    ...current,
    categories: [...current.categories, {
      id: createId("ranking-category"),
      name: `Kategori ${String.fromCharCode(65 + current.categories.length)}`,
      placements: []
    }]
  }));

  const updateCategory = (categoryId, update) => setDraft((current) => ({
    ...current,
    categories: current.categories.map((category) => category.id === categoryId
      ? { ...category, ...update } : category)
  }));

  const addPlacement = (categoryId) => setDraft((current) => ({
    ...current,
    categories: current.categories.map((category) => category.id === categoryId
      ? { ...category, placements: [...category.placements, {
        id: createId("placement"),
        name: "",
        championshipType: category.name || "",
        scoreType: "",
        rankOrder: ""
      }] } : category)
  }));

  const updatePlacement = (categoryId, placementId, update) => setDraft((current) => ({
    ...current,
    categories: current.categories.map((category) => category.id === categoryId
      ? { ...category, placements: category.placements.map((placement) => placement.id === placementId
        ? { ...placement, ...update } : placement) } : category)
  }));

  const copyRankingFormat = async () => {
    const sourceTier = copySourceTiers.find((tier) => tier.id === copySourceTierId);
    const sourceAwards = sourceTier?.configuration?.settings?.rankingAwards;
    const sourceCategories = readRankingDraft({ settings: { rankingAwards: sourceAwards } }).categories;
    if (!sourceTier || !sourceCategories.length) {
      setError("Tingkatan sumber belum memiliki format peringkat yang dapat disalin.");
      return;
    }
    if (!window.confirm(`Salin seluruh susunan kategori peringkat dari ${events.find((event) => event.id === copySourceEventId)?.name || "event sumber"} · ${sourceTier.name} ke ${eventName} · ${activeTier?.name}?`)) {
      return;
    }

    const targetCategoriesByName = new Map(draft.categories.map((category) => [
      category.name.trim().toLocaleLowerCase("id-ID"),
      category
    ]));
    const copiedCategories = sourceCategories.map((sourceCategory) => {
      const matchingTarget = targetCategoriesByName.get(String(sourceCategory.name || "").trim().toLocaleLowerCase("id-ID"));
      const targetPlacementsByName = new Map((matchingTarget?.placements || []).map((placement) => [
        placement.name.trim().toLocaleLowerCase("id-ID"),
        placement
      ]));
      return {
        id: matchingTarget?.id || createId("ranking-category"),
        name: sourceCategory.name,
        placements: (Array.isArray(sourceCategory.placements) ? sourceCategory.placements : []).map((placement) => {
          const matchingPlacement = targetPlacementsByName.get(String(placement.name || "").trim().toLocaleLowerCase("id-ID"));
          return {
            id: matchingPlacement?.id || createId("placement"),
            name: placement.name,
            championshipType: placement.championshipType || sourceCategory.name || "",
            scoreType: placement.scoreType || "",
            rankOrder: placement.rankOrder === MANUAL_VALUE ? MANUAL_VALUE
              : placement.rankOrder === "" || placement.rankOrder === null || placement.rankOrder === undefined
                ? "" : Number(placement.rankOrder)
          };
        })
      };
    });
    const copiedDraft = { ...draft, categories: copiedCategories, manualResults: [] };
    setDraft(copiedDraft);
    setError("");
    const saved = await save(true, copiedDraft);
    if (saved) {
      setNotice(`Format peringkat dari ${events.find((event) => event.id === copySourceEventId)?.name || "event sumber"} · ${sourceTier.name} berhasil disalin dan disimpan.`);
    }
  };

  const flattenedPlacements = draft.categories.flatMap((category) => category.placements.map((placement) => ({
    ...placement,
    categoryId: category.id,
    categoryName: category.name
  })));

  const saveDraft = () => {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ draft, stage, tiers, savedAt: new Date().toISOString() }));
      setNotice("Draft konfigurasi peringkat tersimpan di perangkat ini.");
      setError("");
    } catch (storageError) {
      setError(`Draft tidak dapat disimpan di perangkat: ${storageError.message}`);
    }
  };

  const validate = (targetDraft = draft) => {
    const placements = targetDraft.categories.flatMap((category) => category.placements);
    if (!activeTier?.id) return "Pilih tingkatan yang akan diatur.";
    if (!targetDraft.categories.length) return "Tambahkan minimal satu kategori peringkat.";
    if (targetDraft.categories.some((category) => !category.name.trim() || !category.placements.length)) {
      return "Isi nama setiap kategori dan tambahkan minimal satu nomor juara.";
    }
    if (placements.some((placement) => !placement.name.trim())) {
      return "Isi nama untuk setiap nomor kategori.";
    }
    if (placements.some((placement) => placement.scoreType !== MANUAL_VALUE && !scoreTypes.includes(placement.scoreType))) {
      return "Pilih jenis nilai untuk setiap nomor kategori.";
    }
    if (placements.some((placement) => placement.rankOrder !== MANUAL_VALUE && (!Number.isInteger(placement.rankOrder)
      || placement.rankOrder < 1 || placement.rankOrder > 100))) {
      return "Pilih urutan peringkat antara 1 sampai 100 untuk setiap nomor kategori.";
    }
    return "";
  };

  const save = async (validateAll = true, draftToSave = draft) => {
    const validationError = validateAll ? validate(draftToSave) : "";
    if (validationError) {
      setError(validationError);
      return false;
    }
    try {
      const nextConfiguration = {
        ...configuration,
        settings: {
          ...(configuration.settings || {}),
          rankingAwards: draftToSave
        }
      };
      const selectedFormatName = formats.find((format) => format.id === formatId)?.name
        || `Format Penilaian ${activeTier.name}`;
      await onSave(selectedFormatName, nextConfiguration, formatId || "");
      onConfigurationSaved?.(eventId);
      localStorage.removeItem(storageKey);
      setError("");
      setNotice("Konfigurasi peringkat berhasil disimpan.");
      return true;
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Konfigurasi peringkat gagal disimpan.");
      return false;
    }
  };

  const saveAndNavigate = async (target) => {
    if (!(await save())) return;
    if (target === "tiers") changeStage("tiers");
    if (target === "events") onReturnEventList?.();
    if (target === "dashboard") onReturnDashboard?.();
  };

  const next = async () => {
    setError("");
    setNotice("");
    if (stage === "tiers") {
      if (!tiers.length || tiers.some((tier) => !tier.name.trim())) {
        setError("Tambahkan tingkatan dan isi semua namanya.");
        return;
      }
      if (!(await onSaveTiers?.())) return;
      const tierId = selectedTierId || activeTier?.id || tiers[0]?.id;
      if (!tierId) {
        setError("Tingkatan belum tersedia. Simpan tingkatan lalu coba lagi.");
        return;
      }
      if (tierId !== activeTier?.id) onTierSelect?.(tierId);
      changeStage("categories");
      return;
    }
    if (stage === "categories") {
      if (!draft.categories.length || draft.categories.some((category) => !category.name.trim() || !category.placements.length)) {
        setError("Isi nama kategori dan tambahkan minimal satu nomor juara pada setiap kategori.");
        return;
      }
      if (draft.categories.some((category) => category.placements.some((placement) => !placement.name.trim()))) {
        setError("Isi nama untuk setiap nomor kategori.");
        return;
      }
      changeStage("assignments");
      return;
    }
    if (stage === "assignments") {
      if (flattenedPlacements.some((placement) => placement.scoreType !== MANUAL_VALUE && !scoreTypes.includes(placement.scoreType))) {
        setError("Pilih jenis nilai untuk setiap nomor kategori.");
        return;
      }
      if (flattenedPlacements.some((placement) => placement.rankOrder !== MANUAL_VALUE && (!Number.isInteger(placement.rankOrder)
        || placement.rankOrder < 1 || placement.rankOrder > 100))) {
        setError("Pilih urutan peringkat antara 1 sampai 100 untuk setiap nomor kategori.");
        return;
      }
      changeStage("preview");
      return;
    }
    if (stage === "preview") changeStage("tiers");
  };

  const moveTier = (index, direction) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= tiers.length) return;
    const updated = [...tiers];
    [updated[index], updated[nextIndex]] = [updated[nextIndex], updated[index]];
    onTiersChange?.(updated);
  };

  const updateTierName = (tierId, name) => onTiersChange?.(tiers.map((tier) => (
    tier.id === tierId ? { ...tier, name } : tier
  )));
  const saveStage = async () => {
    setError("");
    if (stage === "tiers") {
      if (!tiers.length || tiers.some((tier) => !tier.name.trim())) {
        setError("Isi nama setiap tingkatan.");
        return;
      }
      if (await onSaveTiers?.()) setNotice("Tingkatan berhasil disimpan.");
      return;
    }
    if (stage === "categories" && (!draft.categories.length
      || draft.categories.some((category) => !category.name.trim() || !category.placements.length)
      || draft.categories.some((category) => category.placements.some((placement) =>
        !placement.name.trim())))) {
      setError("Isi nama kategori dan tambahkan minimal satu nomor juara pada setiap kategori.");
      return;
    }
    if (stage === "assignments" && flattenedPlacements.some((placement) => (
      (placement.scoreType !== MANUAL_VALUE && !scoreTypes.includes(placement.scoreType))
      || (placement.rankOrder !== MANUAL_VALUE && (!Number.isInteger(placement.rankOrder)
        || placement.rankOrder < 1 || placement.rankOrder > 100))
    ))) {
      setError("Pilih jenis nilai dan urutan peringkat untuk setiap nomor kategori.");
      return;
    }
    const saved = await save(stage === "preview");
    if (saved && stage !== "preview") setNotice("Perubahan pada langkah ini berhasil disimpan.");
  };

  const stageTitles = {
    tiers: "Atur tingkatan",
    categories: "Atur penamaan kategori peringkat",
    assignments: "Atur susunan kategori peringkat",
    preview: "Preview susunan kategori peringkat"
  };
  const stageOrder = RANKING_STAGES;
  const stageIndex = stageOrder.indexOf(stage);

  return <section className="scoring-wizard ranking-wizard">
    <div className="scoring-wizard-topbar">
      <button className="text-link" type="button" onClick={onReturnEventList}><ArrowLeft size={15} /> Kembali ke pilihan event</button>
      <span>{eventName}</span>
    </div>
    <header className="scoring-wizard-step-heading">
      <div><span className="eyebrow">LANGKAH {stageIndex + 1}</span><h3>{stageTitles[stage]}</h3>
        <p>{stage === "tiers" ? `Atur tingkatan untuk event ${eventName}.` : activeTier?.name || "Pilih tingkatan event."}</p>
      </div>
    </header>
    {error && <div className="form-alert form-alert-error" role="alert">{error}</div>}
    {notice && <p className="scoring-wizard-draft-notice" role="status">{notice}</p>}

    {stage === "tiers" && <div className="scoring-wizard-panel">
      <div className="ranking-tier-list">
        {tiers.map((tier, index) => {
          const configured = Array.isArray(tier.configuration?.settings?.rankingAwards?.categories)
            && tier.configuration.settings.rankingAwards.categories.length > 0;
          return <article className={`ranking-tier-card${tier.id === selectedTierId ? " is-selected" : ""}`} key={tier.id}>
          <label className="scoring-config-field">Tingkatan {index + 1}
            <select value={tier.id} disabled={tierBusy} onChange={(event) => setSelectedTierId(event.target.value)}>
              {tiers.map((option) => <option key={option.id} value={option.id}>{option.name}{option.system === "GRAND_FINAL" ? " · Grand Final" : ""}</option>)}
            </select>
            {tier.system === "GRAND_FINAL" && <span className="grand-final-badge">GRAND FINAL</span>}
          </label>
          <span className={`ranking-tier-config-status${configured ? " is-configured" : ""}`}>{configured ? "Sudah Diatur" : "Belum Diatur"}</span>
          <div className="ranking-tier-actions">
            <button className={`button button-outline button-small${selectedTierId === tier.id ? " is-selected" : ""}`} type="button" disabled={tierBusy || busy} onClick={() => setSelectedTierId(tier.id)}>
              {selectedTierId === tier.id ? <Check size={14} /> : <Pencil size={14} />}
              {selectedTierId === tier.id ? "Format tingkatan dipilih" : "Atur format tingkatan ini"}
            </button>
          </div>
        </article>;
        })}
      </div>
      <div className="scoring-wizard-actions">
        <button className="button button-primary button-small" type="button" disabled={tierBusy || !tiers.length} onClick={saveStage}><Save size={15} /> Simpan tingkatan</button>
      </div>
    </div>}

    {stage === "categories" && <div className="scoring-wizard-panel">
      <p className="ranking-step-help">Atur nama kategori kejuaraan dan nomor juara yang akan ditampilkan.</p>
      <section className="scoring-config-copy-tier" aria-label="Salin format kategori peringkat">
        <label className="scoring-config-field" htmlFor="copy-ranking-source-event">Sumber Format · Event
          <select id="copy-ranking-source-event" value={copySourceEventId} disabled={copySourceBusy || busy}
            onChange={(event) => { setCopySourceEventId(event.target.value); setError(""); }}>
            {events.map((event) => <option key={event.id} value={event.id}>{event.name}</option>)}
          </select>
        </label>
        <label className="scoring-config-field" htmlFor="copy-ranking-source-tier">Sumber Format · Tingkatan
          <select id="copy-ranking-source-tier" value={copySourceTierId} disabled={copySourceBusy || busy || !configuredCopySourceTiers.length}
            onChange={(event) => setCopySourceTierId(event.target.value)}>
            {configuredCopySourceTiers.length
              ? configuredCopySourceTiers.map((tier) => <option key={tier.id} value={tier.id}>{tier.name}</option>)
              : <option value="">{copySourceBusy ? "Memuat format..." : "Belum ada format peringkat tersimpan"}</option>}
          </select>
        </label>
        <div className="scoring-config-field">
          Salin Format ke
          <span>{eventName} · {activeTier?.name || "Pilih tingkatan tujuan"}</span>
          <button className="button button-outline button-small" type="button" disabled={copySourceBusy || busy || !copySourceTierId || !activeTier?.id}
            onClick={copyRankingFormat}><Copy size={14} /> Salin Format ke tingkatan ini</button>
        </div>
      </section>
      {draft.categories.map((category, categoryIndex) => <article className="ranking-category-card" key={category.id}>
        <div className="ranking-category-heading">
          <label className="scoring-config-field">Kategori {categoryIndex + 1}
            <input maxLength="80" value={category.name} onChange={(event) => updateCategory(category.id, { name: event.target.value })} />
          </label>
          <button className="icon-button danger-icon-button" type="button" aria-label={`Hapus ${category.name || `kategori ${categoryIndex + 1}`}`} onClick={() => setDraft((current) => ({
            ...current, categories: current.categories.filter((item) => item.id !== category.id)
          }))}><Trash2 size={15} /></button>
        </div>
        <div className="ranking-placement-list">
          {category.placements.map((placement, placementIndex) => <div className="ranking-placement-name-row" key={placement.id}>
            <label className="scoring-config-field">Nomor kategori {placementIndex + 1}
              <input maxLength="100" placeholder={`${category.name} ${placementIndex + 1}`} value={placement.name}
                onChange={(event) => updatePlacement(category.id, placement.id, { name: event.target.value })} />
            </label>
            <button className="icon-button danger-icon-button" type="button" aria-label={`Hapus nomor kategori ${placementIndex + 1}`} onClick={() => updateCategory(category.id, {
              placements: category.placements.filter((item) => item.id !== placement.id)
            })}><Trash2 size={15} /></button>
          </div>)}
        </div>
        <button className="button button-outline button-small" type="button" onClick={() => addPlacement(category.id)}><Plus size={15} /> Tambah nomor kategori</button>
      </article>)}
      <button className="button button-outline button-small ranking-add-category" type="button" onClick={addCategory}><Plus size={15} /> Tambah kategori</button>
      <button className="button button-primary button-small" type="button" disabled={busy || tierBusy} onClick={saveStage}><Save size={15} /> Simpan kategori</button>
    </div>}

    {stage === "assignments" && <div className="scoring-wizard-panel">
      <p className="ranking-step-help">Pilih jenis nilai dan urutan peringkat untuk setiap nomor kategori.</p>
      <div className="ranking-assignment-table-wrap">
        <table className="ranking-assignment-table">
          <thead><tr><th>Nama kategori</th><th>Nomor kategori</th><th>Jenis nilai</th><th>Urutan peringkat</th></tr></thead>
          <tbody>{draft.categories.flatMap((category) => category.placements.map((placement) => <tr key={placement.id}>
            <td>{category.name}</td>
            <td>{placement.name}</td>
            <td><label className="visually-hidden" htmlFor={`score-type-${placement.id}`}>Jenis nilai untuk {placement.name}</label>
              <select id={`score-type-${placement.id}`} value={placement.scoreType} onChange={(event) => updatePlacement(category.id, placement.id, { scoreType: event.target.value })}>
                <option value="">Pilih jenis nilai</option>
                {scoreTypes.map((type) => <option key={type} value={type}>{type}</option>)}
                <option value={MANUAL_VALUE}>Diinput manual di konfigurasi pengumuman</option>
              </select>
            </td>
            <td><label className="visually-hidden" htmlFor={`rank-order-${placement.id}`}>Urutan peringkat untuk {placement.name}</label>
              <select id={`rank-order-${placement.id}`} value={placement.rankOrder} onChange={(event) => updatePlacement(category.id, placement.id, {
                rankOrder: event.target.value ? Number(event.target.value) : ""
              })}>
                <option value="">Pilih peringkat</option>
                {Array.from({ length: 100 }, (_, index) => index + 1).map((rank) => <option key={rank} value={rank}>Peringkat {rank}</option>)}
                <option value={MANUAL_VALUE}>Diinput manual di konfigurasi pengumuman</option>
              </select>
            </td>
          </tr>))}</tbody>
        </table>
      </div>
      {!flattenedPlacements.length && <p className="empty-inline">Tambahkan nomor kategori pada langkah sebelumnya.</p>}
      <button className="button button-primary button-small" type="button" disabled={busy || tierBusy} onClick={saveStage}><Save size={15} /> Simpan susunan</button>
    </div>}

    {stage === "preview" && <div className="scoring-wizard-panel">
      <div className="ranking-preview-heading"><strong>{eventName}</strong><span>{activeTier?.name}</span></div>
      {draft.categories.map((category) => <section className="ranking-preview-category" key={category.id}>
        <h4>{category.name}</h4>
        <div className="ranking-preview-table-wrap">
          <table className="ranking-preview-table">
            <thead><tr><th>Nomor tampil</th><th>NAMA SEKOLAH/TIM</th><th>Total nilai</th><th>Jenis nilai</th><th className="championship-number-heading">NOMOR<br />KEJUARAAN</th></tr></thead>
            <tbody>{[...category.placements].sort((a, b) => {
              const aManual = draft.manualResults.find((result) => result.placementId === a.id);
              const bManual = draft.manualResults.find((result) => result.placementId === b.id);
              const aRank = a.rankOrder === MANUAL_VALUE || a.scoreType === MANUAL_VALUE
                ? Number(aManual?.displayNumber || a.rankOrder) : Number(a.rankOrder);
              const bRank = b.rankOrder === MANUAL_VALUE || b.scoreType === MANUAL_VALUE
                ? Number(bManual?.displayNumber || b.rankOrder) : Number(b.rankOrder);
              return (Number.isFinite(aRank) ? aRank : Number.MAX_SAFE_INTEGER)
                - (Number.isFinite(bRank) ? bRank : Number.MAX_SAFE_INTEGER);
            }).map((placement) => {
              const rankingId = rankingIdForType(placement.scoreType);
              const result = scoringRankings.find((ranking) => ranking.id === rankingId);
              const participant = result?.participants?.find((item) => item.rank === placement.rankOrder);
              const manual = draft.manualResults.find((entry) => entry.placementId === placement.id);
              const usesManual = placement.scoreType === MANUAL_VALUE || placement.rankOrder === MANUAL_VALUE;
              return <tr key={placement.id}>
                <td>{usesManual ? manual?.displayNumber || "—" : placement.rankOrder}</td>
                <td>{usesManual
                  ? manual?.schoolName || "—"
                  : formatSchoolTeamName(participant || {}) || "—"}</td>
                <td>{usesManual
                  ? manual?.totalScore || "—" : participant?.totalScore ?? participant?.total ?? "—"}</td>
                <td>{placement.scoreType === MANUAL_VALUE ? "Manual" : placement.scoreType}</td>
                <td>{placement.name}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>
      </section>)}
      <p className="ranking-preview-note">Data manual diisi melalui menu Konfigurasi Pengumuman. Nama peserta otomatis ditampilkan jika hasil peringkat tersedia.</p>
      <button className="button button-primary button-small" type="button" disabled={busy || tierBusy} onClick={saveStage}><Save size={15} /> Simpan konfigurasi peringkat</button>
    </div>}

    <footer className="scoring-wizard-footer">
      <button className="button button-outline button-small scoring-wizard-icon-action" type="button" title="Kembali" aria-label="Kembali" disabled={busy || tierBusy || stageIndex === 0} onClick={() => changeStage(stageOrder[stageIndex - 1])}><ArrowLeft size={16} /></button>
      <button className="button button-primary button-small scoring-wizard-icon-action" type="button" title="Berikutnya" aria-label="Berikutnya" disabled={busy || tierBusy} onClick={next}><ChevronRight size={17} /></button>
      <button className="button button-outline button-small scoring-wizard-icon-action" type="button" title="Simpan draft" aria-label="Simpan draft" onClick={saveDraft}><Save size={16} /></button>
      <button className="button button-outline button-small scoring-wizard-icon-action" type="button" title="Simpan dan kembali ke tingkatan" aria-label="Simpan dan kembali ke tingkatan" disabled={busy || tierBusy || stage === "tiers" || !activeTier?.id} onClick={() => saveAndNavigate("tiers")}><Layers3 size={16} /></button>
      <button className="button button-outline button-small scoring-wizard-icon-action" type="button" title="Simpan dan kembali ke pilihan event" aria-label="Simpan dan kembali ke pilihan event" disabled={busy || tierBusy || stage === "tiers" || !activeTier?.id} onClick={() => saveAndNavigate("events")}><CalendarDays size={16} /></button>
      <button className="button button-outline button-small scoring-wizard-icon-action" type="button" title="Simpan dan kembali ke dashboard admin" aria-label="Simpan dan kembali ke dashboard admin" disabled={busy || tierBusy || stage === "tiers" || !activeTier?.id} onClick={() => saveAndNavigate("dashboard")}><LayoutDashboard size={16} /></button>
    </footer>
  </section>;
}
