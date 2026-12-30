import { extractText, getDocumentProxy, getResolvedPDFJS } from "unpdf";
import { MAX_DOCUMENT_CHARS, MAX_DOCUMENT_PAGES } from "./constants.js";
import { DocumentError } from "./errors.js";
import type { DocumentMimeType, DocumentPage } from "./types.js";

/** Decides by content: a file's name and declared type come from the visitor. */
export function detectType(file: Uint8Array): DocumentMimeType {
  if (new TextDecoder("latin1").decode(file.subarray(0, 5)) === "%PDF-") return "application/pdf";
  if (decodeText(file) !== null) return "text/plain";
  throw new DocumentError("unsupported_type", "Only PDF and plain text files (UTF-8) are supported.");
}

/** Reads the text page by page. Throws DocumentError when the file cannot be used. */
export async function extractPages(file: Uint8Array, type: DocumentMimeType): Promise<DocumentPage[]> {
  const pages = type === "application/pdf" ? await readPdf(file) : [{ page: null, text: decodeText(file) ?? "" }];
  const cleaned = pages.map(({ page, text }) => ({ page, text: cleanText(text) })).filter(({ text }) => text);
  if (!cleaned.length) {
    throw new DocumentError("no_text", "No text was found in this file. Scanned pages (images) are not supported.");
  }
  if (cleaned.reduce((sum, { text }) => sum + text.length, 0) > MAX_DOCUMENT_CHARS) {
    throw tooLong(`it has more than ${MAX_DOCUMENT_CHARS.toLocaleString("en-US")} characters`);
  }
  return cleaned;
}

async function readPdf(file: Uint8Array): Promise<DocumentPage[]> {
  // Outside the catch below: if the PDF reader itself fails to load, the file is not to blame.
  await getResolvedPDFJS();
  // A copy, because the PDF reader takes ownership of the buffer it is given.
  const pdf = await getDocumentProxy(file.slice()).catch((err: unknown) => {
    throw err instanceof Error && err.name === "PasswordException"
      ? new DocumentError("password_protected", "This PDF is password-protected.")
      : new DocumentError("unreadable", "This PDF could not be read. It may be damaged.");
  });
  try {
    if (pdf.numPages > MAX_DOCUMENT_PAGES) throw tooLong(`it has ${pdf.numPages} pages, the limit is ${MAX_DOCUMENT_PAGES}`);
    const { text } = await extractText(pdf, { mergePages: false });
    return text.map((content, index) => ({ page: index + 1, text: content }));
  } catch (err) {
    if (err instanceof DocumentError) throw err;
    throw new DocumentError("unreadable", "This PDF could not be read. It may be damaged.");
  } finally {
    await pdf.cleanup();
  }
}

function tooLong(reason: string): DocumentError {
  return new DocumentError("too_long", `This document is too long: ${reason}.`);
}

/** Null when the bytes are not text. */
function decodeText(file: Uint8Array): string | null {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(file);
    return text.includes("\0") ? null : text;
  } catch {
    return null;
  }
}

/** Drops control characters (Postgres rejects NUL) and collapses runs of spaces and blank lines. */
function cleanText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
