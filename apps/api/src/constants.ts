/** Free (server-key) answers one visitor gets per rolling window. */
export const FREE_ANSWERS_PER_VISITOR = 5;
export const VISITOR_WINDOW_MS = 24 * 60 * 60 * 1000;
/** Hard ceiling on free answers across all visitors per UTC day — caps the bill (ADR 0005). */
export const FREE_ANSWERS_PER_DAY = 20;

/** Web searches per answer; each costs $0.01, far more than the answer's tokens (ADR 0005). */
export const MAX_WEB_SEARCHES_PER_ANSWER = 2;

/** Request header carrying a visitor's own provider key (bring your own key). */
export const USER_KEY_HEADER = "X-User-Api-Key";
/** Response header telling the UI how many free answers the visitor has left. */
export const REMAINING_HEADER = "X-Free-Answers-Remaining";
