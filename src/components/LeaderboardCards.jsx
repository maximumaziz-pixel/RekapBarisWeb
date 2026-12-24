import { memo } from "react";
import { Trophy } from "lucide-react";

function LeaderboardCards({ items = [], emptyMessage = "Belum ada hasil untuk ditampilkan." }) {
  if (!items.length) return <p className="leaderboard-card-empty">{emptyMessage}</p>;

  return <div className="leaderboard-card-list">
    {items.map((item, index) => (
      <article className="leaderboard-score-card hud-card" key={item.id || item.registrationId || `${item.rank}-${index}`} style={{ "--leaderboard-card-delay": `${Math.min(index, 6) * 35}ms` }}>
        <span className="leaderboard-score-rank font-mono tabular-nums">{String(item.rank ?? index + 1).padStart(2, "0")}</span>
        <span className="leaderboard-score-emblem" data-fallback={(item.institution || item.teamName || item.participantName || "T").slice(0, 1).toLocaleUpperCase("id-ID")} aria-hidden="true">
          {item.logoUrl
            ? <img src={item.logoUrl} alt="" loading="lazy" decoding="async" onError={(event) => { event.currentTarget.hidden = true; }} />
            : <Trophy size={22} />}
        </span>
        <div className="leaderboard-score-identity">
          <strong>{item.institution || item.teamName || item.participantName || "Nama sekolah belum tersedia"}</strong>
          <span className="leaderboard-score-number">No. Tampil: {item.number ?? "—"}</span>
        </div>
        <strong className="leaderboard-score-total font-mono tabular-nums">
          {item.score === null || item.score === undefined ? "—" : Number(item.score).toLocaleString("id-ID", { maximumFractionDigits: 2 })}
          <span>Poin</span>
        </strong>
      </article>
    ))}
  </div>;
}

export default memo(LeaderboardCards);
