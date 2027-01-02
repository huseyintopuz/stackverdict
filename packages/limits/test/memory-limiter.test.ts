import assert from "node:assert/strict";
import { test } from "node:test";
import { MemoryUsageLimiter } from "../src/memory-limiter.js";

const START = Date.UTC(2027, 0, 2, 12);

/** 5 uses per visitor and 8 per day, in a window of 100 seconds. */
function createLimiter() {
  const clock = { now: START };
  return { clock, limiter: new MemoryUsageLimiter({ perVisitor: 5, perDay: 8, windowMs: 100_000 }, () => clock.now) };
}

test("several uses are reserved together or not at all", async () => {
  const { limiter, clock } = createLimiter();
  const remaining: number[] = [];
  for (const count of [2, 2]) {
    const result = await limiter.reserve("a", count);
    remaining.push(result.remaining);
    clock.now += 10_000;
  }
  assert.deepEqual(remaining, [3, 1]);
  // One left is not enough for two; there is room again when the first use expires, 80 seconds from now.
  assert.deepEqual(await limiter.reserve("a", 2), { status: "limited", scope: "visitor", remaining: 1, retryAfterSeconds: 80 });
  assert.equal((await limiter.reserve("a")).status, "reserved");
  assert.deepEqual(await limiter.reserve("a"), { status: "limited", scope: "visitor", remaining: 0, retryAfterSeconds: 80 });
});

test("the daily cap counts every use", async () => {
  const { limiter } = createLimiter();
  await limiter.reserve("a", 5);
  await limiter.reserve("b", 2);
  const result = await limiter.reserve("c", 2);
  assert.ok(result.status === "limited" && result.scope === "daily");
  assert.equal((await limiter.reserve("c")).status, "reserved");
});

test("a release gives back all uses of that reservation and no others", async () => {
  const { limiter } = createLimiter();
  await limiter.reserve("a", 2);
  const second = await limiter.reserve("a", 2);
  assert.ok(second.status === "reserved");
  await second.release();
  assert.equal((await limiter.reserve("a", 3)).remaining, 0);
  assert.equal((await limiter.reserve("b", 3)).status, "reserved");
});
