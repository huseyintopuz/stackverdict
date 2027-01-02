/**
 * KEYS: visitor sorted set, day counter.
 * ARGV: now, windowMs, perVisitor, perDay, dayTtlSeconds, then one member per use.
 * Returns {1, remaining} | {0, 1, remaining, freeingVisitMs} (visitor limit) | {0, 2, remaining} (daily cap).
 * The freeing visit is the one that has to expire before there is room for all uses.
 * One script = one atomic step, so parallel requests cannot overshoot a limit.
 */
export const RESERVE_SCRIPT = `
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
redis.call('ZREMRANGEBYSCORE', KEYS[1], 0, now - window)
local used = redis.call('ZCARD', KEYS[1])
local count = #ARGV - 5
local remaining = math.max(0, tonumber(ARGV[3]) - used)
if count > remaining then
  local index = count - remaining - 1
  local freeing = redis.call('ZRANGE', KEYS[1], index, index, 'WITHSCORES')
  return {0, 1, remaining, tonumber(freeing[2])}
end
if tonumber(redis.call('GET', KEYS[2]) or '0') + count > tonumber(ARGV[4]) then
  return {0, 2, remaining}
end
for i = 6, #ARGV do
  redis.call('ZADD', KEYS[1], now, ARGV[i])
end
redis.call('PEXPIRE', KEYS[1], window)
redis.call('INCRBY', KEYS[2], count)
redis.call('EXPIRE', KEYS[2], tonumber(ARGV[5]))
return {1, remaining - count}
`;

/** KEYS: visitor sorted set, day counter. ARGV: its members. Gives one reservation back. */
export const RELEASE_SCRIPT = `
local removed = redis.call('ZREM', KEYS[1], unpack(ARGV))
local back = math.min(removed, tonumber(redis.call('GET', KEYS[2]) or '0'))
if back > 0 then
  redis.call('DECRBY', KEYS[2], back)
end
return 1
`;
