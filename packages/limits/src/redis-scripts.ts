/**
 * KEYS: visitor sorted set, day counter.
 * ARGV: now, windowMs, perVisitor, perDay, member, dayTtlSeconds.
 * Returns {1, remaining} | {0, 1, oldestVisitMs} (visitor limit) | {0, 2} (daily cap).
 * One script = one atomic step, so parallel requests cannot overshoot a limit.
 */
export const RESERVE_SCRIPT = `
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
redis.call('ZREMRANGEBYSCORE', KEYS[1], 0, now - window)
local used = redis.call('ZCARD', KEYS[1])
if used >= tonumber(ARGV[3]) then
  local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
  return {0, 1, tonumber(oldest[2])}
end
if tonumber(redis.call('GET', KEYS[2]) or '0') >= tonumber(ARGV[4]) then
  return {0, 2}
end
redis.call('ZADD', KEYS[1], now, ARGV[5])
redis.call('PEXPIRE', KEYS[1], window)
redis.call('INCR', KEYS[2])
redis.call('EXPIRE', KEYS[2], tonumber(ARGV[6]))
return {1, tonumber(ARGV[3]) - used - 1}
`;

/** KEYS: visitor sorted set, day counter. ARGV: member. Gives one reservation back. */
export const RELEASE_SCRIPT = `
if redis.call('ZREM', KEYS[1], ARGV[1]) == 1 and tonumber(redis.call('GET', KEYS[2]) or '0') > 0 then
  redis.call('DECR', KEYS[2])
end
return 1
`;
