import { Flag, Trophy } from "lucide-react";
import { resolveScoringPhaseTier } from "../utils/scoring-phases.js";

export default function ScoringPhaseSelector({ tiers, selectedTier, selectedTierId, onSelect }) {
  const options = [
    { id: "REGULAR", label: "Penyisihan", description: "Penilaian babak penyisihan", icon: Flag },
    { id: "GRAND_FINAL", label: "Grand Final", description: "Penilaian babak grand final", icon: Trophy }
  ];

  return <section className="scoring-phase-selection" aria-label="Pilih babak penilaian">
    <div className="scoring-phase-heading">
      <span className="eyebrow">PILIH BABAK</span>
      <h3>Penyisihan atau Grand Final</h3>
      <p>Pilih babak untuk melihat peserta dan konfigurasi penilaiannya.</p>
    </div>
    <div className="scoring-phase-card-grid">
      {options.map(({ id, label, description, icon: Icon }) => {
        const phaseTier = resolveScoringPhaseTier(tiers, selectedTier, id);
        const active = phaseTier?.id === selectedTierId;
        return <button
          key={id}
          type="button"
          className={`scoring-phase-card${active ? " is-active" : ""}`}
          disabled={!phaseTier}
          aria-pressed={active}
          onClick={() => phaseTier && onSelect(phaseTier.id)}
        >
          <span className="scoring-phase-card-icon"><Icon size={20} /></span>
          <span className="scoring-phase-card-copy"><strong>{label}</strong><small>{phaseTier ? description : "Tingkatan ini belum dikonfigurasi"}</small></span>
          {phaseTier && <span className="scoring-phase-card-tier">{phaseTier.name}</span>}
        </button>;
      })}
    </div>
  </section>;
}
