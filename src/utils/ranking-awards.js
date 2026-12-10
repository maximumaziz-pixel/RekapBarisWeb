export function rankingIdForAwardScoreType(scoreType) {
  const normalized = String(scoreType || "").toLocaleLowerCase("id-ID");
  if (normalized.includes("nilai akhir") || normalized.includes("keseluruhan")) return "overall";
  if (normalized.includes("danton")) return "danton";
  if (normalized.includes("kostum")) return "kostum";
  if (normalized.includes("varfor") || normalized.includes("variasi") || normalized.includes("formasi")) return "varfor";
  if (normalized.includes("pbb")) return "pbb";
  return "overall";
}

export function formatSchoolTeamName({ teamName, participantName, institution } = {}) {
  const seen = new Set();
  return [teamName, participantName, institution]
    .map((value) => String(value || "").trim())
    .filter((value) => {
      const key = value.toLocaleLowerCase("id-ID");
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(" · ");
}

export function buildRankingAwardCards(rankingAwards = []) {
  if (!Array.isArray(rankingAwards)) return [];
  const groups = new Map();
  rankingAwards.forEach((category, categoryIndex) => {
    (Array.isArray(category?.placements) ? category.placements : []).forEach((placement, placementIndex) => {
      const championshipType = String(placement.championshipType || category.name || `Kategori ${categoryIndex + 1}`).trim();
      if (!groups.has(championshipType)) {
        groups.set(championshipType, {
          id: `championship-${championshipType}-${categoryIndex + 1}`,
          championshipType,
          tabId: "",
          placements: []
        });
      }
      const tabId = placement.scoreType === "manual" ? "manual" : rankingIdForAwardScoreType(placement.scoreType);
      const group = groups.get(championshipType);
      if (!group.tabId || tabId !== "manual") group.tabId = tabId;
      group.placements.push({
        id: placement.id || `award-${categoryIndex + 1}-${placementIndex + 1}`,
        placementName: placement.name || `Nomor kategori ${placementIndex + 1}`,
        rankOrder: placement.rankOrder,
        scoreType: placement.scoreType,
        tabId
      });
    });
  });
  return [...groups.values()].map((group) => ({
    ...group,
    tabId: group.tabId || "overall",
    categoryName: group.championshipType
  }));
}

export function championshipTypeForRank(rankingAwards, scoreTypeId, rank) {
  if (!Array.isArray(rankingAwards) || rank === null || rank === undefined) return "—";
  const championshipTypes = [...new Set(rankingAwards.flatMap((category) => (
    (Array.isArray(category?.placements) ? category.placements : [])
      .filter((placement) => placement.scoreType !== "manual"
        && rankingIdForAwardScoreType(placement.scoreType) === scoreTypeId
        && Number(placement.rankOrder) === Number(rank))
      .map((placement) => String(placement.championshipType || category.name || "").trim())
      .filter(Boolean)
  )))];
  return championshipTypes.length ? championshipTypes.join(", ") : "—";
}

export function placementNameForRank(rankingAwards, scoreTypeId, rank) {
  if (!Array.isArray(rankingAwards) || rank === null || rank === undefined) return "—";
  const placement = rankingAwards.flatMap((category) => (
    Array.isArray(category?.placements) ? category.placements : []
  )).find((item) => item.scoreType !== "manual"
    && rankingIdForAwardScoreType(item.scoreType) === scoreTypeId
    && Number(item.rankOrder) === Number(rank));
  return placement?.name || "—";
}

export function sortParticipantsByConfiguredRank(participants = []) {
  return [...participants].sort((a, b) => {
    const rankA = Number(a.rank);
    const rankB = Number(b.rank);
    const hasRankA = Number.isFinite(rankA) && rankA > 0;
    const hasRankB = Number.isFinite(rankB) && rankB > 0;
    if (hasRankA && hasRankB && rankA !== rankB) return rankA - rankB;
    if (hasRankA !== hasRankB) return hasRankA ? -1 : 1;
    const scoreA = Number(a.rankingTotal);
    const scoreB = Number(b.rankingTotal);
    if (Number.isFinite(scoreA) && Number.isFinite(scoreB) && scoreA !== scoreB) return scoreB - scoreA;
    return 0;
  });
}

export function announcementTableColumnCount(scoreTypeId, categoryCount) {
  const performanceColumns = scoreTypeId === "overall" ? 2 : 0;
  return categoryCount + 5 + performanceColumns;
}
