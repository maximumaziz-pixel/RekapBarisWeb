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
