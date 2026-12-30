import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, X } from "lucide-react";

export default function DashboardConfigModal({
  title,
  description,
  icon: Icon,
  tone = "gold",
  iconAnimation = "pulse",
  size = "default",
  compactHeader = false,
  onClose,
  footer,
  headerControls,
  headerContent,
  minimized = false,
  onRestore,
  children
}) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event) => {
      if (event.key === "Escape") onCloseRef.current();
      if (event.key === "Tab") {
        const focusable = dialogRef.current?.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])');
        if (!focusable?.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    closeButtonRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, []);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="dashboard-config-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef}
        className={`dashboard-config-modal dashboard-config-modal-${tone}${size === "extra-large" ? " dashboard-config-modal-xl" : ""}${compactHeader ? " dashboard-config-modal-compact" : ""} hud-card backdrop-blur-sm${minimized ? " is-minimized" : ""} transform scale-95 opacity-0 animate-modal-in`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        {...(!compactHeader ? { "aria-describedby": descriptionId } : {})}
      >
        <header className="dashboard-config-modal-header">
          {!compactHeader && <span className={`dashboard-config-modal-icon icon-motion-${iconAnimation}`}><Icon size={22} aria-hidden="true" /></span>}
          <div>
            {!compactHeader && <>
              <span className="eyebrow">PENGATURAN DASHBOARD</span>
            </>}
            <h2 id={titleId}>{title}</h2>
            {!compactHeader && <>
              <p id={descriptionId}>{description}</p>
            </>}
            {headerContent}
          </div>
          {headerControls}
          {minimized && <button className="button button-outline button-small" type="button" onClick={onRestore}><ArrowLeft size={14} /> Kembali ke konfigurasi</button>}
          <button ref={closeButtonRef} className="icon-button dashboard-config-modal-close modal-close-button" type="button" aria-label="Tutup konfigurasi" onClick={onClose}>
            <X size={19} />
          </button>
        </header>
        <div className="dashboard-config-modal-body">{children}</div>
        {footer && <footer className="dashboard-config-modal-footer">{footer}</footer>}
      </section>
    </div>,
    document.body
  );
}
