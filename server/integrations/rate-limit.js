// Local burst protection only. A distributed platform limit is required before
// broad rollout; serverless instances do not share this memory.
export function createRateLimiter({ limit = 60, windowMs = 60000, maxEntries = 10000, now = Date.now } = {}) {
  const buckets = new Map()
  return key => {
    const time = now()
    let bucket = buckets.get(key)
    if (!bucket || bucket.until <= time) {
      for (const [id, value] of buckets) if (value.until <= time) buckets.delete(id)
      if (buckets.size >= maxEntries && !buckets.has(key)) return false
      bucket = { count: 0, until: time + windowMs }; buckets.set(key, bucket)
    }
    return ++bucket.count <= limit
  }
}
