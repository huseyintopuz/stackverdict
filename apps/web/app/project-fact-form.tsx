import { useState, type FormEvent } from "react";
import { FACT_PLACEHOLDER, MAX_FACT_CHARS } from "./constants";

interface ProjectFactFormProps {
  onAdd: (text: string) => void;
}

export function ProjectFactForm({ onAdd }: ProjectFactFormProps) {
  const [text, setText] = useState("");

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    onAdd(text);
    setText("");
  }

  return (
    <form onSubmit={handleSubmit} className="mt-1 flex gap-1.5">
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={MAX_FACT_CHARS}
        placeholder={FACT_PLACEHOLDER}
        aria-label="Add a fact about your project"
        className="min-w-0 flex-1 rounded-[10px] border border-border bg-transparent px-2 py-1"
      />
      <button type="submit" disabled={!text.trim()} className="cursor-pointer rounded-[10px] border border-border px-2 disabled:cursor-default disabled:opacity-50">
        Add
      </button>
    </form>
  );
}
