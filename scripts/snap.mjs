export const SNAP_RADIUS = 1.25
export const POP_MS = 110
export const TOUCH_LIFT = 78
export const DRAG_MOVE_PX = 10

export function canPlace(board, shape, row, col, size = board.length) {
  if (row < 0 || col < 0 || row + shape.h > size || col + shape.w > size) return false
  for (const [dr, dc] of shape.cells) {
    if (board[row + dr][col + dc] !== 0) return false
  }
  return true
}

export function nearestValidPlacement(board, shape, hoverRow, hoverCol, radius = SNAP_RADIUS) {
  if (canPlace(board, shape, hoverRow, hoverCol)) {
    return { row: hoverRow, col: hoverCol, valid: true, snapped: false, dist: 0 }
  }

  let best = null
  let bestDist = Infinity
  const span = Math.ceil(radius)
  for (let row = hoverRow - span; row <= hoverRow + span; row++) {
    for (let col = hoverCol - span; col <= hoverCol + span; col++) {
      if (row === hoverRow && col === hoverCol) continue
      const dist = Math.hypot(row - hoverRow, col - hoverCol)
      if (dist > radius) continue
      if (!canPlace(board, shape, row, col)) continue
      if (dist < bestDist - 1e-9) {
        bestDist = dist
        best = { row, col, valid: true, snapped: true, dist }
      }
    }
  }

  return best || { row: hoverRow, col: hoverCol, valid: false, snapped: false, dist: Infinity }
}

export function hoverCellFromPointer({ px, py, lift, shape, cell, bx, by }) {
  const left = px - (shape.w * cell) / 2
  const top = py - lift - (shape.h * cell) / 2
  return {
    col: Math.round((left - bx) / cell),
    row: Math.round((top - by) / cell),
  }
}
