export type DocumentErrorCode = "unsupported_type" | "unreadable" | "password_protected" | "no_text" | "too_long";

/** The file itself is the problem; the message is written for the visitor. */
export class DocumentError extends Error {
  constructor(
    readonly code: DocumentErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "DocumentError";
  }
}

/** The embedding service failed. `isBusy` means its rate limit was hit, so a retry can work. */
export class EmbeddingError extends Error {
  constructor(
    message: string,
    readonly isBusy = false,
  ) {
    super(message);
    this.name = "EmbeddingError";
  }
}
