import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

/**
 * A right-hand drawer for secondary information. Escape or the backdrop
 * closes it; focus moves into the drawer and returns to the opener.
 */
export function Drawer({ open, title, onClose, children, wide = false }: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null), opener = useRef<Element | null>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    panel.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      (opener.current as HTMLElement | null)?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="ws-drawer-layer">
      <div className="ws-drawer-backdrop" onClick={onClose} />
      <div ref={panel} className={`ws-drawer${wide ? " wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}>
        <header>
          <h2 id={id}>{title}</h2>
          <button className="icon-button" onClick={onClose} aria-label={`Close ${title}`}><X size={18} /></button>
        </header>
        <div className="ws-drawer-body">{children}</div>
      </div>
    </div>
  );
}
