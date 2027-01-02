import { useEffect, type ReactNode } from "react";
import { PANEL_LABEL } from "./constants";
import { LinkButton } from "./link-button";

interface SidePanelProps {
  /** Only matters on a phone. */
  isOpen: boolean;
  onToggle: (isOpen: boolean) => void;
  children: ReactNode;
}

/** Always visible on wide screens; on a phone it slides over the chat and starts closed. */
export function SidePanel({ isOpen, onToggle, children }: SidePanelProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = ({ key }: KeyboardEvent): void => {
      if (key === "Escape") onToggle(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onToggle]);

  return (
    <>
      <div className="sticky top-0 z-10 border-b border-border bg-bg px-4 py-2 text-sm md:hidden">
        <LinkButton onClick={() => onToggle(!isOpen)} isExpanded={isOpen}>
          {PANEL_LABEL}
        </LinkButton>
      </div>
      {isOpen && <div className="fixed inset-0 z-20 bg-bg/80 md:hidden" onClick={() => onToggle(false)} />}
      <aside
        aria-label={PANEL_LABEL}
        className={`fixed inset-y-0 left-0 z-30 w-72 flex-col gap-4 overflow-y-auto border-r border-border bg-bg p-3 text-sm md:flex ${isOpen ? "flex" : "hidden"}`}
      >
        <div className="self-end md:hidden">
          <LinkButton onClick={() => onToggle(false)}>Close</LinkButton>
        </div>
        {children}
      </aside>
    </>
  );
}
