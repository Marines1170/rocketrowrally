import {
  SNAP_RADIUS,
  POP_MS,
  canPlace,
  nearestValidPlacement,
  hoverCellFromPointer,
} from './snap.mjs'

const failures = []
function assert(cond, message) {
  if (!cond) failures.push(message)
}

function emptyBoard(size = 8) {
  return Array.from({ length: size }, () => Array(size).fill(0))
}

const single = { w: 1, h: 1, cells: [[0, 0]] }
const bar = { w: 3, h: 1, cells: [[0, 0], [0, 1], [0, 2]] }

assert(SNAP_RADIUS >= 1.1 && SNAP_RADIUS <= 1.35, `Snap radius should stay forgiving, got ${SNAP_RADIUS}`)
assert(POP_MS >= 90 && POP_MS <= 120, `Drop pop should land in 90-120ms, got ${POP_MS}`)

{
  const board = emptyBoard()
  const hit = nearestValidPlacement(board, single, 3, 4)
  assert(hit.valid && hit.row === 3 && hit.col === 4 && !hit.snapped, 'Exact empty cell should be preferred')
}

{
  const board = emptyBoard()
  board[3][4] = 1
  const hit = nearestValidPlacement(board, single, 3, 4)
  assert(hit.valid && hit.snapped, 'Occupied exact cell should snap to a valid neighbor')
  assert(Math.hypot(hit.row - 3, hit.col - 4) <= SNAP_RADIUS, 'Neighbor snap stayed outside the forgiving radius')
  assert(canPlace(board, single, hit.row, hit.col), 'Snapped neighbor must be a legal placement')
}

{
  const board = emptyBoard()
  board[2][2] = 1
  board[2][3] = 1
  board[2][4] = 1
  const miss = nearestValidPlacement(board, bar, 2, 2)
  assert(miss.valid && miss.snapped, 'Blocked bar hover should magnetize to the closest legal row/col')
  assert(canPlace(board, bar, miss.row, miss.col), 'Magnetized bar placement must be legal')
}

{
  const board = emptyBoard()
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) board[r][c] = 1
  const miss = nearestValidPlacement(board, single, 3, 3)
  assert(!miss.valid && !miss.snapped, 'Full board should not invent a placement')
}

{
  const board = emptyBoard()
  board[4][4] = 1
  const far = nearestValidPlacement(board, single, 4, 4, 0.5)
  assert(!far.valid, 'Radius below one cell should not jump to an orthogonal neighbor')
}

{
  const board = emptyBoard()
  board[1][1] = 1
  const ortho = nearestValidPlacement(board, single, 1, 1)
  const diagonalOnly = emptyBoard()
  diagonalOnly[1][1] = 1
  diagonalOnly[1][2] = 1
  diagonalOnly[2][1] = 1
  diagonalOnly[0][1] = 1
  diagonalOnly[1][0] = 1
  const diag = nearestValidPlacement(diagonalOnly, single, 1, 1)
  assert(ortho.valid && Math.hypot(ortho.row - 1, ortho.col - 1) === 1, 'Orthogonal neighbor should win when available')
  assert(!diag.valid, 'A diagonal-only neighbor sits outside the 1.25-cell snap radius')
}

{
  const hover = hoverCellFromPointer({
    px: 40 + 1.5 * 20,
    py: 10 + 2.5 * 20,
    lift: 0,
    shape: single,
    cell: 20,
    bx: 40,
    by: 10,
  })
  assert(hover.row === 2 && hover.col === 1, `Pointer hover cell mismatch: ${JSON.stringify(hover)}`)
}

if (failures.length) {
  console.error(failures.map((item) => `FAIL: ${item}`).join('\n'))
  process.exit(1)
}
console.log('Snap verification passed')
