interface MessageMetaProps {
  text: string;
  isError?: boolean;
}

export function MessageMeta({ text, isError = false }: MessageMetaProps) {
  return <div className={`mt-1.5 text-xs ${isError ? "text-danger" : "text-muted"}`}>{text}</div>;
}
