import {
  announcementCategoryTotal,
  announcementTableColumnCount,
  formatSchoolTeamName
} from "../utils/ranking-awards.js";

const scoreText = (value) => {
  const numericValue = Number(value);
  return value === null || value === undefined || !Number.isFinite(numericValue) ? "—" : String(Math.round(numericValue));
};

export default function AnnouncementResultsTables({
  tables = [],
  eventName,
  tierName,
  judges = [],
  manualEditing = false,
  onToggleManualEditing,
  onManualFieldChange,
  getCategoryTotal = announcementCategoryTotal
}) {
  const isManualPlacement = (placement) => placement.scoreType === "manual" || placement.rankOrder === "manual";

  return <div className="announcement-result-scroll announcement-all-tables">
    {tables.map((table) => <section className="announcement-all-table-section" key={table.id}>
      <div className="scoring-table-scroll">
        <div className="scoring-result-table-head"><span>{table.categoryName}</span><span>{tierName || "Tingkatan"}</span></div>
        <table className="scoring-master-table scoring-result-grid announcement-result-table">
          <colgroup>
            <col className="announcement-col-no" />
            <col className="announcement-col-display-number" />
            <col className="announcement-col-team" />
            {table.categories.map((category) => <col className="announcement-col-score" key={category.id} />)}
            {table.includesOverall && <><col className="announcement-col-time" /><col className="announcement-col-penalty" /></>}
            <col className="announcement-col-total" />
            <col className="announcement-col-award" />
          </colgroup>
          <thead>
            <tr className="leaderboard-print-heading">
              <th colSpan={announcementTableColumnCount(table.includesOverall ? "overall" : table.tabId, table.categories.length)}>
                <div className="leaderboard-print-brand">
                  <img src="/branding/rekap-baris-symbol.png" alt="Logo Rekap Baris" decoding="async" />
                  <div><strong>{eventName || "Pengumuman Event"}</strong><span>Tingkatan: {tierName || "—"}</span></div>
                </div>
              </th>
            </tr>
            <tr>
              <th className="announcement-no-heading">No.</th><th className="announcement-display-number-heading">No. Tampil</th><th>NAMA SEKOLAH/TIM</th>
              {table.categories.map((category) => <th key={category.id}>{category.name}</th>)}
              {table.includesOverall && <><th>Waktu tampil</th><th>Pinalti</th></>}
              <th>Total</th><th className="championship-number-heading">NOMOR<br />KEJUARAAN</th>
            </tr>
          </thead>
          <tbody>{table.rows.map(({ placement, index, participant, manual }) => {
            const editable = isManualPlacement(placement);
            return <tr key={placement.id} className={editable && manualEditing ? "announcement-editing-row" : ""}>
              <td className="announcement-no-cell">{index + 1}</td>
              <td className="announcement-display-number-cell">{editable && manualEditing
                ? <input aria-label={`Nomor tampil untuk ${placement.placementName}`} value={manual?.displayNumber || ""}
                  onChange={(event) => onManualFieldChange?.(placement.id, "displayNumber", event.target.value)} />
                : manual?.displayNumber || participant?.number || "—"}</td>
              <td>{editable && manualEditing
                ? <input aria-label={`Nama sekolah/tim untuk ${placement.placementName}`} value={manual?.schoolName || ""}
                  onChange={(event) => onManualFieldChange?.(placement.id, "schoolName", event.target.value)} />
                : manual?.schoolName || (participant ? formatSchoolTeamName(participant) : "—")}</td>
              {table.categories.map((category) => <td key={category.id}>{participant ? scoreText(getCategoryTotal(participant, category)) : "—"}</td>)}
              {table.includesOverall && <><td>{participant?.performanceTime || "—"}</td><td>{participant ? scoreText(participant.penaltyTotal ?? 0) : "—"}</td></>}
              <td>{editable && manualEditing
                ? <input aria-label={`Total nilai untuk ${placement.placementName}`} inputMode="decimal" value={manual?.totalScore || ""}
                  onChange={(event) => onManualFieldChange?.(placement.id, "totalScore", event.target.value)} />
                : manual?.totalScore || scoreText(participant?.rankingTotal ?? participant?.total)}</td>
              <td>{placement.placementName}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      {table.placements.some(isManualPlacement) && onToggleManualEditing && <button className="button button-outline button-small announcement-edit-button" type="button" onClick={onToggleManualEditing}>
        {manualEditing ? "Selesai mengedit" : "Edit tabel"}
      </button>}
    </section>)}
    {!!judges.length && <div className="announcement-signatures">
      {judges.map((judge) => <div key={judge.id || judge.label || judge.name}>
        <strong>Dewan Juri</strong><span>{judge.label || judge.name}</span><i aria-hidden="true" /><small>Tanda tangan</small>
      </div>)}
    </div>}
  </div>;
}
