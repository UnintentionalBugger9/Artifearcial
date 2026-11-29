const HALF_WIDTH = 16, BODY_HEIGHT = 90

export function moveOnSolidTiles(actor, tiles, dt) {
  const solids = tiles.filter(tile => tile.active)
  const oldX = actor.x, oldY = actor.y
  actor.vy += 1350 * dt
  let x = Math.max(HALF_WIDTH, Math.min(1100 - HALF_WIDTH, oldX + actor.vx * dt))
  for (const tile of solids) {
    if (oldY <= tile.y + 0.01 || oldY - BODY_HEIGHT >= tile.bottom - 0.01) continue
    if (actor.vx > 0 && oldX + HALF_WIDTH <= tile.left + 0.01 && x + HALF_WIDTH > tile.left) x = Math.min(x, tile.left - HALF_WIDTH)
    if (actor.vx < 0 && oldX - HALF_WIDTH >= tile.right - 0.01 && x - HALF_WIDTH < tile.right) x = Math.max(x, tile.right + HALF_WIDTH)
  }
  actor.x = x
  let y = oldY + actor.vy * dt
  actor.grounded = false; actor.platform = null
  const overlaps = tile => x + HALF_WIDTH > tile.left + 0.01 && x - HALF_WIDTH < tile.right - 0.01
  if (actor.vy >= 0) {
    const floor = solids.filter(tile => overlaps(tile) && oldY <= tile.y + 0.5 && y >= tile.y).sort((a, b) => a.y - b.y)[0]
    if (floor) { y = floor.y; actor.vy = 0; actor.grounded = true; actor.platform = floor }
  } else {
    const ceiling = solids.filter(tile => overlaps(tile) && oldY - BODY_HEIGHT >= tile.bottom - 0.5 && y - BODY_HEIGHT <= tile.bottom)
      .sort((a, b) => b.bottom - a.bottom)[0]
    if (ceiling) { y = ceiling.bottom + BODY_HEIGHT; actor.vy = 0 }
  }
  actor.y = y
}

export function standingTiles(tiles) {
  return tiles.filter(tile => tile.active && !tiles.some(above => above !== tile && above.active &&
    above.left < (tile.left + tile.right) / 2 + HALF_WIDTH && above.right > (tile.left + tile.right) / 2 - HALF_WIDTH &&
    above.y < tile.y && above.bottom > tile.y - BODY_HEIGHT))
}
