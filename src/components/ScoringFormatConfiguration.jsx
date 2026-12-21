import { Fragment, memo, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, Check, ChevronRight, Pencil, Plus, Save, Trash2
} from "lucide-react";
import AssignJudgeModal from "./AssignJudgeModal.jsx";
import JuriScoreTable from "./JuriScoreTable.jsx";
import { formatTimeInput } from "./TimeInput.jsx";
import { normalizeTieBreakerEntries } from "../utils/scoring-configuration.js";

const DEFAULT_SCORE_LEVELS = [
  { name: "KS", color: "#e36b6b", columnCount: 1 },
  { name: "K", color: "#e6c94b", columnCount: 2 },
  { name: "C", color: "#91a4f5", columnCount: 2 },
  { name: "B", color: "#7cdb91", columnCount: 2 },
  { name: "BS", color: "#66c957", columnCount: 1 }
];

const DEFAULT_FORMULA_TYPES = [
  "Nilai Akhir",
  "PBB Terbaik",
  "Varfor Terbaik",
  "Variasi Terbaik",
  "Formasi Terbaik",
  "Danton Terbaik",
  "Danton PBB Terbaik",
  "Danton Varfor Terbaik",
  "Kostum Terbaik",
  "Make Up Terbaik"
];

const BufferedInput = memo(function BufferedInput({
  as: Element = "input",
  value,
  onValueChange,
  onBlur,
  ...props
}) {
  const initialValue = value == null ? "" : String(value);
  const [buffer, setBuffer] = useState(initialValue);
  const bufferRef = useRef(initialValue);
  const timerRef = useRef(null);
  const onValueChangeRef = useRef(onValueChange);
  const onBlurRef = useRef(onBlur);
  onValueChangeRef.current = onValueChange;
  onBlurRef.current = onBlur;

  const flush = () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
      onValueChangeRef.current?.(bufferRef.current);
    }
  };

  useEffect(() => {
    if (!timerRef.current) {
      bufferRef.current = initialValue;
      setBuffer(initialValue);
    }
  }, [initialValue]);

  useEffect(() => () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      onValueChangeRef.current?.(bufferRef.current);
    }
  }, []);

  return <Element
    {...props}
    value={buffer}
    onChange={(event) => {
      const nextValue = event.target.value;
      bufferRef.current = nextValue;
      setBuffer(nextValue);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        onValueChangeRef.current?.(nextValue);
      }, 275);
    }}
    onBlur={(event) => {
      flush();
      onBlurRef.current?.(event);
    }}
    onKeyDown={(event) => {
      if (event.key === "Enter" && Element === "input") flush();
    }}
  />;
}, (previous, next) => {
  const keys = new Set([...Object.keys(previous), ...Object.keys(next)]);
  keys.delete("onValueChange");
  keys.delete("onBlur");
  return [...keys].every((key) => previous[key] === next[key]);
});

function normalizedFormulaType(value) {
  const normalized = String(value || "").trim().toLocaleLowerCase("id-ID");
  const aliases = {
    "nilai akhir": "Nilai Akhir",
    "pbb": "PBB Terbaik",
    "pbb terbaik": "PBB Terbaik",
    "varfor": "Varfor Terbaik",
    "varfor terbaik": "Varfor Terbaik",
    "variasi": "Variasi Terbaik",
    "variasi terbaik": "Variasi Terbaik",
    "formasi": "Formasi Terbaik",
    "formasi terbaik": "Formasi Terbaik",
    "danton": "Danton Terbaik",
    "danton terbaik": "Danton Terbaik",
    "danton pbb": "Danton PBB Terbaik",
    "danton pbb terbaik": "Danton PBB Terbaik",
    "danton varfor": "Danton Varfor Terbaik",
    "danton varfor terbaik": "Danton Varfor Terbaik",
    "kostum": "Kostum Terbaik",
    "kostum terbaik": "Kostum Terbaik",
    "make up": "Make Up Terbaik",
    "make up terbaik": "Make Up Terbaik"
  };
  return aliases[normalized] || String(value || "").trim();
}

const defaultConfiguration = () => ({
  categories: [],
  penalties: [],
  settings: {
    maxPerformanceTime: "",
    tieBreakers: { overall: null, categories: {}, entries: [] },
    scoreFormula: { categoryIds: [], subtractPenalties: true, formulas: [] },
    columnNames: { scoreLevels: DEFAULT_SCORE_LEVELS, headerTitle: "FORM PENILAIAN JURI" },
    announcement: { enabled: false, title: "", message: "" },
    rankingAwards: { categories: [], manualResults: [] },
    kejuaraanApproved: false
  }
});

function guessRankingGroup(name = "") {
  const normalized = name.toLocaleLowerCase("id-ID");
  if (normalized.includes("danton")) return "danton";
  if (normalized.includes("kostum") || normalized.includes("make up")) return "kostum";
  if (normalized.includes("varfor") || normalized.includes("variasi") || normalized.includes("formasi")) return "varfor";
  return "pbb";
}

function assignmentCategoryGroup(value = "") {
  const normalized = String(value).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleUpperCase("id-ID");
  if (normalized.includes("DANTON")) return "DANTON";
  if (normalized.includes("KOSTUM")) return "KOSTUM";
  if (normalized.includes("VARFOR") || normalized.includes("VARIASI") || normalized.includes("FORMASI")) return "VARFOR";
  if (normalized.includes("PBB")) return "PBB";
  return normalized;
}

function defaultScale() {
  return { minScore: 12, columnCount: 8, increment: 3 };
}

function expandScoreLevels(levels = []) {
  const expanded = [];
  for (const level of levels) {
    const count = Math.max(0, Math.min(101 - expanded.length, Number(level.columnCount) || 1));
    for (let index = 0; index < count; index += 1) expanded.push(level);
    if (expanded.length >= 101) break;
  }
  return expanded.length ? expanded : DEFAULT_SCORE_LEVELS;
}

function normalizedCategory(value) {
  return String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleUpperCase("id-ID");
}

function isLegacyCategoryGroup(value) {
  return ["PBB", "VARFOR", "DANTON", "KOSTUM"].includes(normalizedCategory(value));
}

function normalizeConfiguration(configuration) {
  const fallback = defaultConfiguration();
  const sourceCategories = Array.isArray(configuration?.categories) ? configuration.categories : fallback.categories;
  const categories = sourceCategories.filter((category) => category && typeof category === "object").map((category, index) => {
    const id = typeof category.id === "string" && category.id ? category.id : `category-${index + 1}`;
    const items = Array.isArray(category.items) ? category.items.filter((item) => typeof item === "string") : [];
    const rawGroups = Array.isArray(category.itemGroups) ? category.itemGroups : [];
    const itemGroups = rawGroups.map((group, groupIndex) => ({
      id: typeof group.id === "string" && group.id ? group.id : `group-${id}-${groupIndex + 1}`,
      name: typeof group.name === "string" && group.name.trim() ? group.name : `Bagian ${groupIndex + 1}`,
      items: Array.isArray(group.items) ? group.items.filter((item) => items.includes(item)) : []
    }));
    if (!itemGroups.length) itemGroups.push({ id: `group-${id}-1`, name: "Bagian 1", items: [...items] });
    const assigned = new Set(itemGroups.flatMap((group) => group.items));
    itemGroups[0].items.push(...items.filter((item) => !assigned.has(item)));
    const scoreScales = Object.fromEntries(items.map((item) => {
      const source = category.scoreScales?.[item] || {};
      return [item, {
        minScore: Number.isInteger(Number(source.minScore)) ? Number(source.minScore) : 0,
        columnCount: Number.isInteger(Number(source.columnCount)) ? Number(source.columnCount) : 8,
        increment: Number.isInteger(Number(source.increment)) && Number(source.increment) > 0 ? Number(source.increment) : 3
      }];
    }));
    return {
      ...category,
      id,
      name: typeof category.name === "string" ? category.name : `Unsur ${index + 1}`,
      rankingGroup: category.rankingGroup || guessRankingGroup(category.name),
      items,
      itemGroups,
      scoreScales,
      weights: category.weights && typeof category.weights === "object" ? category.weights : {}
    };
  });
  const rawSettings = configuration?.settings && typeof configuration.settings === "object" ? configuration.settings : {};
  const rawFormula = rawSettings.scoreFormula && typeof rawSettings.scoreFormula === "object" ? rawSettings.scoreFormula : {};
  const formulas = Array.isArray(rawFormula.formulas) && rawFormula.formulas.length
    ? rawFormula.formulas.map((formula) => ({ ...formula, type: normalizedFormulaType(formula.type) }))
    : [{
      id: "formula-overall",
      type: "Nilai Akhir",
      terms: [
        ...categories.map((category) => ({ id: `term-${category.id}`, kind: "category", value: category.id, operator: "+" })),
        ...(rawFormula.subtractPenalties === false ? [] : [{ id: "term-penalty-total", kind: "penalty", value: "total", operator: "-" }])
      ]
    }];
  const legacyTieBreakers = rawSettings.tieBreakers || {};
  const legacyTieCategories = legacyTieBreakers.categories || {};
  const tieEntries = Array.isArray(legacyTieBreakers.entries)
    ? normalizeTieBreakerEntries(legacyTieBreakers.entries).map((entry) => ({
      ...entry,
      type: normalizedFormulaType(entry.type)
    }))
    : DEFAULT_FORMULA_TYPES
      .flatMap((type) => {
        const selection = type === "Nilai Akhir"
          ? legacyTieBreakers.overall
          : legacyTieCategories[{
            "PBB Terbaik": "pbb",
            "Varfor Terbaik": "varfor",
            "Variasi Terbaik": "varfor",
            "Formasi Terbaik": "varfor",
            "Danton Terbaik": "danton",
            "Danton PBB Terbaik": "danton",
            "Danton Varfor Terbaik": "danton",
            "Kostum Terbaik": "kostum",
            "Make Up Terbaik": "kostum"
          }[type]];
        const selections = Array.isArray(selection) ? selection : selection ? [selection] : [];
        return selections.map((item, index) => ({ id: `tie-break-${type}-${index + 1}`, type, selection: item }));
      });
  const levels = Array.isArray(rawSettings.columnNames?.scoreLevels) ? rawSettings.columnNames.scoreLevels : DEFAULT_SCORE_LEVELS;
  return {
    ...fallback,
    ...(configuration || {}),
    categories,
    penalties: Array.isArray(configuration?.penalties)
      ? configuration.penalties.map((penalty, index) => ({
        ...penalty,
        id: penalty.id || `penalty-${index + 1}`,
        name: typeof penalty.name === "string" ? penalty.name : `Pinalti ${index + 1}`,
        value: Number.isInteger(Number(penalty.value)) ? Number(penalty.value) : 0
      }))
      : [],
    settings: {
      ...fallback.settings,
      ...rawSettings,
      tieBreakers: {
        overall: rawSettings.tieBreakers?.overall || null,
        categories: rawSettings.tieBreakers?.categories && typeof rawSettings.tieBreakers.categories === "object"
          ? rawSettings.tieBreakers.categories : {},
        entries: tieEntries
      },
      scoreFormula: {
        ...fallback.settings.scoreFormula,
        ...rawFormula,
        categoryIds: Array.isArray(rawFormula.categoryIds)
          ? rawFormula.categoryIds.filter((id) => categories.some((category) => category.id === id))
          : categories.map((category) => category.id),
        formulas
      },
      columnNames: {
        ...(rawSettings.columnNames || {}),
        scoreLevels: levels.map((level, index) => ({
          id: typeof level.id === "string" && level.id ? level.id : `score-level-${index + 1}`,
          name: typeof level.name === "string" ? level.name : DEFAULT_SCORE_LEVELS[index]?.name || `N${index + 1}`,
          color: typeof level.color === "string" ? level.color : DEFAULT_SCORE_LEVELS[index]?.color || "#dbeafe",
          columnCount: Number.isInteger(Number(level.columnCount)) && Number(level.columnCount) > 0
            ? Number(level.columnCount)
            : DEFAULT_SCORE_LEVELS[index]?.columnCount || 1
        }))
      },
      announcement: {
        ...fallback.settings.announcement,
        ...(rawSettings.announcement && typeof rawSettings.announcement === "object" ? rawSettings.announcement : {})
      },
      rankingAwards: {
        ...fallback.settings.rankingAwards,
        ...(rawSettings.rankingAwards && typeof rawSettings.rankingAwards === "object" ? rawSettings.rankingAwards : {}),
        categories: Array.isArray(rawSettings.rankingAwards?.categories) ? rawSettings.rankingAwards.categories : [],
        manualResults: Array.isArray(rawSettings.rankingAwards?.manualResults) ? rawSettings.rankingAwards.manualResults : []
      }
    }
  };
}

function parseTieBreaker(value) {
  if (value === "time") return { type: "time" };
  if (value.startsWith("category:")) return { type: "category", categoryId: value.slice(9) };
  if (value.startsWith("group:")) {
    const [, categoryId, groupId] = value.split(":");
    return { type: "group", categoryId, groupId };
  }
  return null;
}

function tieBreakerValue(selection) {
  if (selection?.type === "time") return "time";
  if (selection?.type === "category") return `category:${selection.categoryId}`;
  if (selection?.type === "group") return `group:${selection.categoryId}:${selection.groupId}`;
  return "";
}

function readStages(categories) {
  const categoryStages = categories.flatMap((category, categoryIndex) => {
    const categoryNumber = categoryIndex + 3;
    return [
      {
        key: `groups:${category.id}`,
        type: "groups",
        categoryId: category.id,
        displayNumber: categoryNumber,
        title: "Atur bagian penilaian",
        description: `Bagian pada tabel unsur ${category.name}`
      },
      ...category.itemGroups.map((group, groupIndex) => ({
        key: `items:${category.id}:${group.id}`,
        type: "items",
        categoryId: category.id,
        groupId: group.id,
        displayNumber: categoryNumber + groupIndex,
        title: "Atur item penilaian",
        description: `Item nilai untuk unsur ${category.name}, bagian ${group.name}`
      }))
    ];
  });
  const finalCategoryStep = categories.length
    ? Math.max(...categories.map((category, index) => index + 3 + Math.max(0, category.itemGroups.length - 1)))
    : 3;
  const fixedStepOffset = Math.max(6, finalCategoryStep + 1) - 6;
  return [
    { key: "tiers", type: "tiers", displayNumber: 1, title: "Atur tingkatan", description: "Nama tingkatan dan waktu tampil maksimal." },
    { key: "categories", type: "categories", displayNumber: 2, title: "Atur unsur penilaian", description: "Unsur penilaian yang digunakan pada tingkatan ini." },
    ...categoryStages,
    { key: "penalties", type: "penalties", displayNumber: 6 + fixedStepOffset, title: "Atur pinalti / punishment", description: "Pengurangan nilai." },
    { key: "formula", type: "formula", displayNumber: 7 + fixedStepOffset, title: "Pengaturan penjumlahan nilai", description: "Atur penjumlahan untuk mengetahui nilai akhir." },
    { key: "tie-break", type: "tie-break", displayNumber: 8 + fixedStepOffset, title: "Pengaturan tie break", description: "Pengaturan apabila ada nilai sama dari setiap unsur." },
    { key: "judges", type: "judges", displayNumber: 9 + fixedStepOffset, title: "Penugasan Dewan Juri", description: "Pengaturan penugasan juri untuk menilai unsur yang telah diatur." },
    { key: "preview", type: "preview", displayNumber: 10 + fixedStepOffset, title: "Edit Tabel Penilaian", description: "Atur tampilan tabel penilaian sebelum menerapkannya ke akun juri." }
  ];
}

async function request(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...options.headers },
    ...options
  });
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(data?.error || `Permintaan gagal (${response.status}).`);
  return data;
}

export default function ScoringFormatConfiguration({
  configuration, formats = [], tiers = [], sourceTiers = [], activeTier, eventId, eventName = "", formatId,
  onFormatChange, onSave, onApplyTierFormat, busy = false,
  announcementOnly = false, saveActionRef, onSaveActionReady, onConfigurationSaved, onTiersChange, onTierSelect,
  onSaveTiers, tierBusy = false, onReturnEventList, onReturnDashboard, wizardActionsRef, onWizardStateChange
}) {
  const [draft, setDraft] = useState(() => normalizeConfiguration(configuration));
  const [stageKey, setStageKey] = useState("tiers");
  const [formatName, setFormatName] = useState("Format Penilaian");
  const [newCategory, setNewCategory] = useState("");
  const [newPenalty, setNewPenalty] = useState({ name: "", value: "" });
  const [newItemName, setNewItemName] = useState("");
  const [newType, setNewType] = useState("");
  const [previewAssignments, setPreviewAssignments] = useState([]);
  const [editingScoreLevel, setEditingScoreLevel] = useState(null);
  const [editingTable, setEditingTable] = useState(false);
  const [selectedTierId, setSelectedTierId] = useState(activeTier?.id || "");
  const [copySourceTierId, setCopySourceTierId] = useState("");
  const [copyTargetTierId, setCopyTargetTierId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const initializedScope = useRef("");
  const saveRef = useRef(null);
  const storageKey = `scoring-config-draft:${eventId || "new"}:${activeTier?.id || "default"}`;
  const categories = draft.categories;
  const stages = useMemo(() => readStages(categories), [categories]);
  const stepIndex = Math.max(0, stages.findIndex((stage) => stage.key === stageKey));
  const stage = stages[stepIndex] || stages[0];
  const activeStageCategory = stage?.categoryId ? categories.find((category) => category.id === stage.categoryId) : null;
  const activeStageGroup = activeStageCategory?.itemGroups.find((group) => group.id === stage.groupId);
  const previewAssignmentViews = useMemo(() => previewAssignments.map((assignment, index) => {
    const assignedValues = new Set(assignment.assignedCategories || []);
    const assignedCategories = categories.map((category) => {
      const selectedGroups = category.itemGroups.filter((group) => (
        assignedValues.has(`scoring-assignment-group:${category.id}:${group.id}`)
        || assignedValues.has(category.id)
        || assignedValues.has(category.name)
        || [...assignedValues].some((value) => isLegacyCategoryGroup(value)
          && [category.id, category.name, category.rankingGroup]
            .some((candidate) => candidate && assignmentCategoryGroup(candidate) === normalizedCategory(value)))
      ));
      if (!selectedGroups.length) return null;
      const selectedItems = new Set(selectedGroups.flatMap((group) => group.items));
      return {
        ...category,
        items: category.items.filter((item) => selectedItems.has(item)),
        itemGroups: selectedGroups
      };
    }).filter(Boolean);
    if (!assignedCategories.length) return null;
    return {
      id: assignment.id || assignment.judgeId || `judge-${index + 1}`,
      judgeName: assignment.judge?.name || assignment.judge?.username || `Juri ${index + 1}`,
      categories: assignedCategories,
      columnCount: Math.max(1, ...assignedCategories.flatMap((category) =>
        category.items.map((item) => category.scoreScales[item]?.columnCount || defaultScale().columnCount)))
    };
  }).filter(Boolean), [categories, previewAssignments]);
  const configuredTiers = useMemo(() => sourceTiers.filter((tier) => {
    const categories = tier.configuration?.categories;
    return Array.isArray(categories) && categories.length > 0
      && categories.every((category) => Array.isArray(category.items) && category.items.length > 0);
  }), [sourceTiers]);
  const unconfiguredTiers = useMemo(() => sourceTiers.filter((tier) =>
    !configuredTiers.some((configuredTier) => configuredTier.id === tier.id)
  ), [sourceTiers, configuredTiers]);
  const selectedCopySourceId = configuredTiers.some((tier) => tier.id === copySourceTierId)
    ? copySourceTierId
    : configuredTiers[0]?.id || "";
  const selectedCopyTargetId = unconfiguredTiers.some((tier) => tier.id === copyTargetTierId)
    ? copyTargetTierId
    : unconfiguredTiers.find((tier) => tier.id === activeTier?.id)?.id || unconfiguredTiers[0]?.id || "";
  const availableFormulaTypes = DEFAULT_FORMULA_TYPES;
  const formulaTypes = useMemo(() => [...new Set([
    ...availableFormulaTypes,
    ...draft.settings.scoreFormula.formulas.map((formula) => normalizedFormulaType(formula.type)).filter(Boolean),
    ...(draft.settings.tieBreakers.entries || []).map((entry) => normalizedFormulaType(entry.type)).filter(Boolean)
  ])], [availableFormulaTypes, draft.settings.scoreFormula.formulas, draft.settings.tieBreakers.entries]);

  useEffect(() => {
    if (availableFormulaTypes.includes(newType)
      && !draft.settings.scoreFormula.formulas.some((formula) => formula.type === newType)) return;
    setNewType(availableFormulaTypes.find((type) =>
      !draft.settings.scoreFormula.formulas.some((formula) => formula.type === type)) || "");
  }, [availableFormulaTypes, draft.settings.scoreFormula.formulas, newType]);

  useEffect(() => {
    const scope = `${eventId || "new"}:${activeTier?.id || "default"}`;
    if (initializedScope.current === scope) return;
    initializedScope.current = scope;
    const normalized = normalizeConfiguration(configuration);
    setDraft(normalized);
    const firstStage = "tiers";
    setStageKey(firstStage);
    setError("");
    setNotice("");
    try {
      const saved = localStorage.getItem(`scoring-config-draft:${scope}`);
      if (!saved) return;
      const parsed = JSON.parse(saved);
      if (!parsed || typeof parsed !== "object" || !parsed.configuration) throw new Error("Struktur draft tidak valid.");
      setDraft(normalizeConfiguration(parsed.configuration));
      setStageKey(typeof parsed.stageKey === "string" ? parsed.stageKey : firstStage);
      if (typeof parsed.formatName === "string") setFormatName(parsed.formatName);
      if (typeof parsed.formatId === "string") onFormatChange?.(parsed.formatId);
      setNotice("Draft lokal dipulihkan.");
    } catch (draftError) {
      setError(`Draft konfigurasi tidak dapat dibaca: ${draftError.message}`);
    }
  }, [eventId, activeTier?.id, configuration, onFormatChange]);

  useEffect(() => {
    const selected = formats.find((format) => format.id === formatId);
    if (selected) setFormatName(selected.name);
  }, [formats, formatId]);

  useEffect(() => {
    if (activeTier?.id) setSelectedTierId(activeTier.id);
  }, [activeTier?.id]);

  useEffect(() => {
    if (!stages.some((item) => item.key === stageKey)) setStageKey(stages[0]?.key || "tiers");
  }, [stageKey, stages]);

  const updateCategory = (categoryId, update) => setDraft((current) => ({
    ...current,
    categories: current.categories.map((category) => category.id === categoryId
      ? (typeof update === "function" ? update(category) : { ...category, ...update })
      : category)
  }));
  const updateSettings = (update) => setDraft((current) => ({
    ...current, settings: { ...current.settings, ...update(current.settings) }
  }));

  const validateCurrentStage = () => {
    if (stage?.type === "tiers") {
      if (!tiers.length || tiers.some((tier) => !tier.name.trim())) return "Isi nama untuk setiap tingkatan.";
      if (tiers.some((tier) => tier.maxPerformanceTime && !/^\d{2}:[0-5]\d$/.test(tier.maxPerformanceTime))) {
        return "Waktu tampil maksimal harus berformat MM:SS.";
      }
    }
    if (stage?.type === "categories"
      && (!categories.length || categories.some((category) => category.name.trim().length < 2))) {
      return "Tambahkan minimal satu unsur dan isi nama minimal 2 karakter.";
    }
    if (stage?.type === "groups" && activeStageCategory) {
      const groupNames = activeStageCategory.itemGroups.map((group) => (
        group.name.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("id-ID")
      ));
      if (!activeStageCategory.itemGroups.length || groupNames.some((name) => !name)) {
        return `Isi minimal satu nama bagian untuk ${activeStageCategory.name}.`;
      }
      const duplicateName = groupNames.find((name, index) => groupNames.indexOf(name) !== index);
      if (duplicateName) {
        const duplicateGroup = activeStageCategory.itemGroups.find((group) => (
          group.name.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("id-ID") === duplicateName
        ));
        return `Nama bagian “${duplicateGroup?.name || duplicateName}” berulang pada ${activeStageCategory.name}. Ubah namanya sebelum melanjutkan.`;
      }
    }
    if (stage?.type === "items" && activeStageCategory && activeStageGroup) {
      const itemNames = activeStageGroup.items.map((item) => item.trim().toLocaleLowerCase("id-ID"));
      if (itemNames.some((name) => !name) || new Set(itemNames).size !== itemNames.length) {
        return `Isi nama item yang unik untuk ${activeStageCategory.name}, bagian ${activeStageGroup.name}.`;
      }
      const groupedItems = activeStageCategory.itemGroups.flatMap((group) => group.items);
      if (groupedItems.length !== activeStageCategory.items.length
        || activeStageCategory.items.some((item) => activeStageCategory.itemGroups.filter((group) => group.items.includes(item)).length !== 1)) {
        return `Pastikan setiap item pada ${activeStageCategory.name} masuk tepat ke satu bagian.`;
      }
    }
    if (stage?.type === "penalties" && draft.penalties.some((penalty) => (
      penalty.name.trim().length < 2 || !Number.isInteger(penalty.value) || penalty.value < 0
    ))) {
      return "Isi nama pinalti minimal 2 karakter dan pengurangan dalam bilangan bulat.";
    }
    if (stage?.type === "formula" && !draft.settings.scoreFormula.formulas.some((formula) => (
      formula.type === "Nilai Akhir" && formula.terms.some((term) => term.kind === "category")
    ))) {
      return "Tambahkan minimal satu unsur ke rumus Nilai Akhir.";
    }
    return "";
  };

  const validate = () => {
    if (!tiers.length || tiers.some((tier) => !tier.name.trim())) return "Isi nama untuk setiap tingkatan.";
    if (tiers.some((tier) => tier.maxPerformanceTime && !/^\d{2}:[0-5]\d$/.test(tier.maxPerformanceTime))) {
      return "Waktu tampil maksimal harus berformat MM:SS.";
    }
    if (!categories.length || categories.some((category) => !category.name.trim())) return "Tambahkan dan isi nama unsur penilaian.";
    for (const category of categories) {
      const itemNames = category.items.map((item) => item.trim().toLocaleLowerCase("id-ID"));
      const groupNames = category.itemGroups.map((group) => (
        group.name.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("id-ID")
      ));
      if (category.name.trim().length < 2) return "Nama unsur penilaian harus terdiri dari minimal 2 karakter.";
      if (!category.itemGroups.length || category.itemGroups.some((group) => !group.name.trim())) return `Isi nama bagian untuk ${category.name}.`;
      const duplicateGroupName = groupNames.find((name, index) => groupNames.indexOf(name) !== index);
      if (duplicateGroupName) return `Nama bagian “${category.itemGroups[groupNames.indexOf(duplicateGroupName)]?.name}” berulang pada ${category.name}.`;
      if (itemNames.some((name) => !name) || new Set(itemNames).size !== itemNames.length) return `Nama item pada ${category.name} tidak boleh kosong atau berulang.`;
      const groupedItems = category.itemGroups.flatMap((group) => group.items);
      if (groupedItems.length !== category.items.length
        || category.items.some((item) => category.itemGroups.filter((group) => group.items.includes(item)).length !== 1)) {
        return `Pastikan setiap item pada ${category.name} masuk tepat ke satu bagian.`;
      }
      for (const item of category.items) {
        const scale = category.scoreScales[item];
        if (!scale || !Number.isInteger(scale.minScore) || scale.minScore < 0
          || !Number.isInteger(scale.columnCount) || scale.columnCount < 1 || scale.columnCount > 101
          || !Number.isInteger(scale.increment) || scale.increment < 1
          || scale.minScore + (scale.columnCount - 1) * scale.increment > 100000) {
          return `Rentang nilai untuk item “${item}” pada ${category.name} tidak valid.`;
        }
      }
    }
    const scoreLevels = draft.settings.columnNames.scoreLevels;
    if (!scoreLevels.length || scoreLevels.some((level) => !level.name.trim()
      || !Number.isInteger(level.columnCount) || level.columnCount < 1 || level.columnCount > 101)) {
      return "Setiap aturan kolom harus memiliki nama dan jumlah kolom antara 1 sampai 101.";
    }
    if (scoreLevels.reduce((total, level) => total + level.columnCount, 0) > 101) {
      return "Jumlah seluruh kolom aturan tidak boleh melebihi 101.";
    }
    if (draft.penalties.some((penalty) => penalty.name.trim().length < 2)) return "Nama pinalti harus terdiri dari minimal 2 karakter.";
    if (!formatName.trim()) return "Isi nama format penilaian.";
    return "";
  };

  const save = async ({ validateAll = true } = {}) => {
    const validationError = validateAll ? validate() : validateCurrentStage();
    if (validationError) {
      setError(validationError);
      return false;
    }
    try {
      setError("");
      setNotice("");
      const formulas = draft.settings.scoreFormula.formulas.map((formula) => ({
        ...formula,
        terms: (formula.terms || []).map((term) => ({
          ...term,
          operator: term.kind === "penalty" ? "-" : "+"
        }))
      }));
      const selectedFormula = formulas.find((formula) => formula.type === "Nilai Akhir");
      const terms = selectedFormula?.terms || [];
      const nextTieBreakers = {
        overall: null,
        categories: {},
        entries: draft.settings.tieBreakers.entries
      };
      const tieSelectionsByType = new Map();
      nextTieBreakers.entries.forEach(({ type, selection }) => {
        if (!selection) return;
        if (!tieSelectionsByType.has(type)) tieSelectionsByType.set(type, []);
        tieSelectionsByType.get(type).push(selection);
      });
      const tieGroupByType = {
        "PBB Terbaik": "pbb",
        "Formasi Terbaik": "varfor",
        "Variasi Terbaik": "varfor",
        "Varfor Terbaik": "varfor",
        "Danton Terbaik": "danton",
        "Danton PBB Terbaik": "danton",
        "Danton Varfor Terbaik": "danton",
        "Kostum Terbaik": "kostum",
        "Make Up Terbaik": "kostum"
      };
      for (const [type, selections] of tieSelectionsByType) {
        const primarySelection = selections[0];
        if (type === "Nilai Akhir") nextTieBreakers.overall = primarySelection;
        const groupId = tieGroupByType[type];
        if (groupId) nextTieBreakers.categories[groupId] = primarySelection;
      }
      const nextDraft = {
        ...draft,
        settings: {
          ...draft.settings,
          tieBreakers: nextTieBreakers,
          scoreFormula: {
            ...draft.settings.scoreFormula,
            formulas,
            categoryIds: [...new Set(terms.filter((term) => term.kind === "category").map((term) => term.value))],
            subtractPenalties: terms.some((term) => term.kind === "penalty")
          }
        }
      };
      await onSave(formatName.trim(), nextDraft, formatId || "");
      onConfigurationSaved?.(eventId);
      localStorage.removeItem(storageKey);
      setNotice("Konfigurasi berhasil disimpan.");
      return true;
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Konfigurasi gagal disimpan.");
      return false;
    }
  };

  const saveCurrentStep = async () => {
    setError("");
    setNotice("");
    if (stage?.type === "tiers") {
      const saved = await onSaveTiers?.();
      if (saved) setNotice("Tingkatan berhasil disimpan ke event.");
      return Boolean(saved);
    }
    return save({ validateAll: stage?.type === "preview" });
  };

  saveRef.current = saveCurrentStep;
  useEffect(() => {
    if (!saveActionRef) return undefined;
    saveActionRef.current = () => saveRef.current?.();
    onSaveActionReady?.(true);
    return () => {
      saveActionRef.current = null;
      onSaveActionReady?.(false);
    };
  }, [saveActionRef, onSaveActionReady]);

  const selectTier = (nextTierId) => {
    setSelectedTierId(nextTierId);
  };

  const applyTierConfiguration = async () => {
    const sourceTier = configuredTiers.find((tier) => tier.id === selectedCopySourceId);
    const targetTier = unconfiguredTiers.find((tier) => tier.id === selectedCopyTargetId);
    if (!sourceTier || !targetTier) {
      setError("Pilih tingkatan sumber yang sudah diatur dan tingkatan tujuan yang belum diatur.");
      return;
    }
    setError("");
    try {
      await onApplyTierFormat?.(sourceTier.id, targetTier.id);
      setCopyTargetTierId("");
    } catch (applyError) {
      setError(applyError instanceof Error ? applyError.message : "Format gagal diterapkan ke tingkatan tujuan.");
    }
  };

  const applyToJudges = async () => {
    if (await save()) setStageKey("tiers");
  };

  const previous = () => {
    if (stepIndex > 0) setStageKey(stages[stepIndex - 1].key);
  };

  const next = async () => {
    setError("");
    setNotice("");
    if (stage?.type === "tiers") {
      if (!tiers.length || tiers.some((tier) => !tier.name.trim())) {
        setError("Isi nama setiap tingkatan.");
        return;
      }
      if (tiers.some((tier) => tier.maxPerformanceTime && !/^\d{2}:[0-5]\d$/.test(tier.maxPerformanceTime))) {
        setError("Waktu tampil maksimal harus berformat MM:SS.");
        return;
      }
      if (onSaveTiers && !(await onSaveTiers())) return;
      if (selectedTierId && selectedTierId !== activeTier?.id) {
        onTierSelect?.(selectedTierId);
        return;
      }
    }
    const stageError = validateCurrentStage();
    if (stageError) {
      setError(stageError);
      return;
    }
    if (stage?.type === "preview") return;
    if (stage?.type !== "tiers" && !(await save({ validateAll: false }))) return;
    setError("");
    setStageKey(stages[Math.min(stepIndex + 1, stages.length - 1)]?.key || stageKey);
  };

  if (wizardActionsRef) {
    wizardActionsRef.current = {
      previous,
      advance: next,
      save: saveCurrentStep,
      isLast: stage?.type === "preview"
    };
  }

  useEffect(() => {
    const lastStage = stages[stages.length - 1];
    onWizardStateChange?.({
      step: stage?.displayNumber || stepIndex + 1,
      total: lastStage?.displayNumber || stages.length,
      title: stage?.title || "Konfigurasi"
    });
  }, [onWizardStateChange, stageKey, stepIndex, stages, stage]);

  const addCategory = () => {
    const name = newCategory.trim();
    if (!name) return;
    const id = `category-${crypto.randomUUID()}`;
    setDraft((current) => ({
      ...current,
      categories: [...current.categories, {
        id, name, rankingGroup: guessRankingGroup(name), items: [],
        itemGroups: [{ id: `group-${id}-1`, name: "Bagian 1", items: [] }],
        scoreScales: {}, weights: {}
      }],
      settings: {
        ...current.settings,
        scoreFormula: {
          ...current.settings.scoreFormula,
          formulas: current.settings.scoreFormula.formulas.map((formula) => formula.type === "Nilai Akhir"
            ? { ...formula, terms: [...formula.terms, { id: `term-${id}`, kind: "category", value: id, operator: "+" }] }
            : formula)
        }
      }
    }));
    setNewCategory("");
  };

  const addItem = () => {
    const name = newItemName.trim();
    if (!name || !activeStageCategory || !activeStageGroup) return;
    if (activeStageCategory.items.some((item) => item.toLocaleLowerCase("id-ID") === name.toLocaleLowerCase("id-ID"))) {
      setError(`Item “${name}” sudah ada pada ${activeStageCategory.name}.`);
      return;
    }
    updateCategory(activeStageCategory.id, (category) => ({
      ...category,
      items: [...category.items, name],
      scoreScales: { ...category.scoreScales, [name]: defaultScale() },
      weights: { ...category.weights, [name]: 1 },
      itemGroups: category.itemGroups.map((group) => group.id === activeStageGroup.id
        ? { ...group, items: [...group.items, name] } : group)
    }));
    setNewItemName("");
    setError("");
  };

  const removeItem = (item) => {
    updateCategory(activeStageCategory.id, (category) => ({
      ...category,
      items: category.items.filter((name) => name !== item),
      itemGroups: category.itemGroups.map((group) => ({ ...group, items: group.items.filter((name) => name !== item) })),
      scoreScales: Object.fromEntries(Object.entries(category.scoreScales).filter(([name]) => name !== item))
    }));
  };

  const addPenalty = () => {
    const value = Number(newPenalty.value);
    if (!newPenalty.name.trim() || !Number.isInteger(value) || value < 0) {
      setError("Isi nama pinalti dan pengurangan nilai bilangan bulat.");
      return;
    }
    setDraft((current) => ({
      ...current,
      penalties: [...current.penalties, { id: `penalty-${crypto.randomUUID()}`, name: newPenalty.name.trim(), value }]
    }));
    setNewPenalty({ name: "", value: "" });
    setError("");
  };

  const addFormulaType = () => {
    const type = newType.trim();
    if (!type || draft.settings.scoreFormula.formulas.some((formula) => formula.type === type)) return;
    updateSettings((settings) => ({
      scoreFormula: {
        ...settings.scoreFormula,
        formulas: [...settings.scoreFormula.formulas, { id: `formula-${crypto.randomUUID()}`, type, terms: [] }]
      }
    }));
    setNewType(availableFormulaTypes.find((value) =>
      !draft.settings.scoreFormula.formulas.some((formula) => formula.type === value) && value !== type
    ) || "");
  };

  const patchFormula = (formulaId, update) => updateSettings((settings) => ({
    scoreFormula: {
      ...settings.scoreFormula,
      formulas: settings.scoreFormula.formulas.map((formula) => formula.id === formulaId ? { ...formula, ...update } : formula)
    }
  }));
  const toggleFormulaTerm = (formula, kind, value, checked) => {
    const terms = Array.isArray(formula.terms) ? formula.terms : [];
    const nextTerms = checked
      ? terms.some((term) => term.kind === kind && term.value === value)
        ? terms
        : [...terms, {
          id: `term-${crypto.randomUUID()}`,
          kind,
          value,
          operator: kind === "penalty" ? "-" : "+"
        }]
      : terms.filter((term) => term.kind !== kind || term.value !== value);
    patchFormula(formula.id, { terms: nextTerms });
  };

  const tieOptions = (entryId) => {
    const entries = draft.settings.tieBreakers.entries || [];
    const currentEntry = entries.find((entry) => entry.id === entryId);
    const usedSelections = new Set(entries
      .filter((entry) => entry.id !== entryId && entry.type === currentEntry?.type && entry.selection)
      .map((entry) => tieBreakerValue(entry.selection)));
    return <>
      <option value="">Pilih unsur/bagian/waktu</option>
      <option value="time" disabled={usedSelections.has("time")}>Waktu tampil (yang paling mendekati waktu maksimal)</option>
      {categories.map((category) => <optgroup key={category.id} label={category.name}>
        <option value={`category:${category.id}`} disabled={usedSelections.has(`category:${category.id}`)}>{category.name}</option>
        {category.itemGroups.map((group) => {
          const value = `group:${category.id}:${group.id}`;
          return <option key={group.id} value={value} disabled={usedSelections.has(value)}>{group.name}</option>;
        })}
      </optgroup>)}
    </>;
  };
  const tieBreakerOptionCount = 1 + categories.length
    + categories.reduce((count, category) => count + category.itemGroups.length, 0);

  const addTieBreaker = (type) => {
    const entries = draft.settings.tieBreakers.entries || [];
    const selectedType = type || formulaTypes.find((candidate) => !entries.some((entry) => entry.type === candidate));
    const typeEntries = entries.filter((entry) => entry.type === selectedType);
    if (!selectedType || typeEntries.length >= tieBreakerOptionCount || !formulaTypes.length) return;
    updateSettings((settings) => {
      const entriesForUpdate = [...settings.tieBreakers.entries];
      const lastIndex = entriesForUpdate.reduce((last, entry, index) => entry.type === selectedType ? index : last, -1);
      entriesForUpdate.splice(lastIndex + 1, 0, {
        id: `tie-break-${crypto.randomUUID()}`,
        type: selectedType,
        selection: null
      });
      return { tieBreakers: { ...settings.tieBreakers, entries: entriesForUpdate } };
    });
  };
  const changeTieBreakerType = (currentType, nextType) => updateSettings((settings) => ({
    tieBreakers: {
      ...settings.tieBreakers,
      entries: settings.tieBreakers.entries.map((entry) => (
        entry.type === currentType ? { ...entry, type: nextType } : entry
      ))
    }
  }));
  const tieBreakerGroups = [...new Set((draft.settings.tieBreakers.entries || []).map((entry) => entry.type))]
    .map((type) => ({
      type,
      entries: draft.settings.tieBreakers.entries.filter((entry) => entry.type === type)
    }));

  const manualRankingPlacements = (draft.settings.rankingAwards?.categories || []).flatMap((category) => (
    (category.placements || [])
      .filter((placement) => placement.scoreType === "manual" || placement.rankOrder === "manual")
      .map((placement) => ({ ...placement, categoryName: category.name }))
  ));
  const updateManualRankingResult = (placementId, field, value) => setDraft((current) => {
    const rankingAwards = current.settings.rankingAwards || { categories: [], manualResults: [] };
    const manualResults = Array.isArray(rankingAwards.manualResults) ? rankingAwards.manualResults : [];
    const existing = manualResults.find((result) => result.placementId === placementId);
    const nextResult = {
      placementId,
      displayNumber: "",
      schoolName: "",
      totalScore: "",
      ...existing,
      [field]: value
    };
    return {
      ...current,
      settings: {
        ...current.settings,
        rankingAwards: {
          ...rankingAwards,
          manualResults: existing
            ? manualResults.map((result) => result.placementId === placementId ? nextResult : result)
            : [...manualResults, nextResult]
        }
      }
    };
  });

  const announcement = <section className="scoring-wizard-panel">
    <label className="scoring-config-field scoring-wizard-toggle"><span>Tampilkan pada akun peserta</span>
      <input type="checkbox" checked={Boolean(draft.settings.announcement.enabled)} onChange={(event) => updateSettings((settings) => ({
        announcement: { ...settings.announcement, enabled: event.target.checked }
      }))} />
    </label>
    <label className="scoring-config-field">Judul pengumuman<BufferedInput maxLength="120" value={draft.settings.announcement.title} onValueChange={(value) => updateSettings((settings) => ({
      announcement: { ...settings.announcement, title: value }
    }))} /></label>
    <label className="scoring-config-field">Isi pengumuman<BufferedInput as="textarea" rows="4" maxLength="2000" value={draft.settings.announcement.message} onValueChange={(value) => updateSettings((settings) => ({
      announcement: { ...settings.announcement, message: value }
    }))} /></label>
    <section className="scoring-announcement-ranking">
      <h4>Hasil peringkat yang diinput manual</h4>
      <p className="ranking-step-help">Lengkapi nomor tampil, nama sekolah, dan total nilai untuk nomor kategori yang ditandai manual.</p>
      {manualRankingPlacements.length ? manualRankingPlacements.map((placement) => {
        const manual = draft.settings.rankingAwards.manualResults.find((result) => result.placementId === placement.id) || {};
        return <div className="scoring-announcement-ranking-row" key={placement.id}>
          <strong>{placement.categoryName} · {placement.name}</strong>
          <label className="scoring-config-field">Nomor tampil
            <BufferedInput maxLength="40" value={manual.displayNumber || ""} onValueChange={(value) => updateManualRankingResult(placement.id, "displayNumber", value)} />
          </label>
          <label className="scoring-config-field">NAMA SEKOLAH/TIM
            <BufferedInput maxLength="160" value={manual.schoolName || ""} onValueChange={(value) => updateManualRankingResult(placement.id, "schoolName", value)} />
          </label>
          <label className="scoring-config-field">Total nilai
            <BufferedInput inputMode="decimal" maxLength="20" value={manual.totalScore || ""} onValueChange={(value) => updateManualRankingResult(placement.id, "totalScore", value)} />
          </label>
        </div>;
      }) : <p className="empty-inline">Belum ada nomor kategori yang memakai input manual.</p>}
    </section>
    <button className="button button-primary button-small" type="button" disabled={busy} onClick={save}><Save size={15} /> Simpan pengumuman</button>
  </section>;

  if (announcementOnly) return <div className="scoring-config-stack">{error && <div className="form-alert form-alert-error" role="alert">{error}</div>}{announcement}</div>;

  let content = null;
  if (stage?.type === "tiers") content = <div className="scoring-wizard-panel">
    <div className="scoring-config-tier-head"><span>Nama tingkatan</span><span>Waktu tampil maksimal (MM:SS)</span><span>Format</span></div>
    <div className="scoring-config-tier-rows">{tiers.map((tier, index) => <div className={`scoring-config-tier-row${selectedTierId === tier.id ? " is-selected" : ""}`} key={tier.id}>
      <label className="scoring-config-field">Tingkatan {index + 1}
        <select value={tier.id} disabled={tierBusy} onChange={(event) => setSelectedTierId(event.target.value)}>
          {tiers.map((option) => <option key={option.id} value={option.id}>{option.name}{option.system === "GRAND_FINAL" ? " · Grand Final" : ""}</option>)}
        </select>
        {tier.system === "GRAND_FINAL" && <span className="grand-final-badge">GRAND FINAL</span>}
      </label>
      <label className="scoring-config-field">MM:SS
        <BufferedInput inputMode="numeric" maxLength="5" placeholder="mm:ss" value={tier.maxPerformanceTime || ""}
          onValueChange={(value) => onTiersChange?.((current) => current.map((item) => item.id === tier.id ? { ...item, maxPerformanceTime: formatTimeInput(value) } : item))} />
      </label>
      <div className="scoring-config-tier-format">
        <button className={`button button-outline button-small${selectedTierId === tier.id ? " is-selected" : ""}`} type="button" disabled={tierBusy || busy} onClick={() => selectTier(tier.id)}>
          {selectedTierId === tier.id ? <Check size={14} /> : <Pencil size={14} />}
          {selectedTierId === tier.id ? "Format tingkatan dipilih" : "Atur format tingkatan ini"}
        </button>
        <span className={`scoring-config-status${configuredTiers.some((item) => item.id === tier.id) ? " is-configured" : ""}`}>
          {configuredTiers.some((item) => item.id === tier.id) ? "Sudah diatur" : "Belum diatur"}
        </span>
      </div>
    </div>)}</div>
    {tiers.length > 1 && <div className="scoring-config-copy-tier">
      <label className="scoring-config-field" htmlFor="copy-scoring-source">Sumber format
        <select id="copy-scoring-source" value={selectedCopySourceId}
          disabled={!configuredTiers.length || busy} onChange={(event) => setCopySourceTierId(event.target.value)}>
          {configuredTiers.length
            ? configuredTiers.map((tier) => <option key={tier.id} value={tier.id}>{tier.name}</option>)
            : <option value="">Belum ada tingkatan dengan format selesai</option>}
        </select>
      </label>
      <label className="scoring-config-field" htmlFor="copy-scoring-target">Salin format ke
        <select id="copy-scoring-target" value={selectedCopyTargetId}
          disabled={!unconfiguredTiers.length || busy} onChange={(event) => setCopyTargetTierId(event.target.value)}>
          {unconfiguredTiers.length
            ? unconfiguredTiers.map((tier) => <option key={tier.id} value={tier.id}>{tier.name}</option>)
            : <option value="">Semua tingkatan sudah diatur</option>}
        </select>
      </label>
      <button className="button button-primary button-small scoring-tier-apply-icon" type="button" title="Terapkan salinan format" aria-label="Terapkan salinan format" disabled={!selectedCopySourceId || !selectedCopyTargetId || busy}
        onClick={applyTierConfiguration}>
        <Check size={16} />
      </button>
      <p>Sumber hanya menampilkan tingkatan dengan format selesai; tujuan hanya menampilkan tingkatan yang belum diatur.</p>
    </div>}
  </div>;
  if (stage?.type === "categories") content = <div className="scoring-wizard-panel">
    <div className="scoring-wizard-list">{categories.map((category, index) => <div className="scoring-config-edit-row" key={category.id}>
      <label className="scoring-config-field">Unsur penilaian {index + 1}<BufferedInput value={category.name} maxLength="80" onValueChange={(value) => updateCategory(category.id, {
        name: value, rankingGroup: guessRankingGroup(value)
      })} /></label>
      <button className="icon-button" type="button" aria-label={`Hapus unsur ${category.name}`} onClick={() => setDraft((current) => ({
          ...current,
          categories: current.categories.filter((item) => item.id !== category.id),
          settings: {
            ...current.settings,
            scoreFormula: {
              ...current.settings.scoreFormula,
              categoryIds: current.settings.scoreFormula.categoryIds.filter((id) => id !== category.id),
              formulas: current.settings.scoreFormula.formulas.map((formula) => ({
                ...formula,
                terms: formula.terms.filter((term) => !(term.kind === "category" && term.value === category.id))
              }))
            },
            tieBreakers: {
              ...current.settings.tieBreakers,
              overall: current.settings.tieBreakers.overall?.categoryId === category.id ? null : current.settings.tieBreakers.overall,
              categories: Object.fromEntries(Object.entries(current.settings.tieBreakers.categories)
                .filter(([id, selection]) => id !== category.id && selection?.categoryId !== category.id)),
              entries: current.settings.tieBreakers.entries.filter((entry) => entry.selection?.categoryId !== category.id)
            }
          }
        }))}><Trash2 size={15} /></button>
    </div>)}</div>
    <form className="scoring-config-add-row" onSubmit={(event) => { event.preventDefault(); addCategory(); }}>
      <BufferedInput value={newCategory} onValueChange={setNewCategory} placeholder="Nama unsur penilaian" aria-label="Nama unsur penilaian" />
      <button className="button button-outline button-small" type="submit"><Plus size={15} /> Tambah unsur</button>
    </form>
  </div>;
  if (stage?.type === "groups") content = <div className="scoring-wizard-panel">
      <section className="scoring-wizard-category">
      <h4>Bagian pada tabel — Unsur: {activeStageCategory?.name}</h4>
      {activeStageCategory?.itemGroups.map((group, groupIndex) => <div className="scoring-config-edit-row" key={group.id}>
        <label className="scoring-config-field">Bagian {groupIndex + 1}<BufferedInput value={group.name} maxLength="80" onValueChange={(value) => updateCategory(activeStageCategory.id, (current) => ({
          ...current, itemGroups: current.itemGroups.map((item) => item.id === group.id ? { ...item, name: value } : item)
        }))} /></label>
        <button className="icon-button danger-icon-button" type="button" aria-label={`Hapus bagian ${group.name}`} title="Hapus bagian" disabled={activeStageCategory.itemGroups.length <= 1} onClick={() => updateCategory(activeStageCategory.id, (current) => {
          const removed = current.itemGroups.find((item) => item.id === group.id);
          const remaining = current.itemGroups.filter((item) => item.id !== group.id).map((item) => ({ ...item, items: [...item.items] }));
          remaining[0].items.push(...(removed?.items || []));
          return { ...current, itemGroups: remaining };
        })}><Trash2 size={16} /></button>
      </div>)}
      <button className="button button-outline button-small" type="button" onClick={() => updateCategory(activeStageCategory.id, (current) => ({
        ...current, itemGroups: [...current.itemGroups, { id: `group-${crypto.randomUUID()}`, name: `Bagian ${current.itemGroups.length + 1}`, items: [] }]
      }))}><Plus size={15} /> Tambah bagian</button>
      </section>
  </div>;
  if (stage?.type === "items") content = <div className="scoring-wizard-panel">
    <section className="scoring-wizard-category">
      <h4>Unsur: {activeStageCategory?.name} <span aria-hidden="true">·</span> Bagian: {activeStageGroup?.name}</h4>
    </section>
    <div className="scoring-config-item-head"><span>Item penilaian</span><span>Jumlah kolom</span><span>Range angka antar kolom</span><span>Nilai terendah</span><span>Preview hasil kolom</span></div>
    {activeStageGroup?.items.map((item) => {
      const scale = activeStageCategory.scoreScales[item] || defaultScale();
      const preview = Array.from({ length: Math.min(scale.columnCount, 16) }, (_, index) => scale.minScore + index * scale.increment);
      return <div className="scoring-config-item-row" key={`${activeStageCategory.id}:${item}`}>
        <label className="scoring-config-field"><span className="visually-hidden">Item penilaian</span>
          <BufferedInput value={item} maxLength="120" onValueChange={(name) => {
            updateCategory(activeStageCategory.id, (category) => ({
              ...category,
              items: category.items.map((entry) => entry === item ? name : entry),
              itemGroups: category.itemGroups.map((group) => ({ ...group, items: group.items.map((entry) => entry === item ? name : entry) })),
              scoreScales: { ...Object.fromEntries(Object.entries(category.scoreScales).filter(([key]) => key !== item)), [name]: category.scoreScales[item] },
              weights: { ...Object.fromEntries(Object.entries(category.weights).filter(([key]) => key !== item)), [name]: category.weights[item] }
            }));
          }} /></label>
        <label className="scoring-config-field"><span className="visually-hidden">Jumlah kolom</span>
          <BufferedInput type="number" min="1" max="101" step="1" value={scale.columnCount} onValueChange={(value) => updateCategory(activeStageCategory.id, (category) => ({
            ...category, scoreScales: { ...category.scoreScales, [item]: { ...(category.scoreScales[item] || defaultScale()), columnCount: Number(value) || 1 } }
          }))} /></label>
        <label className="scoring-config-field"><span className="visually-hidden">Range angka antar kolom</span>
          <BufferedInput type="number" min="1" max="100000" step="1" value={scale.increment} onValueChange={(value) => updateCategory(activeStageCategory.id, (category) => ({
            ...category, scoreScales: { ...category.scoreScales, [item]: { ...(category.scoreScales[item] || defaultScale()), increment: Number(value) || 1 } }
          }))} /></label>
        <label className="scoring-config-field"><span className="visually-hidden">Nilai terendah</span>
          <BufferedInput type="number" min="0" max="100000" step="1" value={scale.minScore} onValueChange={(value) => updateCategory(activeStageCategory.id, (category) => ({
            ...category, scoreScales: { ...category.scoreScales, [item]: { ...(category.scoreScales[item] || defaultScale()), minScore: Number(value) || 0 } }
          }))} /></label>
        <div className="scoring-config-score-preview" aria-label={`Preview nilai untuk ${item}`}>{preview.map((value, index) => <span key={index}>{value}</span>)}</div>
        <button className="icon-button danger-icon-button" type="button" aria-label={`Hapus item ${item}`} onClick={() => removeItem(item)}><Trash2 size={15} /></button>
      </div>;
    })}
    <form className="scoring-config-add-row" onSubmit={(event) => { event.preventDefault(); addItem(); }}>
      <BufferedInput value={newItemName} onValueChange={setNewItemName} placeholder="Nama item penilaian" aria-label="Nama item penilaian" />
      <button className="button button-outline button-small" type="submit"><Plus size={15} /> Tambah item</button>
    </form>
  </div>;
  if (stage?.type === "penalties") content = <div className="scoring-wizard-panel">
    <div className="scoring-wizard-list">{draft.penalties.map((penalty, index) => <div className="scoring-config-penalty-row" key={penalty.id}>
      <label className="scoring-config-field">Nama pinalti {index + 1}<BufferedInput value={penalty.name} maxLength="100" onValueChange={(value) => setDraft((current) => ({
        ...current, penalties: current.penalties.map((item) => item.id === penalty.id ? { ...item, name: value } : item)
      }))} /></label>
      <label className="scoring-config-field">Pengurangan nilai<BufferedInput type="number" min="0" step="1" value={penalty.value} onValueChange={(value) => setDraft((current) => ({
        ...current, penalties: current.penalties.map((item) => item.id === penalty.id ? { ...item, value: Number(value) || 0 } : item)
      }))} /></label>
      <button className="button button-outline button-small" type="button" onClick={() => setDraft((current) => ({
        ...current, penalties: current.penalties.filter((item) => item.id !== penalty.id)
      }))}><Trash2 size={14} /> Hapus pinalti</button>
    </div>)}</div>
    <form className="scoring-config-add-row" onSubmit={(event) => { event.preventDefault(); addPenalty(); }}>
      <BufferedInput value={newPenalty.name} onValueChange={(value) => setNewPenalty((current) => ({ ...current, name: value }))} placeholder="Nama pinalti" />
      <BufferedInput type="number" min="0" step="1" value={newPenalty.value} onValueChange={(value) => setNewPenalty((current) => ({ ...current, value }))} placeholder="Pengurangan nilai" />
      <button className="button button-outline button-small" type="submit"><Plus size={15} /> Tambah jenis pinalti</button>
    </form>
  </div>;
  if (stage?.type === "formula") content = <div className="scoring-wizard-panel">
    {draft.settings.scoreFormula.formulas.map((formula) => <section className="scoring-wizard-formula-row" key={formula.id}>
      <label className="scoring-config-field">Jenis nilai
        <select value={formula.type} onChange={(event) => patchFormula(formula.id, { type: event.target.value })}>
          {[...formulaTypes, ...(formulaTypes.includes(formula.type) ? [] : [formula.type])].map((type) => <option key={type}>{type}</option>)}
        </select>
      </label>
      {(() => {
        const terms = Array.isArray(formula.terms) ? formula.terms : [];
        return <details className="scoring-formula-picker">
          <summary>{terms.length ? `${terms.length} komponen dipilih` : "Pilih komponen penjumlahan"}</summary>
          <div className="scoring-formula-options">
            {categories.map((category) => <label key={category.id}>
              <input
                type="checkbox"
                checked={terms.some((term) => term.kind === "category" && term.value === category.id)}
                onChange={(event) => toggleFormulaTerm(formula, "category", category.id, event.target.checked)}
              />
              <span>{category.name}</span>
            </label>)}
            <label>
              <input
                type="checkbox"
                checked={terms.some((term) => term.kind === "penalty" && term.value === "total")}
                onChange={(event) => toggleFormulaTerm(formula, "penalty", "total", event.target.checked)}
              />
              <span>Total pinalti (otomatis dikurangi)</span>
            </label>
            {!categories.length && <small>Belum ada komponen penilaian.</small>}
          </div>
        </details>;
      })()}
    </section>)}
    <div className="scoring-config-add-row">
      <select value={newType} onChange={(event) => setNewType(event.target.value)} aria-label="Pilih jenis nilai">
        {availableFormulaTypes.filter((type) => !draft.settings.scoreFormula.formulas.some((formula) => formula.type === type)).map((type) => <option key={type}>{type}</option>)}
      </select>
      <button className="button button-outline button-small" type="button" onClick={addFormulaType} disabled={!newType}><Plus size={15} /> Tambah jenis nilai</button>
    </div>
  </div>;
  if (stage?.type === "tie-break") content = <div className="scoring-wizard-panel scoring-tie-break-panel">
    <p className="scoring-tie-break-intro">
      Atur prioritas pembanding secara berurutan. Jika nilai masih seri pada aturan pertama, sistem akan memeriksa aturan berikutnya.
    </p>
    <div className="scoring-tie-break-list">
      {tieBreakerGroups.map(({ type, entries }, groupIndex) => {
        const lastEntry = entries[entries.length - 1];
        const canAddFollowing = Boolean(lastEntry?.selection) && entries.length < tieBreakerOptionCount;
        return <div className="scoring-config-tie-row" key={type}>
          <span className="scoring-tie-break-order" aria-label={`Kelompok tie-break ${groupIndex + 1}`}>{groupIndex + 1}</span>
          <label className="scoring-config-field scoring-tie-break-type">Jika nilai seri pada
            <select value={type} onChange={(event) => changeTieBreakerType(type, event.target.value)}>
              {formulaTypes.map((formulaType) => {
                const usedByAnotherGroup = tieBreakerGroups.some((group) => group.type === formulaType && group.type !== type);
                return <option key={formulaType} value={formulaType} disabled={usedByAnotherGroup}>{formulaType}</option>;
              })}
            </select>
          </label>
          <div className="scoring-tie-break-chain" aria-label={`Urutan pembanding untuk ${type}`}>
            {entries.map((entry, index) => <div className="scoring-tie-break-chain-item" key={entry.id}>
              <span className="scoring-tie-break-chain-order">Pembanding {index + 1}</span>
              <label className="scoring-config-field">
                <span className="sr-only">Pembanding {index + 1} untuk {type}</span>
                <select value={tieBreakerValue(entry.selection)} onChange={(event) => updateSettings((settings) => ({
                  tieBreakers: { ...settings.tieBreakers, entries: settings.tieBreakers.entries.map((item) => item.id === entry.id
                    ? { ...item, selection: parseTieBreaker(event.target.value) } : item) }
                }))}>{tieOptions(entry.id)}</select>
              </label>
              <button className="icon-button scoring-tie-remove" type="button" aria-label={`Hapus pembanding ${index + 1} untuk ${type}`} onClick={() => updateSettings((settings) => ({
                tieBreakers: { ...settings.tieBreakers, entries: settings.tieBreakers.entries.filter((item) => item.id !== entry.id) }
              }))}><Trash2 size={14} /></button>
              {index < entries.length - 1 && <span className="scoring-tie-chain-arrow" aria-hidden="true">→</span>}
            </div>)}
            <button className="scoring-tie-chain-add" type="button" aria-label={`Tambah pembanding lanjutan untuk ${type}`} title="Tambah pembanding berikutnya" disabled={!canAddFollowing} onClick={() => addTieBreaker(type)}>
              <Plus size={16} /><span>Tambah</span>
            </button>
          </div>
          {entries.length === 0 && <span className="scoring-tie-break-empty">Belum ada pembanding.</span>}
        </div>;
      })}
      {!draft.settings.tieBreakers.entries.length && <p className="scoring-tie-break-empty">Belum ada aturan tie-break. Tambahkan aturan untuk menentukan pembanding saat nilai seri.</p>}
    </div>
    <div className="scoring-wizard-actions">
      <button className="button button-outline button-small" type="button" disabled={!formulaTypes.some((type) => !(draft.settings.tieBreakers.entries || []).some((entry) => entry.type === type))} onClick={() => addTieBreaker()}>
        <Plus size={15} /> Tambah jenis tie-break
      </button>
    </div>
  </div>;
  if (stage?.type === "judges") content = <div className="scoring-wizard-panel">
    <AssignJudgeModal
      initialEventId={eventId}
      inline
      configuredCategories={categories}
      onAssignmentsChange={setPreviewAssignments}
      beforeSaveAssignment={async () => {
        const saved = await save();
        if (!saved) throw new Error("Konfigurasi penilaian belum tersimpan. Periksa dan lengkapi konfigurasi sebelum menyimpan penugasan juri.");
      }}
    />
  </div>;
  if (stage?.type === "preview") content = <div className="scoring-wizard-panel">
    <section className="scoring-preview-section">
      {previewAssignmentViews.length ? previewAssignmentViews.map((assignment) => {
        const scoreColumnLabels = Array.from({ length: assignment.columnCount }, (_, index) => {
          const level = expandScoreLevels(draft.settings.columnNames.scoreLevels)[index];
          return { name: level?.name || `Nilai ${index + 1}`, color: level?.color || "" };
        });
        const previewCategories = assignment.categories.map((category) => ({
          id: category.id,
          name: category.name,
          fields: category.items.map((item) => {
            const scale = category.scoreScales[item] || defaultScale();
            return {
              id: `${category.id}:${item}`,
              name: item,
              minScore: scale.minScore,
              maxScore: scale.minScore + (scale.columnCount - 1) * scale.increment,
              weight: category.weights?.[item] ?? 1,
              scoreColumns: Array.from({ length: assignment.columnCount }, (_, scoreIndex) => {
                if (scoreIndex >= scale.columnCount) return null;
                const level = expandScoreLevels(draft.settings.columnNames.scoreLevels)[scoreIndex];
                const value = scale.minScore + scoreIndex * scale.increment;
                if (value === 0) return null;
                return {
                  value,
                  levelName: level?.name || `Nilai ${scoreIndex + 1}`,
                  color: level?.color || ""
                };
              })
            };
          })
        }));
        return <div className="scoring-preview-assignment" key={assignment.id}>
        <div className="scoring-preview-juri-header">
          <img src="/branding/rekap-baris-symbol.png" alt="Rekap Baris" decoding="async" />
          <div className="scoring-preview-juri-identity"><small>{draft.settings.columnNames.headerTitle || "FORM PENILAIAN JURI"}</small><strong>{eventName}</strong><span>{activeTier?.name || "Tingkatan"}</span><span>Nama Peserta</span></div>
          <div className="scoring-preview-juri-meta"><span><small>JURI</small><strong>{assignment.judgeName}</strong></span><span className="scoring-preview-number"><small>NOMOR TAMPIL</small><strong>10</strong></span></div>
        </div>
        <JuriScoreTable
          categories={previewCategories}
          scoreColumnCount={assignment.columnCount}
          scoreColumnLabels={scoreColumnLabels}
          values={{}}
          reasons={{}}
          readOnly
        />
      </div>;
      }) : <p className="scoring-preview-empty">Belum ada unsur yang ditugaskan kepada juri. Atur penugasan juri untuk menampilkan preview.</p>}
    </section>
    <section className="scoring-config-score-levels" aria-labelledby="score-level-heading">
      <div className="scoring-config-score-levels-heading">
        <div>
          <h4 id="score-level-heading">Edit Tabel Penilaian</h4>
          <p>Atur berapa kolom yang memakai setiap kategori nilai. Contoh: KS = 1 kolom, K = 2 kolom.</p>
        </div>
        <button className="button button-outline button-small" type="button" onClick={() => setEditingTable((current) => !current)}>
          <Pencil size={15} />{editingTable ? "Selesai Edit" : "Edit Tabel"}
        </button>
        <button className="button button-outline button-small" type="button" onClick={() => {
          const nextIndex = draft.settings.columnNames.scoreLevels.length;
          updateSettings((settings) => ({
            columnNames: {
              ...settings.columnNames,
              scoreLevels: [...settings.columnNames.scoreLevels, {
                id: `score-level-${crypto.randomUUID()}`,
                name: `Nilai ${nextIndex + 1}`,
                color: "#dbeafe",
                columnCount: 1
              }]
            }
          }));
          setEditingScoreLevel(nextIndex);
        }}><Plus size={15} /> Tambah aturan</button>
      </div>
      <label className="scoring-config-field scoring-table-header-input">Kop tabel penilaian
        <BufferedInput maxLength={120} value={draft.settings.columnNames.headerTitle || "FORM PENILAIAN JURI"} onValueChange={(value) => updateSettings((settings) => ({
          columnNames: { ...settings.columnNames, headerTitle: value }
        }))} />
      </label>
      <div className="scoring-config-level-table-wrap">
        <table className="scoring-config-level-table">
          <thead><tr><th>Nama kolom</th><th>Warna</th><th>Jumlah kolom</th><th>Aksi</th></tr></thead>
          <tbody>{draft.settings.columnNames.scoreLevels.map((level, index) => {
            const editing = editingTable || editingScoreLevel === index;
            return <tr key={level.id}>
              <td>{editing
                ? <BufferedInput aria-label={`Nama aturan kolom ${index + 1}`} value={level.name} maxLength={24} onValueChange={(value) => updateSettings((settings) => ({
                  columnNames: { ...settings.columnNames, scoreLevels: settings.columnNames.scoreLevels.map((item, itemIndex) => itemIndex === index ? { ...item, name: value } : item) }
                }))} />
                : <strong>{level.name}</strong>}</td>
              <td>{editing
                ? <input type="color" aria-label={`Warna ${level.name}`} value={level.color} onChange={(event) => updateSettings((settings) => ({
                  columnNames: { ...settings.columnNames, scoreLevels: settings.columnNames.scoreLevels.map((item, itemIndex) => itemIndex === index ? { ...item, color: event.target.value } : item) }
                }))} />
                : <span className="scoring-config-color-chip" style={{ backgroundColor: level.color }} aria-label={`Warna ${level.name}`} />}</td>
              <td>{editing
                ? <BufferedInput className="scoring-config-column-count" aria-label={`Jumlah kolom ${level.name}`} type="number" min="1" max="101" step="1" value={level.columnCount} onValueChange={(value) => updateSettings((settings) => ({
                  columnNames: { ...settings.columnNames, scoreLevels: settings.columnNames.scoreLevels.map((item, itemIndex) => itemIndex === index ? { ...item, columnCount: Math.max(1, Math.min(101, Number(value) || 1)) } : item) }
                }))} />
                : <span>{level.columnCount} kolom</span>}</td>
              <td><div className="scoring-config-level-actions">
                {editing
                  ? <button className="icon-button" type="button" aria-label={`Selesai mengedit ${level.name}`} onClick={() => setEditingScoreLevel(null)}><Check size={16} /></button>
                  : <button className="icon-button" type="button" aria-label={`Edit ${level.name}`} onClick={() => setEditingScoreLevel(index)}><Pencil size={15} /></button>}
                <button className="icon-button danger-icon-button" type="button" aria-label={`Hapus aturan ${level.name}`} disabled={draft.settings.columnNames.scoreLevels.length <= 1} onClick={() => {
                  updateSettings((settings) => ({
                    columnNames: { ...settings.columnNames, scoreLevels: settings.columnNames.scoreLevels.filter((_, itemIndex) => itemIndex !== index) }
                  }));
                  setEditingScoreLevel((current) => current === index ? null : current > index ? current - 1 : current);
                }}><Trash2 size={15} /></button>
              </div></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </section>
    <button className="button button-primary scoring-preview-apply" type="button" title="Terapkan konfigurasi aktif ke penilaian juri" disabled={busy} onClick={applyToJudges}>
      <Check size={17} />Terapkan ke Penilaian Juri
    </button>
  </div>;

  return <section className="scoring-wizard">
    <div className="scoring-wizard-topbar">
      <button className="text-link" type="button" onClick={onReturnEventList}><ArrowLeft size={15} /> Kembali</button>
      <span>{activeTier?.name || "Konfigurasi tingkatan"}</span>
    </div>
    <header className="scoring-wizard-step-heading">
      <div><span className="eyebrow">LANGKAH {stage?.displayNumber || stepIndex + 1}</span><h3>{stage?.title}</h3><p>{stage?.description}</p></div>
    </header>
    {error && <div className="form-alert form-alert-error" role="alert">{error}</div>}
    {notice && <p className="scoring-wizard-draft-notice" role="status">{notice}</p>}
    {content}
  </section>;
}
