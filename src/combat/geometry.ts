import type { Direction } from '../config.ts'

export function withinStrike(x: number, y: number, face: Direction, targetX: number, targetY: number, reach: number, height: number) {
  const dx = (targetX - x) * face
  const dy = targetY - y
  return dx >= -5 && dx <= reach && Math.abs(dy) <= height &&
    (Math.max(0, dx - 7) / (reach - 7)) ** 2 + (dy / height) ** 2 <= 1
}

export function crossesSegment(from: number, to: number, x: number, radius: number) {
  return Math.min(from, to) <= x + radius && Math.max(from, to) >= x - radius
}
