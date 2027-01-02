/** Free (server-key) answers one visitor gets per rolling window. */
export const FREE_ANSWERS_PER_VISITOR = 5;
export const VISITOR_WINDOW_MS = 24 * 60 * 60 * 1000;
/** Hard ceiling on free answers across all visitors per UTC day — caps the bill (ADR 0005). */
export const FREE_ANSWERS_PER_DAY = 20;

/** Free answers one ADR counts as: it makes four requests, with the same number of web searches (ADR 0008). */
export const ADR_ANSWER_COST = 2;

/** Web searches per answer; each costs $0.01, far more than the answer's tokens (ADR 0005). */
export const MAX_WEB_SEARCHES_PER_ANSWER = 2;

/** Request header carrying a visitor's own provider key (bring your own key). */
export const USER_KEY_HEADER = "X-User-Api-Key";
/** Response header telling the UI how many free answers the visitor has left. */
export const REMAINING_HEADER = "X-Free-Answers-Remaining";

/** Vercel accepts request bodies up to 4.5 MB (ADR 0006). */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
/** The multipart wrapper around the file: boundaries, field and file name. */
export const UPLOAD_OVERHEAD_BYTES = 16 * 1024;
export const UPLOADS_PER_VISITOR = 10;
/** Across all visitors per UTC day; keeps Voyage and Neon inside their free plans. */
export const UPLOADS_PER_DAY = 50;
export const DOCUMENT_LIFETIME_MS = 24 * 60 * 60 * 1000;
export const MAX_TITLE_CHARS = 200;

/** Request header with the random secret a browser keeps for its own documents. */
export const DOCUMENT_KEY_HEADER = "X-Document-Key";

export const DOCUMENT_TOOL_NAME = "search_documents";
/** All queries of one call share one Voyage request (3 per minute without a card, ADR 0006). */
export const MAX_DOCUMENT_QUERIES = 3;
export const PASSAGES_PER_QUERY = 4;
/** Across all queries of one call; about 300 tokens each. */
export const MAX_PASSAGES = 8;
/** With Voyage's limit used up, a visitor's whole text is sent if it is this small: about one full document. */
export const MAX_FALLBACK_PASSAGES = 24;

/** For the request that looks for project facts; its reply is a short JSON list. */
export const MEMORY_MAX_TOKENS = 2048;
/** A search for facts that takes longer is given up, so it cannot hold back the end of an answer. */
export const MEMORY_TIMEOUT_MS = 15_000;
/** Facts about the visitor's project, sent with every question (ADR 0007). */
export const MAX_FACTS = 20;
export const MAX_FACT_CHARS = 200;
/** Shorter quotes, like "ok", say nothing on their own. */
export const MIN_FACT_CHARS = 3;
