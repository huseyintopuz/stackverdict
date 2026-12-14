interface LinkButtonProps {
  onClick: () => void;
  children: string;
}

/** A button that looks like an inline text link. */
export function LinkButton({ onClick, children }: LinkButtonProps) {
  return (
    <button type="button" onClick={onClick} className="cursor-pointer text-fg underline underline-offset-2">
      {children}
    </button>
  );
}
