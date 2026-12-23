import { ArrowRight, Check, Flag, Trophy } from "lucide-react";
import IconButton from "./IconButton.jsx";
import { resolveScoringPhaseTier } from "../utils/scoring-phases.js";

export default function ScoringPhaseSelector({ tiers, selectedTier, selectedTierId, onSelect }) {
  const options = [
    { id: "REGULAR", label: "Penyisihan", description: "Babak penyisihan", icon: Flag },
    { id: "GRAND_FINAL", label: "Grand Final", description: "Babak grand final", icon: Trophy }
  ];

  return <section className="scoring-phase-selection" aria-label="Pilih babak penilaian">
    <div className="scoring-phase-heading">
      <span className="eyebrow">PILIH BABAK</span>
      <h3>Penyisihan atau Grand Final</h3>
      <p>Pilih babak penilaian.</p>
    </div>
    <div className="scoring-phase-card-grid">
      {options.map(({ id, label, description, icon: Icon }) => {
        const phaseTier = resolveScoringPhaseTier(tiers, selectedTier, id);
        const active = phaseTier?.id === selectedTierId;
        return <article
          key={id}
          className={`scoring-phase-card${active ? " is-active" : ""}${!phaseTier ? " is-disabled" : ""}`}
        >
          <span className="scoring-phase-card-icon"><Icon size={20} /></span>
          <span className="scoring-phase-card-copy"><strong>{label}</strong><small>{phaseTier ? description : "Tingkatan ini belum dikonfigurasi"}</small></span>
          {phaseTier && <span className="scoring-phase-card-tier">{phaseTier.name}</span>}
          <div className="ui-card-actions">
            <IconButton
              icon={active ? Check : ArrowRight}
              variant={active ? "approve" : "view"}
              label={`${active ? "Babak dipilih" : "Pilih babak"}: ${label}`}
              disabled={!phaseTier}
              active={active}
              onClick={() => phaseTier && onSelect(phaseTier.id)}
            />
          </div>
        </article>;
      })}
    </div>
  </section>;
}
