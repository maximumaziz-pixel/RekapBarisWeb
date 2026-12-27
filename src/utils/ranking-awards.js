const formulaTypeAliases = {
  pbb: "PBB Terbaik",
  varfor: "Varfor Terbaik",
  variasi: "Variasi Terbaik",
  formasi: "Formasi Terbaik",
  danton: "Danton Terbaik",
  "danton pbb": "Danton PBB Terbaik",
  "danton varfor": "Danton Varfor Terbaik",
  kostum: "Kostum Terbaik",
  "make up": "Make Up Terbaik"
};

export function rankingIdForAwardScoreType(scoreType, availableRankingIds = []) {
  const normalized = String(scoreType || "").trim().toLocaleLowerCase("id-ID");
  if (normalized.includes("nilai akhir") || normalized.includes("keseluruhan")) return "overall";
  const formulaType = formulaTypeAliases[normalized.replace(/\s+terbaik$/, "")] || String(scoreType || "").trim();
  const formulaId = `formula:${formulaType}`;
  if (availableRankingIds.includes(formulaId)) return formulaId;
  if (normalized.includes("danton")) return "danton";
  if (normalized.includes("kostum") || normalized.includes("make up")) return "kostum";
  if (normalized.includes("varfor") || normalized.includes("variasi") || normalized.includes("formasi")) return "varfor";
  if (normalized.includes("pbb")) return "pbb";
  return "overall";
}

export function formatSchoolTeamName({ schoolName, teamName, institution } = {}) {
  schoolName = String(schoolName || institution || "").trim();
  const seen = new Set();
  const names = [schoolName, teamName]
    .map((value) => String(value || "").trim())
    .filter((value) => {
      const key = value.toLocaleLowerCase("id-ID");
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(" · ");
  return names || "Tim belum bernama";
}

export function buildRankingAwardCards(rankingAwards = [], rankings = []) {
  if (!Array.isArray(rankingAwards)) return [];
  const availableRankingIds = rankings.map((ranking) => ranking.id);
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
      const tabId = placement.scoreType === "manual" ? "manual" : rankingIdForAwardScoreType(placement.scoreType, availableRankingIds);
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

export function championshipTypeForRank(rankingAwards, scoreTypeId, rank, rankings = []) {
  if (!Array.isArray(rankingAwards) || rank === null || rank === undefined) return "—";
  const availableRankingIds = rankings.map((ranking) => ranking.id);
  const championshipTypes = [...new Set(rankingAwards.flatMap((category) => (
    (Array.isArray(category?.placements) ? category.placements : [])
      .filter((placement) => placement.scoreType !== "manual"
        && rankingIdForAwardScoreType(placement.scoreType, availableRankingIds) === scoreTypeId
        && Number(placement.rankOrder) === Number(rank))
      .map((placement) => String(placement.championshipType || category.name || "").trim())
      .filter(Boolean)
  )))];
  return championshipTypes.length ? championshipTypes.join(", ") : "—";
}

export function placementNameForRank(rankingAwards, scoreTypeId, rank, rankings = []) {
  if (!Array.isArray(rankingAwards) || rank === null || rank === undefined) return "—";
  const availableRankingIds = rankings.map((ranking) => ranking.id);
  const placement = rankingAwards.flatMap((category) => (
    Array.isArray(category?.placements) ? category.placements : []
  )).find((item) => item.scoreType !== "manual"
    && rankingIdForAwardScoreType(item.scoreType, availableRankingIds) === scoreTypeId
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

function rankingGroupOfCategory(category) {
  const name = `${category.name || ""} ${category.id || ""}`.toLocaleLowerCase("id-ID");
  if (name.includes("danton")) return "danton";
  if (["pbb", "danton", "varfor", "kostum"].includes(category.rankingGroup)) return category.rankingGroup;
  if (name.includes("kostum") || name.includes("make up")) return "kostum";
  if (name.includes("varfor")) return "varfor";
  if (name.includes("pbb")) return "pbb";
  return null;
}

function mergeDantonCategories(categories) {
  const dantonCategories = categories.filter((category) => rankingGroupOfCategory(category) === "danton");
  if (!dantonCategories.length) return categories;
  let inserted = false;
  return categories.flatMap((category) => {
    if (rankingGroupOfCategory(category) !== "danton") return [category];
    if (inserted) return [];
    inserted = true;
    return [{
      id: "danton",
      name: "Danton",
      rankingGroup: "danton",
      sourceCategories: dantonCategories
    }];
  });
}

export function buildAnnouncementTables({
  awardCategories = [],
  rankings = [],
  scoreCategories = [],
  manualResults = [],
  resolveParticipant = (participant) => participant
} = {}) {
  const rankingAwards = Array.isArray(awardCategories) ? awardCategories : [];
  const rankingList = Array.isArray(rankings) ? rankings : [];
  const categories = Array.isArray(scoreCategories) ? scoreCategories : [];
  const manualResultList = Array.isArray(manualResults) ? manualResults : [];
  const cards = buildRankingAwardCards(rankingAwards, rankingList);
  const isManualPlacement = (placement) => placement.scoreType === "manual" || placement.rankOrder === "manual";

  return cards.map((card) => {
    const placements = [...card.placements].sort((a, b) => {
      const manualA = manualResultList.find((result) => result.placementId === a.id) || {};
      const manualB = manualResultList.find((result) => result.placementId === b.id) || {};
      const rankA = Number(a.rankOrder === "manual" ? manualA.displayNumber : a.rankOrder);
      const rankB = Number(b.rankOrder === "manual" ? manualB.displayNumber : b.rankOrder);
      return (Number.isFinite(rankA) ? rankA : Number.MAX_SAFE_INTEGER)
        - (Number.isFinite(rankB) ? rankB : Number.MAX_SAFE_INTEGER);
    });
    const tableCategories = [...new Map(placements.flatMap((placement) => {
      const typeId = rankingIdForAwardScoreType(placement.scoreType, rankingList.map((ranking) => ranking.id));
      const ranking = rankingList.find((item) => item.id === typeId);
      if (typeId === "overall") return categories;
      if (Array.isArray(ranking?.categoryIds)) {
        return mergeDantonCategories(categories.filter((category) => ranking.categoryIds.includes(category.id)));
      }
      return mergeDantonCategories(categories.filter((category) => rankingGroupOfCategory(category) === typeId));
    }).map((category) => [category.id, category])).values()];
    const includesOverall = placements.some((placement) => (
      rankingIdForAwardScoreType(placement.scoreType, rankingList.map((ranking) => ranking.id)) === "overall"
    ));
    const rows = placements.map((placement, index) => {
      const manual = isManualPlacement(placement)
        ? manualResultList.find((result) => result.placementId === placement.id) || {}
        : null;
      if (manual) return { placement, index, participant: null, manual };
      const rankingId = rankingIdForAwardScoreType(placement.scoreType, rankingList.map((ranking) => ranking.id));
      const ranking = rankingList.find((item) => item.id === rankingId);
      const rankedParticipant = ranking?.participants?.find((item) => Number(item.rank) === Number(placement.rankOrder));
      return {
        placement,
        index,
        participant: rankedParticipant ? resolveParticipant(rankedParticipant) : null,
        manual: null
      };
    });
    return { ...card, placements, categories: tableCategories, includesOverall, rows };
  });
}

export function announcementCategoryTotal(participant, category) {
  const sourceIds = new Set((category.sourceCategories || [category]).map((item) => item.id));
  return (participant?.categoryTotals || [])
    .filter((item) => sourceIds.has(item.id))
    .reduce((sum, item) => sum + (Number(item.total) || 0), 0);
}
