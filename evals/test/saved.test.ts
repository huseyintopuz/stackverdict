import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { saveLookups } from "../saved.js";

test("lookups are asked once, but a rate limit is asked again", async () => {
  const folder = pathToFileURL(`${await mkdtemp(join(tmpdir(), "lookups-"))}/`);
  const statuses = [403, 200];
  let calls = 0;
  const { fetch: lookUp, refusedCount } = await saveLookups(folder, async () => new Response('{"a":1}', { status: statuses[calls++] ?? 500 }));
  assert.equal((await lookUp("https://api.a.dev/x")).status, 403);
  assert.deepEqual(await (await lookUp("https://api.a.dev/x")).json(), { a: 1 });
  assert.deepEqual(await (await lookUp("https://api.a.dev/x")).json(), { a: 1 });
  assert.equal(calls, 2);
  assert.equal(refusedCount(), 1);
});
