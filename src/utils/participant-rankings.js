function normalizedName(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("id-ID");
}

export function dedupeParticipantRankings(rankings) {
  const unique = new Map();
  for (const ranking of Array.isArray(rankings) ? rankings : []) {
    if (ranking?.participant?.rank == null) continue;
    const categoryIds = [...(ranking.categoryIds || [])].sort();
    const key = [
      ranking.kind || "category",
      normalizedName(ranking.name),
      categoryIds.join(","),
      ranking.participant.rank,
      ranking.participant.rankingTotal
    ].join("|");
    if (!unique.has(key)) unique.set(key, ranking);
  }
  return [...unique.values()];
}
