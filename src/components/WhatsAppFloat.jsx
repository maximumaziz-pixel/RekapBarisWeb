import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { adminWhatsAppUrl, getAdminWhatsAppNumber } from "../utils/admin-whatsapp.js";

const POSITION_STORAGE_KEY = "rb-whatsapp-float-position";
const DRAG_THRESHOLD = 6;
const VIEWPORT_GAP = 8;
const MOBILE_BREAKPOINT = 768;
const MOBILE_BOTTOM_CLEARANCE = 96;

const chatUrl = adminWhatsAppUrl(
  getAdminWhatsAppNumber(),
  "Halo Admin Rekap Baris, saya ingin bertanya."
);

export default function WhatsAppFloat({ hidden = false, bottomClearance = null } = {}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const [dragging, setDragging] = useState(false);
  const containerRef = useRef(null);
  const dragRef = useRef(null);
  const suppressClickRef = useRef(false);

  const clampPosition = useCallback((left, top, width, height) => {
    const mobile = window.innerWidth < MOBILE_BREAKPOINT;
    const safeArea = containerRef.current?.querySelector(".whatsapp-safe-area-probe")?.getBoundingClientRect().height || 0;
    const effectiveBottomClearance = mobile
      ? (bottomClearance ?? MOBILE_BOTTOM_CLEARANCE) + safeArea
      : VIEWPORT_GAP;
    const viewportHeight = window.visualViewport?.height || window.innerHeight;

    return {
      left: Math.max(VIEWPORT_GAP, Math.min(left, window.innerWidth - width - VIEWPORT_GAP)),
      top: Math.max(VIEWPORT_GAP, Math.min(top, viewportHeight - height - effectiveBottomClearance)),
    };
  }, [bottomClearance]);

  useEffect(() => {
    const button = containerRef.current?.querySelector(".whatsapp-float-button");
    if (!button) return;

    const rect = button.getBoundingClientRect();
    let initialPosition = { left: rect.left, top: rect.top };
    try {
      const saved = JSON.parse(window.localStorage.getItem(POSITION_STORAGE_KEY) || "null");
      if (Number.isFinite(saved?.left) && Number.isFinite(saved?.top)) initialPosition = saved;
    } catch {
      // Storage may be disabled by the browser.
    }

    setPosition(clampPosition(initialPosition.left, initialPosition.top, rect.width, rect.height));

    const handleResize = () => {
      const currentRect = button.getBoundingClientRect();
      setPosition((current) => {
        if (!current) return current;
        const next = clampPosition(current.left, current.top, currentRect.width, currentRect.height);
        return next.left === current.left && next.top === current.top ? current : next;
      });
    };

    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);
    window.visualViewport?.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("orientationchange", handleResize);
      window.visualViewport?.removeEventListener("resize", handleResize);
    };
  }, [clampPosition]);

  useEffect(() => {
    if (!open || chatUrl) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  const savePosition = useCallback((nextPosition) => {
    setPosition(nextPosition);
    try {
      window.localStorage.setItem(POSITION_STORAGE_KEY, JSON.stringify(nextPosition));
    } catch {
      // Keep the current position in memory when storage is unavailable.
    }
  }, []);

  const handlePointerDown = (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: rect.left,
      top: rect.top,
      moved: false,
    };
    suppressClickRef.current = false;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      dragRef.current = null;
      setDragging(false);
    }
  };

  const handlePointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(deltaX, deltaY) <= DRAG_THRESHOLD) return;

    drag.moved = true;
    setDragging(true);
    const rect = event.currentTarget.getBoundingClientRect();
    setPosition(clampPosition(drag.left + deltaX, drag.top + deltaY, rect.width, rect.height));
  };

  const handlePointerUp = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    if (drag.moved) {
      const rect = event.currentTarget.getBoundingClientRect();
      const finalPosition = clampPosition(drag.left + event.clientX - drag.startX, drag.top + event.clientY - drag.startY, rect.width, rect.height);
      savePosition(finalPosition);
      suppressClickRef.current = true;
    }
    dragRef.current = null;
    setDragging(false);
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Pointer capture may already have been released by the browser.
    }
  };

  const handlePointerCancel = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.moved) {
      const rect = event.currentTarget.getBoundingClientRect();
      savePosition(clampPosition(drag.left + event.clientX - drag.startX, drag.top + event.clientY - drag.startY, rect.width, rect.height));
      suppressClickRef.current = true;
    }
    dragRef.current = null;
    setDragging(false);
  };

  const handleClick = (event) => {
    if (suppressClickRef.current) {
      event.preventDefault();
      suppressClickRef.current = false;
      return;
    }
    if (!chatUrl) setOpen((value) => !value);
  };

  const containerStyle = position
    ? { left: `${position.left}px`, top: `${position.top}px`, right: "auto", bottom: "auto" }
    : undefined;
  const pointerHandlers = {
    onPointerDown: handlePointerDown,
    onPointerMove: handlePointerMove,
    onPointerUp: handlePointerUp,
    onPointerCancel: handlePointerCancel,
    onClick: handleClick,
  };

  if (hidden) return null;

  return <aside ref={containerRef} className={`whatsapp-float${dragging ? " is-dragging" : ""}`} style={containerStyle} aria-label="Hubungi Admin Rekap Baris">
    {open && !chatUrl && <section className="whatsapp-popover" aria-live="polite">
      <div className="whatsapp-popover-heading">
        <span className="whatsapp-icon"><WhatsAppIcon /></span>
        <div><strong>Butuh bantuan?</strong><small>Admin Rekap Baris siap membantu.</small></div>
        <button className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400" type="button" onClick={() => setOpen(false)} aria-label="Tutup chat"><X size={16} /></button>
      </div>
      <p className="whatsapp-config-hint">Atur NEXT_PUBLIC_ADMIN_WHATSAPP untuk mengaktifkan chat Admin.</p>
    </section>}
    {chatUrl
      ? <a
        {...pointerHandlers}
        className="whatsapp-float-button focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
        href={chatUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Buka chat WhatsApp"
      ><WhatsAppIcon /></a>
      : <button
        {...pointerHandlers}
        className={`whatsapp-float-button focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400${open ? " is-open" : ""}`}
        type="button"
        aria-expanded={open}
        aria-label={open ? "Tutup chat WhatsApp" : "Buka chat WhatsApp"}
      >{open ? <X size={23} /> : <WhatsAppIcon />}</button>}
    <span className="whatsapp-safe-area-probe" aria-hidden="true" />
  </aside>;
}

function WhatsAppIcon() {
  return <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
    <path fill="currentColor" d="M16.04 3C8.87 3 3.04 8.82 3.04 15.98c0 2.29.6 4.52 1.75 6.5L3 29l6.69-1.75a13 13 0 0 0 6.35 1.62h.01c7.16 0 13-5.82 13-12.98A12.92 12.92 0 0 0 16.04 3Zm.01 23.66h-.01a10.8 10.8 0 0 1-5.5-1.5l-.4-.24-3.97 1.04 1.06-3.86-.26-.4a10.72 10.72 0 0 1-1.65-5.72c0-5.92 4.82-10.74 10.74-10.74 2.87 0 5.57 1.12 7.6 3.15a10.67 10.67 0 0 1 3.14 7.6c0 5.92-4.82 10.74-10.75 10.74Zm5.9-8.04c-.32-.16-1.9-.94-2.2-1.05-.3-.1-.51-.16-.73.16-.21.32-.83 1.05-1.02 1.26-.19.21-.38.24-.7.08-.32-.16-1.36-.5-2.6-1.6-.96-.86-1.61-1.92-1.8-2.24-.19-.32-.02-.49.14-.65.14-.14.32-.38.48-.56.16-.19.21-.32.32-.54.1-.21.05-.4-.03-.56-.08-.16-.72-1.74-.99-2.38-.26-.62-.52-.54-.72-.55h-.62c-.21 0-.56.08-.86.4-.3.32-1.13 1.1-1.13 2.68s1.15 3.1 1.31 3.32c.16.21 2.26 3.45 5.48 4.84.77.33 1.37.53 1.84.68.77.25 1.47.21 2.02.13.62-.09 1.9-.78 2.17-1.53.27-.76.27-1.4.19-1.53-.08-.14-.29-.22-.61-.38Z" />
  </svg>;
}