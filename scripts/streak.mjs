export const DAILY_STREAK_KEY = 'rrr_daily_streak_v1'

export function todayKey(date = new Date()) {
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0')
}

export function shiftDay(key, delta) {
  const [year, month, day] = key.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  date.setDate(date.getDate() + delta)
  return todayKey(date)
}

export function readStreak(storage) {
  try {
    const raw = storage.getItem(DAILY_STREAK_KEY)
    if (!raw) return { lastDate: '', streak: 0 }
    const parsed = JSON.parse(raw)
    const streak = Number(parsed && parsed.streak)
    return {
      lastDate: typeof parsed.lastDate === 'string' ? parsed.lastDate : '',
      streak: Number.isFinite(streak) && streak > 0 ? streak : 0,
    }
  } catch {
    return { lastDate: '', streak: 0 }
  }
}

export function recordDailyPlay(storage, today = todayKey()) {
  const data = readStreak(storage)
  if (data.lastDate === today) return data.streak || 1
  const next = data.lastDate === shiftDay(today, -1) ? (data.streak || 0) + 1 : 1
  storage.setItem(DAILY_STREAK_KEY, JSON.stringify({ lastDate: today, streak: next }))
  return next
}

export function currentStreak(storage, today = todayKey()) {
  const data = readStreak(storage)
  if (!data.lastDate || data.streak < 1) return 0
  if (data.lastDate === today || data.lastDate === shiftDay(today, -1)) return data.streak
  return 0
}
