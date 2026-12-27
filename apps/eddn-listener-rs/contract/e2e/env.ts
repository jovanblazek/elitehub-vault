export const env = {
  // Required, because the test consumes jobs from this Redis and must never hit a development one.
  redisPort: Number(process.env.E2E_REDIS_PORT),
  listenerBinary: process.env.E2E_LISTENER_BINARY,
}
