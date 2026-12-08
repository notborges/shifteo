/** Above this, files grow fast for no visible gain; a size target never goes higher. */
export const MAX_SIZE_Q = 92

/**
 * The highest quality (1–100) whose file fits a size, in a few encodes.
 *
 * File size grows roughly exponentially with quality, so each probe interpolates in log
 * space between the closest qualities known to fit and known not to. Guesses can be queued
 * (from a cheaper encoder's curve); every probe is kept away from the ends of the range, so
 * the range always shrinks even when the curve bends.
 */
export async function findQuality(
  sizeAt: (q: number) => Promise<number>,
  target: number,
  probes: number,
  tried: Map<number, number>,
  guesses: number[] = [60],
  maxQ = 100
): Promise<number> {
  const queue = [...guesses]
  for (let i = 0; i < probes; i++) {
    let under = 0
    let over = maxQ + 1
    for (const [q, size] of tried) if (size <= target) under = Math.max(under, q)
    for (const [q, size] of tried) if (size > target && q > under) over = Math.min(over, q)
    if (over - under <= 1) break

    let q: number
    const guess = queue.shift()
    if (guess !== undefined && guess > under && guess < over) q = guess
    else if (under === 0 && over > maxQ) q = Math.min(60, maxQ)
    else if (under === 0) q = Math.max(1, Math.round(over * 0.45))
    else if (over > maxQ) q = under >= maxQ - 20 ? maxQ : Math.round(under + (maxQ + 1 - under) * 0.6)
    else {
      const a = Math.log(tried.get(under)!)
      const b = Math.log(tried.get(over)!)
      const t = Math.log(target)
      q = Math.round(under + ((t - a) / (b - a)) * (over - under))
      // Stay out of the outer sixth of the range so it shrinks by at least that much.
      const margin = Math.max(1, Math.floor((over - under) / 6))
      q = Math.max(under + margin, Math.min(over - margin, q))
    }
    q = Math.max(under + 1, Math.min(over - 1, q))
    if (!tried.has(q)) tried.set(q, await sizeAt(q))
  }
  let best = 0
  for (const [q, size] of tried) if (size <= target) best = Math.max(best, q)
  return Math.max(1, best)
}

/** Where a size curve, scaled by k, crosses the target (log interpolation between samples). */
export function predictQuality(samples: Map<number, number>, target: number, k: number): number {
  const pts = [...samples.entries()].sort((a, b) => a[0] - b[0])
  let best = 1
  for (let i = 0; i < pts.length; i++) {
    const [q, size] = pts[i]!
    if (size * k <= target) best = Math.max(best, q)
    const next = pts[i + 1]
    if (!next) continue
    const a = Math.log(size * k)
    const b = Math.log(next[1] * k)
    const t = Math.log(target)
    if (a <= t && t < b) best = Math.max(best, Math.floor(q + ((t - a) / (b - a)) * (next[0] - q)))
  }
  return Math.max(1, Math.min(100, best))
}
