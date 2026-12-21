import { LayoutDashboard, UserRound } from "lucide-react";
import ActionButton from "./ActionButton.jsx";

export default function DashboardWelcomeBanner({ name, role, image, variant = "red", className = "", onDashboard }) {
  const displayName = String(name || role || "Pengguna").trim();

  return (
    <section className={`dashboard-welcome-banner dashboard-welcome-strip dashboard-welcome-banner-${variant} ${className}`.trim()} aria-label={`Sambutan untuk ${name || role}`}>
      <span className="dashboard-welcome-avatar" aria-hidden="true">
        {image ? <img src={image} alt="" decoding="async" loading="lazy" /> : <UserRound size={20} />}
      </span>
      <div className="dashboard-welcome-copy">
        <h1 className="dashboard-welcome-title">Halo, {displayName}</h1>
        <span className="dashboard-welcome-meta">{role || "Pengguna"}</span>
      </div>
      {onDashboard && <ActionButton variant="secondary" size="sm" className="dashboard-welcome-dashboard-button" type="button" onClick={onDashboard}><LayoutDashboard size={15} aria-hidden="true" /><span>Dashboard</span></ActionButton>}
    </section>
  );
}
