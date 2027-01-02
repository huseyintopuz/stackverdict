interface RemoveButtonProps {
  /** What is deleted, for screen readers. */
  name: string;
  onClick: () => void;
}

export function RemoveButton({ name, onClick }: RemoveButtonProps) {
  return (
    <button type="button" onClick={onClick} aria-label={`Delete ${name}`} className="cursor-pointer px-1.5 text-base hover:text-danger">
      ×
    </button>
  );
}
