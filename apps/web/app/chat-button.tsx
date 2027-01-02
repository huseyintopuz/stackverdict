import type { ButtonHTMLAttributes } from "react";

type ChatButtonProps = Pick<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "onClick" | "disabled" | "title" | "children"> & {
  /** An outline instead of the accent colour. */
  isSecondary?: boolean;
};

export function ChatButton({ type = "button", isSecondary = false, ...props }: ChatButtonProps) {
  return (
    <button
      type={type}
      className={`cursor-pointer rounded-[10px] border px-[18px] py-2 font-semibold disabled:cursor-default disabled:opacity-50 ${isSecondary ? "border-border text-fg" : "border-accent bg-accent text-bg"}`}
      {...props}
    />
  );
}
