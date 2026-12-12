import { CalendarDays, Quote, UserRound } from "lucide-react";

function getGreeting(hour) {
  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 19) return "Selamat sore";
  return "Selamat malam";
}

export default function DashboardWelcomeBanner({ name, role, message, image, variant = "red", className = "" }) {
  const now = new Date();
  const displayName = String(name || role || "Pengguna").trim();
  const date = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(now);

  return (
    <section className={`dashboard-welcome-banner dashboard-welcome-banner-${variant} ${className}`.trim()} aria-label={`Sambutan untuk ${name || role}`}>
      <div className="dashboard-welcome-copy">
        <span className="dashboard-welcome-date"><CalendarDays size={14} />{date}</span>
        <h1>Halo, {displayName}!</h1>
        <p>{getGreeting(now.getHours())}, semoga harimu menyenangkan.</p>
        <span className="dashboard-welcome-quote"><Quote size={15} />{message}</span>
      </div>
      <span className="dashboard-welcome-avatar" aria-hidden="true">
        {image ? <img src={image} alt="" decoding="async" loading="lazy" /> : <UserRound size={48} />}
      </span>
    </section>
  );
}
