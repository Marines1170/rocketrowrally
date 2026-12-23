export const CLASSIC_STAR_GOALS = [150, 500, 1200]
export const CLASSIC_STAR_STEP = 800

export function classicStarProgress(score) {
  if (score < CLASSIC_STAR_GOALS[0]) {
    return { frac: score / CLASSIC_STAR_GOALS[0], next: CLASSIC_STAR_GOALS[0] }
  }
  if (score < CLASSIC_STAR_GOALS[1]) {
    return {
      frac: (score - CLASSIC_STAR_GOALS[0]) / (CLASSIC_STAR_GOALS[1] - CLASSIC_STAR_GOALS[0]),
      next: CLASSIC_STAR_GOALS[1],
    }
  }
  if (score < CLASSIC_STAR_GOALS[2]) {
    return {
      frac: (score - CLASSIC_STAR_GOALS[1]) / (CLASSIC_STAR_GOALS[2] - CLASSIC_STAR_GOALS[1]),
      next: CLASSIC_STAR_GOALS[2],
    }
  }
  const extra = (score - CLASSIC_STAR_GOALS[2]) % CLASSIC_STAR_STEP
  const n = Math.floor((score - CLASSIC_STAR_GOALS[2]) / CLASSIC_STAR_STEP)
  return { frac: extra / CLASSIC_STAR_STEP, next: CLASSIC_STAR_GOALS[2] + (n + 1) * CLASSIC_STAR_STEP }
}

export function levelStarThresholds(level) {
  const goals = []
  if (level?.goal?.score) goals.push(level.goal.score)
  if (level?.two) goals.push(level.two)
  if (level?.three) goals.push(level.three)
  return [...new Set(goals)].sort((a, b) => a - b)
}

export function levelStarProgress(score, level) {
  const goals = levelStarThresholds(level)
  if (!goals.length) return classicStarProgress(score)
  if (score < goals[0]) return { frac: goals[0] ? score / goals[0] : 1, next: goals[0] }
  for (let i = 1; i < goals.length; i++) {
    if (score < goals[i]) {
      return { frac: (score - goals[i - 1]) / (goals[i] - goals[i - 1]), next: goals[i] }
    }
  }
  return { frac: 1, next: goals[goals.length - 1] }
}

export function starProgressForMode(score, mode, level) {
  return mode === 'levels' ? levelStarProgress(score, level) : classicStarProgress(score)
}

export const TAP_ROTATE_DRAG_PX = 7

export function trayTapAction({ alreadySelected, moved, distance, threshold = TAP_ROTATE_DRAG_PX }) {
  if (moved || distance >= threshold) return 'drag'
  return alreadySelected ? 'rotate' : 'select'
}
