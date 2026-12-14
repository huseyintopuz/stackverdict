/** Vercel entry: Vercel detects `src/index.ts` and serves its default-exported Hono app. */
import { composeApp } from "./compose.js";

export default composeApp(process.env).app;
