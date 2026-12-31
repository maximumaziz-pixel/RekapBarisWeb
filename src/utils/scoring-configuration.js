function normalizeTieBreakerSelection(selection) {
  if (!selection || typeof selection !== "object" || Array.isArray(selection)) return null;
  if (selection.type === "time") return { type: "time" };
  if (selection.type === "category" && typeof selection.categoryId === "string" && selection.categoryId) {
    return { type: "category", categoryId: selection.categoryId };
  }
  if (selection.type === "group" && typeof selection.categoryId === "string" && selection.categoryId
    && typeof selection.groupId === "string" && selection.groupId) {
    return { type: "group", categoryId: selection.categoryId, groupId: selection.groupId };
  }
  return null;
}

export function normalizeTieBreakerEntries(entries) {
  return entries.flatMap((entry, entryIndex) => {
    const selections = Array.isArray(entry.selection) ? entry.selection : [entry.selection];
    const normalizedSelections = selections.map(normalizeTieBreakerSelection).filter(Boolean);
    const savedSelections = normalizedSelections.length ? normalizedSelections : [null];
    const id = typeof entry.id === "string" && entry.id ? entry.id : `tie-break-${entryIndex + 1}`;

    return savedSelections.map((selection, selectionIndex) => ({
      ...entry,
      id: selectionIndex === 0 ? id : `${id}-${selectionIndex + 1}`,
      selection
    }));
  });
}

function isActiveTieBreakerSelection(selection, categories) {
  if (selection == null) return true;
  if (typeof selection !== "object" || Array.isArray(selection)) return false;
  if (selection.type === "time") return true;
  if (selection.type === "category" && selection.categoryId === "danton") {
    return categories.some((category) => category.rankingGroup === "danton"
      || `${category.name || ""} ${category.id || ""}`.toLocaleLowerCase("id-ID").includes("danton"));
  }
  const category = categories.find((item) => item.id === selection.categoryId);
  if (!category) return false;
  if (selection.type === "category") return true;
  return selection.type === "group" && category.itemGroups?.some((group) => group.id === selection.groupId);
}

export function pruneTieBreakerReferences(tieBreakers = {}, categories = []) {
  const cleanSelection = (selection) => isActiveTieBreakerSelection(selection, categories) ? selection : null;
  const legacyCategories = tieBreakers.categories && typeof tieBreakers.categories === "object"
    && !Array.isArray(tieBreakers.categories) ? tieBreakers.categories : {};
  return {
    overall: cleanSelection(tieBreakers.overall),
    categories: Object.fromEntries(Object.entries(legacyCategories)
      .map(([id, selection]) => [id, cleanSelection(selection)])
      .filter(([, selection]) => selection)),
    entries: (Array.isArray(tieBreakers.entries) ? tieBreakers.entries : []).map((entry) => ({
      ...entry,
      selection: cleanSelection(entry.selection)
    }))
  };
}
