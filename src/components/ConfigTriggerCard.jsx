import { ArrowUpRight } from "lucide-react";

export default function ConfigTriggerCard({ icon: Icon, title, description, summary, tone, animation = "pulse", onClick }) {
  return (
    <button className={`config-trigger-card hud-card config-trigger-${tone}`} type="button" onClick={onClick}>
      <span className={`config-trigger-icon icon-motion-${animation}`}><Icon size={23} strokeWidth={2} aria-hidden="true" /></span>
      <span className="config-trigger-copy">
        <strong>{title}</strong>
        <small>{description}</small>
        <span className="config-trigger-summary">{summary}</span>
      </span>
      <span className="config-trigger-open" aria-hidden="true"><ArrowUpRight size={17} /></span>
    </button>
  );
}
