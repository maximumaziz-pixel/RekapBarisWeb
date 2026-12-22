export default function LoadingScreen({
  visible,
  label = "Menyiapkan pengalaman Anda...",
  subtitle = "",
  className = "",
}) {
  if (!visible) return null;

  return (
    <div className={`global-loading-screen${className ? ` ${className}` : ""}`} role="status" aria-live="polite" aria-busy="true" aria-label={label}>
      <div className="global-loading-content">
        <div className="global-loading-mark">
          <img src="/branding/rekap-baris-symbol.png" alt="Rekap Baris" loading="eager" decoding="async" />
          <span className="global-loading-ring global-loading-ring-blue" aria-hidden="true" />
          <span className="global-loading-ring global-loading-ring-gold" aria-hidden="true" />
        </div>
        <span className="global-loading-label">{label}</span>
        {subtitle ? <span className="global-loading-subtitle">{subtitle}</span> : null}
      </div>
    </div>
  );
}
