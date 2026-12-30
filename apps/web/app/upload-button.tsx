import { useRef, type ChangeEvent } from "react";
import { UPLOAD_ACCEPT, UPLOAD_HINT } from "./constants";

interface UploadButtonProps {
  disabled: boolean;
  onSelect: (file: File) => void;
}

export function UploadButton({ disabled, onSelect }: UploadButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  function handleChange({ currentTarget }: ChangeEvent<HTMLInputElement>) {
    const file = currentTarget.files?.[0];
    if (file) onSelect(file);
    // Otherwise choosing the same file again would not fire a change.
    currentTarget.value = "";
  }

  return (
    <>
      <input ref={inputRef} type="file" accept={UPLOAD_ACCEPT} onChange={handleChange} aria-label="Document file" className="hidden" />
      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        aria-label="Add a document"
        title={UPLOAD_HINT}
        className="cursor-pointer rounded-[10px] border border-border px-3.5 text-xl text-fg disabled:cursor-default disabled:opacity-50"
      >
        +
      </button>
    </>
  );
}
