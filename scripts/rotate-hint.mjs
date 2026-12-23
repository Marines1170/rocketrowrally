export const ROTATE_HINT_KEY = 'rrr_rotate_hint_v1'
export const ROTATE_HINT_MOVE_LIMIT = 3

export function rotateShape(shape) {
  return {
    cells: shape.cells.map(([row, col]) => [col, shape.h - 1 - row]),
    w: shape.h,
    h: shape.w,
    weight: shape.weight,
  }
}

export function canPlaceAnywhere(board, shape) {
  const size = board.length
  for (let row = 0; row <= size - shape.h; row++) {
    for (let col = 0; col <= size - shape.w; col++) {
      if (shape.cells.every(([dr, dc]) => board[row + dr][col + dc] === 0)) return true
    }
  }
  return false
}

export function rotateFitStatus(board, shape) {
  const currentFits = canPlaceAnywhere(board, shape)
  if (currentFits) {
    return { currentFits: true, rotatedFits: true, needsRotate: false }
  }

  let next = shape
  for (let turn = 0; turn < 3; turn++) {
    next = rotateShape(next)
    if (canPlaceAnywhere(board, next)) {
      return { currentFits: false, rotatedFits: true, needsRotate: true }
    }
  }

  return { currentFits: false, rotatedFits: false, needsRotate: false }
}

export function readRotateHintSeen(storage) {
  try {
    return storage.getItem(ROTATE_HINT_KEY) === '1'
  } catch {
    return false
  }
}

export function markRotateHintSeen(storage) {
  try {
    storage.setItem(ROTATE_HINT_KEY, '1')
  } catch {}
}
