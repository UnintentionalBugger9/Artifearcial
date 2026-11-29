// Segment/rectangle intersection also catches a fast stroke with few pointer samples.
export function strokeTouchesBox(points, left, top, right, bottom) {
  return points.some((point, index) => {
    const start = points[Math.max(0, index - 1)]
    let min = 0, max = 1
    for (const [a, b, low, high] of [[start.x, point.x, left, right], [start.y, point.y, top, bottom]]) {
      const delta = b - a
      if (!delta) { if (a < low || a > high) return false; continue }
      const t1 = (low - a) / delta, t2 = (high - a) / delta
      min = Math.max(min, Math.min(t1, t2)); max = Math.min(max, Math.max(t1, t2))
      if (min > max) return false
    }
    return true
  })
}
