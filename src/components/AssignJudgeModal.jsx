import { useEffect, useMemo, useState } from "react";
import {
  Award, CalendarDays, Check, ChevronDown, ClipboardCheck, ClipboardList, LoaderCircle, Plus,
  Shirt, ShieldCheck, Swords, UserRound, UsersRound, X
} from "lucide-react";
import DashboardConfigModal from "./DashboardConfigModal.jsx";

const CATEGORY_OPTIONS = [
  { id: "PBB", label: "PBB", color: "blue", icon: ShieldCheck },
  { id: "VARFOR", label: "Variasi & Formasi", color: "cyan", icon: Swords },
  { id: "DANTON", label: "Danton", color: "gold", icon: Award },
  { id: "KOSTUM", label: "Kostum", color: "purple", icon: Shirt },
];

function categoryGroup(value) {
  const normalized = String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleUpperCase("id-ID");
  if (normalized.includes("DANTON")) return "DANTON";
  if (normalized.includes("KOSTUM")) return "KOSTUM";
  if (normalized.includes("VARFOR") || normalized.includes("VARIASI") || normalized.includes("FORMASI")) return "VARFOR";
  if (normalized.includes("PBB")) return "PBB";
  return normalized;
}

function selectedCategoryIds(values = [], categories = []) {
  const selected = new Set();
  for (const value of values) {
    const normalized = String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleUpperCase("id-ID");
    const exact = categories.filter((category) => [category.id, category.name]
      .some((candidate) => String(candidate || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleUpperCase("id-ID") === normalized));
    if (exact.length) {
      exact.forEach((category) => selected.add(category.id));
      continue;
    }
    categories.filter((category) => category.parentCategoryId === value)
      .forEach((category) => selected.add(category.id));
    if (["PBB", "VARFOR", "DANTON", "KOSTUM"].includes(normalized)) {
      categories.filter((category) => [category.id, category.name, category.rankingGroup]
        .some((candidate) => candidate && categoryGroup(candidate) === normalized))
        .forEach((category) => selected.add(category.id));
    }
  }
  return [...selected];
}

function buildSelectableCategories(categories = []) {
  return categories.flatMap((category) => {
    if (category.selectionType === "group") return [{
      id: category.id,
      label: category.name || category.id,
      color: "blue",
      icon: ClipboardCheck,
      parentCategoryId: category.parentCategoryId
    }];
    if (Array.isArray(category.itemGroups) && category.itemGroups.length) {
      return category.itemGroups.map((group) => ({
        id: `scoring-assignment-group:${category.id}:${group.id}`,
        label: group.name,
        color: "blue",
        icon: ClipboardCheck,
        parentCategoryId: category.id
      }));
    }
    return [{
      id: category.id,
      label: category.name || category.id,
      color: "blue",
      icon: ClipboardCheck,
      parentCategoryId: category.parentCategoryId
    }];
  });
}

async function request(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...options.headers },
    ...options,
  });
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) {
    const message = typeof data?.error === "string" ? data.error : data?.error?.message;
    throw new Error(message || `Permintaan gagal (${response.status}).`);
  }
  return data;
}

export default function AssignJudgeModal({
  initialEventId = "",
  inline = false,
  onAssignmentsChange,
  configuredCategories = null,
  beforeSaveAssignment,
}) {
  const [open, setOpen] = useState(inline);
  const [events, setEvents] = useState([]);
  const [eventId, setEventId] = useState(initialEventId);
  const [judges, setJudges] = useState([]);
  const [categories, setCategories] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [judgeId, setJudgeId] = useState("");
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [assignmentRows, setAssignmentRows] = useState([]);
  const [openCategoryDropdown, setOpenCategoryDropdown] = useState("");
  const [categoryDropdownOpensUp, setCategoryDropdownOpensUp] = useState(false);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [loadingAssignment, setLoadingAssignment] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const activeCategories = configuredCategories ?? categories;
  const selectableCategories = useMemo(() => buildSelectableCategories(
    activeCategories.filter((category) => typeof category.id === "string" && category.id)
  ), [activeCategories]);

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    setLoadingEvents(true);
    setError("");
    request("/admin/events?status=APPROVED")
      .then((result) => {
        if (!active) return;
        const activeEvents = (result.events || []).filter((event) => event.status === "APPROVED");
        setEvents(activeEvents);
        const preferred = activeEvents.some((event) => event.id === initialEventId)
          ? initialEventId
          : activeEvents[0]?.id || "";
        setEventId((current) => activeEvents.some((event) => event.id === current) ? current : preferred);
      })
      .catch((loadError) => { if (active) setError(loadError.message); })
      .finally(() => { if (active) setLoadingEvents(false); });
    return () => { active = false; };
  }, [open, initialEventId]);

  useEffect(() => {
    if (!open || !eventId) {
      setJudges([]);
      setCategories([]);
      setAssignments([]);
      setJudgeId("");
      setSelectedCategories([]);
      setAssignmentRows([]);
      onAssignmentsChange?.([]);
      return undefined;
    }
    let active = true;
    setLoadingAssignment(true);
    setError("");
    setNotice("");
    setJudgeId("");
    setSelectedCategories([]);
    request(`/admin/events/${encodeURIComponent(eventId)}/judge-assignments`)
      .then((result) => {
        if (!active) return;
        setJudges(result.judges || []);
        const eventCategories = result.categories || [];
        setCategories(eventCategories);
        setAssignments(result.assignments || []);
        onAssignmentsChange?.(result.assignments || []);
        const sourceCategories = buildSelectableCategories(configuredCategories ?? eventCategories);
        const rows = (result.assignments || []).map((assignment) => ({
          id: assignment.id || `${assignment.judgeId}:${crypto.randomUUID()}`,
          judgeId: assignment.judgeId,
          categories: selectedCategoryIds(assignment.assignedCategories || [], sourceCategories)
        }));
        setAssignmentRows(rows.length ? rows : [{ id: crypto.randomUUID(), judgeId: "", categories: [] }]);
      })
      .catch((loadError) => { if (active) setError(loadError.message); })
      .finally(() => { if (active) setLoadingAssignment(false); });
    return () => { active = false; };
  }, [open, eventId, onAssignmentsChange, configuredCategories]);

  useEffect(() => {
    if (!judgeId) {
      setSelectedCategories([]);
      return;
    }
    const current = assignments.find((assignment) => assignment.judgeId === judgeId);
    setSelectedCategories(selectedCategoryIds(current?.assignedCategories || [], selectableCategories));
  }, [assignments, selectableCategories, judgeId]);

  const close = () => {
    if (saving) return;
    setOpen(false);
    setError("");
    setNotice("");
  };

  const toggleCategory = (categoryId) => {
    setSelectedCategories((current) => current.includes(categoryId)
      ? current.filter((value) => value !== categoryId)
      : [...current, categoryId]);
    setNotice("");
  };

  const save = async () => {
    if (!eventId || !judgeId || selectedCategories.length === 0) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await beforeSaveAssignment?.();
      const result = await request("/admin/assign-judge", {
        method: "POST",
        body: JSON.stringify({ eventId, judgeId, assignedCategories: selectedCategories }),
      });
      setAssignments(result.assignments || []);
      onAssignmentsChange?.(result.assignments || []);
      setNotice("Penugasan Dewan Juri berhasil disimpan.");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  const saveInline = async () => {
    if (assignmentRows.some((row) => !row.judgeId || !row.categories?.length)) {
      setError("Pilih juri dan minimal satu bagian penilaian pada setiap baris.");
      return;
    }
    const grouped = new Map();
    assignmentRows.forEach((row) => {
      grouped.set(row.judgeId, [...new Set([...(grouped.get(row.judgeId) || []), ...row.categories])]);
    });
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await beforeSaveAssignment?.();
      let result;
      for (const [selectedJudgeId, assignedCategories] of grouped) {
        result = await request("/admin/assign-judge", {
          method: "POST",
          body: JSON.stringify({ eventId, judgeId: selectedJudgeId, assignedCategories: [...new Set(assignedCategories)] })
        });
      }
      setAssignments(result?.assignments || []);
      onAssignmentsChange?.(result?.assignments || []);
      setNotice("Penugasan Dewan Juri berhasil disimpan.");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  const confirmInlineCategories = async (row) => {
    if (!row.judgeId || !row.categories?.length) {
      setError("Pilih juri dan minimal satu bagian penilaian.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await beforeSaveAssignment?.();
      const result = await request("/admin/assign-judge", {
        method: "POST",
        body: JSON.stringify({ eventId, judgeId: row.judgeId, assignedCategories: row.categories })
      });
      setAssignments(result.assignments || []);
      onAssignmentsChange?.(result.assignments || []);
      setNotice("Bagian penilaian berhasil disimpan untuk juri terpilih.");
      setOpenCategoryDropdown("");
    } catch (saveError) {
      setError(saveError.message || "Bagian penilaian tidak dapat disimpan.");
    } finally {
      setSaving(false);
    }
  };

  if (inline) {
    return <div className="assign-judge-inline">
      {loadingAssignment && <p role="status">Memuat daftar juri dan penugasan...</p>}
      {!loadingAssignment && !judges.length && <p>Belum ada akun Dewan Juri aktif dan terverifikasi.</p>}
      {judges.length > 0 && <>
        <div className="assign-judge-inline-head"><span><UsersRound size={15} /> Daftar Juri</span><span><ListIcon /> Bagian Penilaian</span></div>
        {assignmentRows.map((row) => <div className={`assign-judge-inline-row${openCategoryDropdown === row.id ? " has-open-category-dropdown" : ""}`} key={row.id}>
          <label className="scoring-config-field"><span className="visually-hidden">Pilih juri</span>
            <span className="assign-judge-inline-select"><UserRound size={16} aria-hidden="true" />
              <select value={row.judgeId} disabled={saving} onChange={(event) => setAssignmentRows((current) => current.map((item) =>
                item.id === row.id ? { ...item, judgeId: event.target.value } : item))}>
                <option value="">Pilih juri</option>
                {judges.map((judge) => <option key={judge.id} value={judge.id}>{judge.name || judge.username}</option>)}
              </select>
              <ChevronDown size={15} aria-hidden="true" />
            </span>
          </label>
          <span className="assign-judge-equals" aria-hidden="true">=</span>
          <div className="assign-judge-multiselect">
            <button
              className="assign-judge-multiselect-trigger"
              type="button"
              aria-expanded={openCategoryDropdown === row.id}
              aria-label="Pilih bagian penilaian"
              disabled={saving}
              onClick={(event) => {
                if (openCategoryDropdown === row.id) {
                  setOpenCategoryDropdown("");
                  return;
                }
                const triggerBounds = event.currentTarget.getBoundingClientRect();
                const spaceBelow = window.innerHeight - triggerBounds.bottom - 84;
                const spaceAbove = triggerBounds.top - 60;
                setCategoryDropdownOpensUp(spaceBelow < 360 && spaceAbove > spaceBelow);
                setOpenCategoryDropdown(row.id);
              }}
            >
              <span>{row.categories?.length
                ? selectableCategories.filter((category) => row.categories.includes(category.id)).map((category) => category.label).join(", ")
                : "Pilih bagian penilaian"}</span>
              <ChevronDown size={16} aria-hidden="true" />
            </button>
            {openCategoryDropdown === row.id && <div className={`assign-judge-multiselect-options${categoryDropdownOpensUp ? " is-open-up" : ""}`} role="group" aria-label="Bagian penilaian">
              <div className="assign-judge-multiselect-list">
                {selectableCategories.map((category) => <label key={category.id}>
                  <input
                    type="checkbox"
                    checked={row.categories?.includes(category.id) || false}
                    disabled={saving}
                    onChange={() => setAssignmentRows((current) => current.map((item) => item.id !== row.id ? item : ({
                      ...item,
                      categories: item.categories?.includes(category.id)
                        ? item.categories.filter((value) => value !== category.id)
                        : [...(item.categories || []), category.id]
                    })))}
                  />
                  <category.icon size={15} aria-hidden="true" />
                  <span>{category.label}</span>
                </label>)}
              </div>
              <button
                className="button button-primary button-small assign-judge-category-confirm"
                type="button"
                disabled={saving || !row.judgeId || !row.categories?.length}
                onClick={() => confirmInlineCategories(row)}
              >
                <Check size={14} /> Simpan Bagian Penilaian
              </button>
            </div>}
          </div>
        </div>)}
        <div className="scoring-wizard-actions">
          <button className="button button-outline button-small" type="button" disabled={saving} onClick={() => setAssignmentRows((current) => [
            ...current, { id: crypto.randomUUID(), judgeId: "", categories: [] }
          ])}><Plus size={15} /> Tambah Juri</button>
          <button className="button button-primary button-small" type="button" disabled={saving || loadingAssignment} onClick={saveInline}>
            {saving ? <LoaderCircle className="assign-judge-spinner" size={15} /> : <Check size={15} />}
            {saving ? "Menyimpan..." : "Simpan penugasan"}
          </button>
        </div>
      </>}
      {error && <p className="form-alert form-alert-error" role="alert">{error}</p>}
      {notice && <p className="form-alert" role="status">{notice}</p>}
    </div>;
  }

  return <>
    <button className="button button-outline button-small assign-judge-trigger" type="button" onClick={() => setOpen(true)}>
      <ShieldCheck size={16} aria-hidden="true" />
      Penugasan Dewan Juri
    </button>
    {open && (
      <DashboardConfigModal
        title="Penugasan Dewan Juri"
        description="Atur event, juri, dan kategori tugas."
        icon={ClipboardList}
        tone="gold"
        iconAnimation="bounce"
        onClose={close}
        footer={<>
          <button className="button button-outline" type="button" onClick={close} disabled={saving}><X size={15} /> Batal</button>
          <button className="button button-primary assign-judge-save" type="button" onClick={save} disabled={saving || loadingAssignment || !judgeId || !selectedCategories.length}>
            {saving ? <LoaderCircle className="assign-judge-spinner" size={16} /> : <Check size={16} />}
            {saving ? "Menyimpan..." : "Simpan Penugasan Juri"}
          </button>
        </>}
      >
        <div className="assign-judge-form">
          <label className="assign-judge-field">
            <span className="assign-judge-step"><CalendarDays size={15} /><b>1</b><span>Pilih Event</span></span>
            <span className="assign-judge-select-wrap">
              <select value={eventId} onChange={(event) => setEventId(event.target.value)} disabled={loadingEvents || saving}>
                <option value="">{loadingEvents ? "Memuat event..." : "Pilih event aktif"}</option>
                {events.map((event) => <option key={event.id} value={event.id}>{event.name}</option>)}
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </span>
          </label>

          <label className="assign-judge-field">
            <span className="assign-judge-step"><UsersRound size={15} /><b>2</b><span>Pilih Juri</span></span>
            <span className="assign-judge-select-wrap">
              <UserRound size={16} aria-hidden="true" />
              <select value={judgeId} onChange={(event) => setJudgeId(event.target.value)} disabled={!eventId || loadingAssignment || saving}>
                <option value="">{loadingAssignment ? "Memuat akun juri..." : "Pilih juri terverifikasi"}</option>
                {judges.map((judge) => <option key={judge.id} value={judge.id}>{judge.name || judge.username}{judge.institution ? ` — ${judge.institution}` : ""}</option>)}
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </span>
          </label>

          <fieldset className="assign-judge-field assign-judge-categories" disabled={!judgeId || saving}>
            <legend className="assign-judge-step"><ClipboardCheck size={15} /><b>3</b><span>Bagian Penilaian</span></legend>
            <p>Pilih bagian penilaian juri.</p>
            <div className="assign-judge-category-grid">
              {selectableCategories.map((category) => {
                const checked = selectedCategories.includes(category.id);
                return <label
                  key={category.id}
                  className={`assign-judge-category assign-judge-category-${category.color}${checked ? " is-selected" : ""}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={!judgeId || saving}
                    onChange={() => toggleCategory(category.id)}
                  />
                  <span className="assign-judge-check">{checked && <Check size={14} />}</span>
                  <category.icon size={16} aria-hidden="true" />
                  <span>{category.label}</span>
                </label>;
              })}
            </div>
          </fieldset>
          {loadingEvents && <p className="assign-judge-status" role="status"><LoaderCircle className="assign-judge-spinner" size={15} /> Memuat daftar event aktif...</p>}
          {!loadingEvents && !events.length && !error && <p className="assign-judge-status">Belum ada event aktif yang dapat dipilih.</p>}
          {!loadingAssignment && eventId && !judges.length && !error && <p className="assign-judge-status">Belum ada akun Dewan Juri aktif dan terverifikasi.</p>}
          {!loadingAssignment && eventId && judges.length > 0 && !categories.length && !error && <p className="assign-judge-status">Event belum memiliki kategori penilaian aktif.</p>}
          {error && <p className="form-alert form-alert-error" role="alert">{error}</p>}
          {notice && <p className="form-alert" role="status">{notice}</p>}
        </div>
      </DashboardConfigModal>
    )}
  </>;
}

function ListIcon() {
  return <ClipboardCheck size={15} aria-hidden="true" />;
}
