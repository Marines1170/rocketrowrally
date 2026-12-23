import {
  ROTATE_HINT_KEY,
  canPlaceAnywhere,
  markRotateHintSeen,
  readRotateHintSeen,
  rotateFitStatus,
  rotateShape,
} from './rotate-hint.mjs'

const failures = []
function assert(cond, message) {
  if (!cond) failures.push(message)
}

function emptyBoard(size = 8) {
  return Array.from({ length: size }, () => Array(size).fill(0))
}

function memoryStorage(initial = {}) {
  const data = { ...initial }
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null
    },
    setItem(key, value) {
      data[key] = String(value)
    },
  }
}

const bar = { w: 3, h: 1, cells: [[0, 0], [0, 1], [0, 2]], weight: 3 }
const square = { w: 2, h: 2, cells: [[0, 0], [0, 1], [1, 0], [1, 1]], weight: 4 }
const single = { w: 1, h: 1, cells: [[0, 0]], weight: 1 }

{
  const rotated = rotateShape(bar)
  assert(rotated.w === 1 && rotated.h === 3, 'Rotating a 3-bar should swap width and height')
  assert(JSON.stringify(rotated.cells) === JSON.stringify([[0, 0], [1, 0], [2, 0]]), 'Rotated bar cells should stand upright')
}

{
  const board = emptyBoard()
  assert(canPlaceAnywhere(board, bar), 'A horizontal bar should fit on an empty board')
  const status = rotateFitStatus(board, bar)
  assert(status.currentFits && !status.needsRotate, 'Empty board should not ask the player to rotate a fitting bar')
}

{
  const board = emptyBoard()
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      if (col !== 3) board[row][col] = 1
    }
  }
  board[0][3] = 0
  board[1][3] = 0
  board[2][3] = 0
  const status = rotateFitStatus(board, bar)
  assert(!status.currentFits, 'A horizontal bar should not fit in a one-column gap')
  assert(status.rotatedFits && status.needsRotate, 'The same bar should fit after a 90° rotation')
}

{
  const board = emptyBoard()
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      if (!(row === 4 && col >= 2 && col <= 4)) board[row][col] = 1
    }
  }
  const vertical = rotateShape(bar)
  const status = rotateFitStatus(board, vertical)
  assert(!status.currentFits, 'A vertical bar should not fit in a one-row gap')
  assert(status.needsRotate, 'A vertical bar should fit after rotating into the open row')
}

{
  const board = emptyBoard()
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) board[row][col] = 1
  }
  board[7][7] = 0
  const status = rotateFitStatus(board, bar)
  assert(!status.currentFits && !status.rotatedFits && !status.needsRotate, 'A fully blocked board should not claim rotation will help')
}

{
  const board = emptyBoard()
  board[0][0] = 1
  const status = rotateFitStatus(board, square)
  assert(status.currentFits && !status.needsRotate, 'A square that still fits should not trigger rotate-to-fit')
}

{
  const board = emptyBoard()
  for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) board[row][col] = 1
  const status = rotateFitStatus(board, single)
  assert(!status.needsRotate, 'A single block has no useful rotation when the board is full')
}

{
  const storage = memoryStorage()
  assert(!readRotateHintSeen(storage), 'A fresh session should not have seen the rotate hint')
  markRotateHintSeen(storage)
  assert(readRotateHintSeen(storage), 'Marking the hint seen should persist in storage')
  assert(storage.getItem(ROTATE_HINT_KEY) === '1', 'Rotate hint storage key should stay stable')
}

{
  const storage = memoryStorage({ [ROTATE_HINT_KEY]: '1' })
  assert(readRotateHintSeen(storage), 'Returning players should skip the first-time rotate hint')
}

if (failures.length) {
  console.error(failures.map((item) => `FAIL: ${item}`).join('\n'))
  process.exit(1)
}
console.log('Rotate hint verification passed')
