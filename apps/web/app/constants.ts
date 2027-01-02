export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8787";

export const INTRO_TEXT =
  "Ask a technical decision. Answers check npm, GitHub and the web when facts may have changed, and link their sources. Add a PDF or text file to ask about it too. Write ADR researches the question step by step and turns it into a decision record.";
export const INPUT_PLACEHOLDER = "e.g. SignalR or Socket.io for chat?";
export const PENDING_TEXT = "…";
export const SOURCES_LABEL = "Sources";
export const PASSAGES_LABEL = "From your documents";
/** Before text the app picked itself, because the model named the page without quoting it. */
export const EXCERPT_LABEL = "From this page:";
export const TOOL_ACTIVITY_TEXT = "Looking up current data…";
/** Keys are the tool names the API sends; unknown tools use TOOL_ACTIVITY_TEXT. */
export const TOOL_ACTIVITY_BY_NAME: Record<string, string> = {
  npm_package: "Checking npm…",
  github_repo: "Checking GitHub…",
  web_search: "Searching the web…",
  search_documents: "Reading your documents…",
};
/** Same as ADR_ANSWER_COST in apps/api/src/constants.ts. */
export const ADR_ANSWER_COST = 2;
export const ADR_COST_TEXT = `An ADR uses ${ADR_ANSWER_COST}.`;
export const WRITE_ADR_TEXT = "Write ADR";
/** Keys are the step names the API sends. */
export const STEP_LABELS: Record<string, string> = {
  plan: "Plan",
  research: "Research",
  compare: "Compare",
  write: "Write",
};
export const STEPS_LABEL = "Steps of the ADR";
export const ADR_FILE_NAME = "adr";
export const COPIED_TEXT_MS = 2_000;
export const ADR_TRUNCATED_TEXT = "This ADR was cut off at the length limit, so its last part is missing.";
/** `stopReason` value meaning the model ran out of output tokens. */
export const TRUNCATED_STOP_REASON = "max_tokens";
export const TRUNCATED_TEXT = "This answer was cut off at the length limit. Ask StackVerdict to continue to get the rest.";

export const USER_KEY_HEADER = "X-User-Api-Key";
export const REMAINING_HEADER = "X-Free-Answers-Remaining";
export const API_KEY_STORAGE_KEY = "stackverdict.userApiKey";
export const API_KEY_PLACEHOLDER = "sk-ant-…";
export const API_KEY_HELP =
  "Your key is kept in this browser tab only (sessionStorage) and sent to the StackVerdict API with each question. It is never stored or logged on the server.";
export const DAILY_LIMIT_TEXT =
  "Today's free demo answers are used up. Add your own Anthropic API key to keep going, or come back tomorrow.";
export const ADR_LIMIT_TEXT =
  `An ADR uses ${ADR_ANSWER_COST} free answers and you have fewer left. Ask a normal question, add your own Anthropic API key, or come back in`;
export const VISITOR_LIMIT_TEXT = "You've used your free answers. Add your own Anthropic API key to keep going, or come back in";

/** Same as in apps/api/src/constants.ts. */
export const DOCUMENT_KEY_HEADER = "X-Document-Key";
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const UPLOAD_TIMEOUT_MS = 60_000;
export const DOCUMENT_KEY_STORAGE_KEY = "stackverdict.documentKey";
export const UPLOAD_ACCEPT = ".pdf,.txt,.md,application/pdf,text/plain,text/markdown";
export const UPLOAD_HINT = "Add a PDF or text file (up to 4 MB and 15 pages)";
export const DOCUMENTS_HELP =
  "Only this browser can use these files, for 24 hours. Their text is sent to Voyage AI and Anthropic, so do not add confidential files.";
export const DELETING_TEXT = "Deleting…";
export const FILE_EMPTY_TEXT = "This file is empty.";
export const FILE_TOO_LARGE_TEXT = "This file is larger than 4 MB.";
export const DOCUMENT_ERROR_TEXT = "Something went wrong with your document. Please try again.";
export const DOCUMENTS_LOAD_ERROR_TEXT = "Your documents could not be loaded, so answers will not use them. Reload the page to try again.";
export const DOCUMENTS_UNAVAILABLE_TEXT = "Documents are not available right now.";
export const UPLOAD_VISITOR_LIMIT_TEXT = "You have reached the upload limit of 10 files in 24 hours.";
export const UPLOAD_DAILY_LIMIT_TEXT = "Today's uploads for this demo are used up. Please come back tomorrow.";

/** Same limits as in apps/api/src/constants.ts; the API refuses a question with more. */
export const MAX_FACTS = 20;
export const MAX_FACT_CHARS = 200;
export const FACTS_STORAGE_KEY = "stackverdict.projectFacts";
export const FACTS_LABEL = "Your project";
export const FACTS_HELP = "Found in your messages or added by you. Kept in this browser and sent with every question.";
export const FACTS_FULL_TEXT = "The list is full. Delete a fact to add another.";
export const FACT_PLACEHOLDER = "e.g. We use PostgreSQL";
export const SAVED_FACTS_LABEL = "Saved to your project:";

/** One entry per chat: this prefix plus the chat's id. */
export const CHAT_STORAGE_PREFIX = "stackverdict.chat.";
export const MAX_STORED_CHATS = 50;
export const CHAT_TITLE_CHARS = 60;
/** The API refuses longer histories (MAX_MESSAGES in apps/api/src/schemas.ts), so only the latest are sent. */
export const MAX_SENT_MESSAGES = 50;
export const NEW_CHAT_TEXT = "+ New chat";
export const CHATS_LABEL = "Chats";
export const CHATS_HELP = "Kept in this browser only: the latest 50.";
export const PANEL_LABEL = "Chats and project";
