import type { ButtonHTMLAttributes } from "react";

type ChatButtonProps = Pick<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "onClick" | "disabled" | "children">;

export function ChatButton({ type = "button", ...props }: ChatButtonProps) {
  return (
    <button
      type={type}
      className="cursor-pointer rounded-[10px] bg-accent px-[18px] font-semibold text-bg disabled:cursor-default disabled:opacity-50"
      {...props}
    />
  );
}
