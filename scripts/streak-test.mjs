import { currentStreak, recordDailyPlay, todayKey } from './streak.mjs'

const failures = []
function assert(cond, message) {
  if (!cond) failures.push(message)
}

function memoryStorage(seed = {}) {
  const data = { ...seed }
  return {
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => { data[key] = String(value) },
  }
}

{
  const storage = memoryStorage()
  assert(recordDailyPlay(storage, '2026-12-22') === 1, 'First Daily play should start a 1-day streak')
  assert(recordDailyPlay(storage, '2026-12-22') === 1, 'Playing Daily twice on the same day should not increment the streak')
  assert(recordDailyPlay(storage, '2026-12-23') === 2, 'Playing Daily on the next calendar day should increment the streak')
  assert(recordDailyPlay(storage, '2026-12-25') === 1, 'Skipping a day should reset the Daily streak to 1')
  assert(currentStreak(storage, '2026-12-25') === 1, 'Current streak should stay live on the day it was recorded')
  assert(currentStreak(storage, '2026-12-26') === 1, 'Current streak should remain visible the following day until it is broken')
  assert(currentStreak(storage, '2026-12-27') === 0, 'Current streak should drop to 0 after a missed day')
}

{
  const today = todayKey(new Date(2026, 11, 24))
  assert(today === '2026-12-24', `Local YYYY-MM-DD key should use the local calendar date, got ${today}`)
}

if (failures.length) {
  console.error(failures.map((item) => `FAIL: ${item}`).join('\n'))
  process.exit(1)
}
console.log('Daily streak verification passed')
