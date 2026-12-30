interface LinkButtonProps {
  onClick: () => void;
  /** For a button that shows and hides something: whether it is shown now. */
  isExpanded?: boolean;
  children: string;
}

/** A button that looks like an inline text link. */
export function LinkButton({ onClick, isExpanded, children }: LinkButtonProps) {
  return (
    <button type="button" onClick={onClick} aria-expanded={isExpanded} className="cursor-pointer text-fg underline underline-offset-2">
      {children}
    </button>
  );
}
