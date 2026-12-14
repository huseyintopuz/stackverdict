interface MessageMetaProps {
  text: string;
  isError?: boolean;
}

export function MessageMeta({ text, isError = false }: MessageMetaProps) {
  return <div className={isError ? "meta error" : "meta"}>{text}</div>;
}
