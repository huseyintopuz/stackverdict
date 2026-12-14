/**
 * Vercel entry. Vercel's Hono detection needs this file to import `hono` itself and to
 * default-export the app, so the composed app is mounted on a Hono instance here.
 */
import { Hono } from "hono";
import { composeApp } from "./compose.js";

const app = new Hono();
app.route("/", composeApp(process.env).app);

export default app;
