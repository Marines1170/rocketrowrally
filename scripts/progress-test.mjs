import {
  classicStarProgress,
  levelStarProgress,
  starProgressForMode,
  trayTapAction,
} from './progress.mjs'

const failures = []
function assert(cond, message) {
  if (!cond) failures.push(message)
}

const quantumRift = {
  name: 'Quantum Rift',
  goal: { ice: 4, score: 1300 },
  two: 1750,
  three: 2450,
}

{
  const classic = classicStarProgress(45)
  assert(classic.next === 150, `Classic star progress should still use 150 as the first goal, got ${classic.next}`)
}

{
  const daily = starProgressForMode(45, 'daily')
  assert(daily.next === 150, `Daily star progress should keep the Classic 150 goal, got ${daily.next}`)
}

{
  const levels = starProgressForMode(45, 'levels', quantumRift)
  assert(levels.next === 1300, `Level 29 progress should use the 1,300 score goal, got ${levels.next}`)
  assert(levels.next !== 150, 'Level 29 progress must not fall back to the Classic 150 denominator')
  assert(Math.abs(levels.frac - 45 / 1300) < 1e-9, 'Level 29 progress fraction should be score / 1300')
}

{
  const mid = levelStarProgress(1400, quantumRift)
  assert(mid.next === 1750, `After the score goal, Level 29 should track the 1,750 two-star mark, got ${mid.next}`)
}

{
  const high = levelStarProgress(1800, quantumRift)
  assert(high.next === 2450, `After two stars, Level 29 should track the 2,450 three-star mark, got ${high.next}`)
}

{
  const linesOnly = levelStarProgress(45, { goal: { lines: 3 }, two: 220, three: 380 })
  assert(linesOnly.next === 220, `A lines-only mission should use its two-star score as the first progress goal, got ${linesOnly.next}`)
}

{
  assert(trayTapAction({ alreadySelected: false, moved: false, distance: 2 }) === 'select', 'A clean tap on an unselected tray piece should select it')
  assert(trayTapAction({ alreadySelected: true, moved: false, distance: 2 }) === 'rotate', 'A clean tap on the already selected tray piece should rotate it')
  assert(trayTapAction({ alreadySelected: true, moved: true, distance: 12 }) === 'drag', 'Moving past the drag threshold should start drag-and-drop instead of rotating')
  assert(trayTapAction({ alreadySelected: false, moved: false, distance: 7 }) === 'drag', 'A 7px move should count as a drag, not a tap')
}

if (failures.length) {
  console.error(failures.map((item) => `FAIL: ${item}`).join('\n'))
  process.exit(1)
}
console.log('Progress and tap-rotate verification passed')
