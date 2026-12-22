import { LayoutDashboard, UserRound } from "lucide-react";
import ActionButton from "./ActionButton.jsx";

export default function DashboardWelcomeBanner({ name, role, image, variant = "red", className = "", onDashboard }) {
  const displayName = String(name || role || "Pengguna").trim();

  return (
    <section className={`dashboard-welcome-banner dashboard-welcome-strip dashboard-welcome-banner-${variant} ${className}`.trim()} aria-label={`Sambutan untuk ${name || role}`}>
      <span className="dashboard-welcome-avatar" aria-hidden="true">
        {image ? <img src={image} alt="" decoding="async" loading="lazy" /> : <UserRound size={20} />}
      </span>
      <div className="dashboard-welcome-copy min-w-0">
        <h1 className="dashboard-welcome-title truncate">Halo, {displayName}</h1>
        <span className="dashboard-welcome-meta inline-flex w-fit shrink-0 items-center rounded-full border border-amber-400/50 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-amber-900 dark:text-amber-300">{role || "Pengguna"}</span>
      </div>
      {onDashboard && <ActionButton variant="goldOutline" size="sm" className="dashboard-welcome-dashboard-button shrink-0" type="button" onClick={onDashboard}><LayoutDashboard size={15} aria-hidden="true" /><span>Dashboard</span></ActionButton>}
    </section>
  );
}
