(function () {
  const FAMILY_KEY = 'rrr_familytest_v1'
  const STREAK_KEY = 'rrr_daily_streak_v1'
  const SHARE_URL = 'https://rocketrowrally.com'
  const PRIVACY_URL = 'https://delavidolabs.com/privacy/'
  const TRIVIA_URL = 'https://triviatumble.com/'
  const MAILTO_SUBJECT = 'Get new levels first (Rocket Row Rally)'

  function storageGet(key) {
    try { return window.localStorage.getItem(key) } catch { return null }
  }
  function storageSet(key, value) {
    try { window.localStorage.setItem(key, value) } catch {}
  }
  function storageRemove(key) {
    try { window.localStorage.removeItem(key) } catch {}
  }

  function applyFamilyQuery() {
    try {
      const params = new URLSearchParams(window.location.search)
      if (!params.has('familytest')) return
      const value = params.get('familytest')
      if (value === '0') {
        storageSet(FAMILY_KEY, '0')
        storageSet('ag_unlock_all', '0')
      } else if (value === '1') {
        storageSet(FAMILY_KEY, '1')
        storageSet('ag_unlock_all', '1')
      }
    } catch {}
  }

  function familyEnabled() {
    return storageGet(FAMILY_KEY) === '1'
  }

  function setFamilyEnabled(on) {
    storageSet(FAMILY_KEY, on ? '1' : '0')
    storageSet('ag_unlock_all', on ? '1' : '0')
  }

  applyFamilyQuery()

  function todayKey(date = new Date()) {
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0')
  }

  function shiftDay(key, delta) {
    const [year, month, day] = key.split('-').map(Number)
    const date = new Date(year, month - 1, day)
    date.setDate(date.getDate() + delta)
    return todayKey(date)
  }

  function readStreak() {
    try {
      const raw = storageGet(STREAK_KEY)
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

  function writeStreak(data) {
    storageSet(STREAK_KEY, JSON.stringify({ lastDate: data.lastDate, streak: data.streak }))
  }

  function currentStreak() {
    const data = readStreak()
    if (!data.lastDate || data.streak < 1) return 0
    const today = todayKey()
    if (data.lastDate === today || data.lastDate === shiftDay(today, -1)) return data.streak
    return 0
  }

  function recordDailyPlay() {
    const today = todayKey()
    const data = readStreak()
    if (data.lastDate === today) return data.streak || 1
    const next = data.lastDate === shiftDay(today, -1) ? (data.streak || 0) + 1 : 1
    writeStreak({ lastDate: today, streak: next })
    return next
  }

  function streakLabel(count) {
    const n = count || currentStreak()
    if (!n) return ''
    return '🔥 ' + n + '-day streak'
  }

  window.rrrDailyStreak = {
    todayKey,
    readStreak,
    currentStreak,
    recordDailyPlay,
    streakLabel,
  }

  function showToast(message) {
    let toast = document.getElementById('rrr-tester-toast')
    if (!toast) {
      toast = document.createElement('div')
      toast.id = 'rrr-tester-toast'
      toast.setAttribute('role', 'status')
      toast.setAttribute('data-testid', 'tester-toast')
      document.body.appendChild(toast)
    }
    toast.textContent = message
    toast.classList.add('is-visible')
    clearTimeout(showToast._timer)
    showToast._timer = setTimeout(() => toast.classList.remove('is-visible'), 1800)
  }

  let betaTaps = []
  function onBetaTap(event) {
    const badge = event.target && event.target.closest && event.target.closest('[aria-label="Beta version"]')
    if (!badge) return
    const now = Date.now()
    betaTaps = betaTaps.filter((stamp) => now - stamp < 2200)
    betaTaps.push(now)
    if (betaTaps.length < 5) return
    betaTaps = []
    const next = !familyEnabled()
    setFamilyEnabled(next)
    showToast(next ? 'Tester mode enabled' : 'Tester mode off')
    setTimeout(() => window.location.reload(), 450)
  }

  function gameState() {
    try { return window.__rrr && window.__rrr.current } catch { return null }
  }

  function modeLabel(state) {
    if (!state) return 'Classic'
    if (state.mode === 'daily') return 'Daily'
    if (state.mode === 'levels') {
      const level = (state.level || 0) + 1
      return 'Level ' + level
    }
    return 'Classic'
  }

  function shareText(state) {
    const score = state && Number.isFinite(state.score) ? state.score : 0
    return 'Rocket Row Rally · ' + modeLabel(state) + '\nScore: ' + score.toLocaleString() + '\n' + SHARE_URL
  }

  function isGoodScore(state) {
    if (!state) return false
    if (state.mode === 'levels' && state.missionDone) return true
    if ((state.mode === 'classic' || state.mode === 'daily') && state.score >= 150) return true
    return false
  }

  function validEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim())
  }

  function mailtoFor(email) {
    const body = 'Please add ' + email + ' to the Delavido Labs new levels list.'
    return 'mailto:support@delavidolabs.com?subject=' + encodeURIComponent(MAILTO_SUBJECT) + '&body=' + encodeURIComponent(body)
  }

  async function shareScore(button) {
    const text = shareText(gameState())
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Rocket Row Rally', text, url: SHARE_URL })
        return
      }
    } catch (error) {
      if (error && error.name === 'AbortError') return
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text)
      } else {
        const area = document.createElement('textarea')
        area.value = text
        document.body.appendChild(area)
        area.select()
        document.execCommand('copy')
        area.remove()
      }
      const original = button.textContent
      button.textContent = 'Copied!'
      button.classList.add('is-copied')
      setTimeout(() => {
        button.textContent = original
        button.classList.remove('is-copied')
      }, 1400)
    } catch {}
  }

  function ensureShareButton(card) {
    if (card.querySelector('[data-testid="share-score"]')) return
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'rrr-extra-btn'
    button.setAttribute('data-testid', 'share-score')
    button.textContent = 'Share Score'
    button.addEventListener('click', () => shareScore(button))
    const actions = card.querySelector('.rrr-extra-actions') || card
    actions.appendChild(button)
  }

  function ensureTrivia(card) {
    if (card.querySelector('[data-testid="trivia-tumble"]')) return
    const link = document.createElement('a')
    link.href = TRIVIA_URL
    link.target = '_blank'
    link.rel = 'noopener'
    link.className = 'rrr-extra-btn rrr-extra-link'
    link.setAttribute('data-testid', 'trivia-tumble')
    link.textContent = 'Try Trivia Tumble'
    const actions = card.querySelector('.rrr-extra-actions') || card
    actions.appendChild(link)
  }

  function ensureSignup(card) {
    if (card.querySelector('[data-testid="level-signup"]')) return
    const wrap = document.createElement('form')
    wrap.className = 'rrr-signup'
    wrap.setAttribute('data-testid', 'level-signup')
    wrap.setAttribute('novalidate', '')
    wrap.innerHTML = [
      '<div class="rrr-signup-title">Get new levels first.</div>',
      '<div class="rrr-signup-row">',
      '<input type="email" name="email" autocomplete="email" inputmode="email" placeholder="Email" aria-label="Email for new levels" />',
      '<button type="submit">Join</button>',
      '</div>',
      '<div class="rrr-signup-error" hidden></div>',
      '<div class="rrr-signup-note">Opens your email app to confirm — see <a href="' + PRIVACY_URL + '" target="_blank" rel="noopener">Privacy Policy</a></div>',
    ].join('')
    wrap.addEventListener('submit', (event) => {
      event.preventDefault()
      const input = wrap.querySelector('input')
      const error = wrap.querySelector('.rrr-signup-error')
      const email = (input.value || '').trim()
      if (!validEmail(email)) {
        error.hidden = false
        error.textContent = 'Enter a valid email address.'
        return
      }
      error.hidden = true
      window.location.href = mailtoFor(email)
    })
    card.appendChild(wrap)
  }

  function ensureStreakBadge(card) {
    const state = gameState()
    if (!state || state.mode !== 'daily') return
    const label = streakLabel()
    if (!label) return
    let badge = card.querySelector('[data-testid="daily-streak"]')
    if (!badge) {
      badge = document.createElement('div')
      badge.className = 'rrr-streak-badge'
      badge.setAttribute('data-testid', 'daily-streak')
      const title = card.firstElementChild
      if (title && title.nextSibling) card.insertBefore(badge, title.nextSibling)
      else card.appendChild(badge)
    }
    if (badge.textContent !== label) badge.textContent = label
  }

  function overlayCards() {
    const matches = [...document.querySelectorAll('div')].filter((el) => {
      const text = el.textContent || ''
      if (el.children.length < 2) return false
      const style = el.getAttribute('style') || ''
      if (!style.includes('flex-direction: column') && !style.includes('flex-direction:column')) return false
      return /Game over|Out of Fuel|MISSION COMPLETE|GALACTIC CHAMPION|Daily target beaten/.test(text)
        && (text.includes('Continue') || text.includes('Exit'))
        && el.getBoundingClientRect().width > 180
        && el.getBoundingClientRect().width < 420
    })
    return matches.filter((el) => !matches.some((other) => other !== el && el.contains(other)))
  }

  function resetExpandedOverlays() {
    document.querySelectorAll('[data-rrr-overlay="1"]').forEach((overlay) => {
      overlay.style.position = ''
      overlay.style.left = ''
      overlay.style.right = ''
      overlay.style.top = ''
      overlay.style.bottom = ''
      overlay.style.zIndex = ''
      overlay.style.borderRadius = ''
      overlay.style.overflowY = ''
      overlay.style.alignItems = ''
      overlay.style.padding = ''
      delete overlay.dataset.rrrOverlay
    })
  }

  function decorateOverlays() {
    const home = document.querySelector('[data-testid="home-screen"]')
    const mapOpen = [...document.querySelectorAll('div')].some((el) => (el.textContent || '').includes('Space Missions') && el.getBoundingClientRect().width > 200)
    const state = gameState()
    const endState = !!(state && (state.over || state.missionDone || state.banner))
    if ((home && home.getClientRects().length) || mapOpen || !endState) {
      resetExpandedOverlays()
      return
    }
    overlayCards().forEach((card) => {
      const text = card.textContent || ''
      const gameOver = /Game over|Out of Fuel/.test(text)
      const levelComplete = /MISSION COMPLETE|GALACTIC CHAMPION/.test(text)
      const dailyWin = /Daily target beaten/.test(text)
      if (!gameOver && !levelComplete && !dailyWin) return

      card.classList.add('rrr-end-card')
      const overlay = card.parentElement
      if (overlay) {
        overlay.dataset.rrrOverlay = '1'
        overlay.style.position = 'fixed'
        overlay.style.left = '8px'
        overlay.style.right = '8px'
        overlay.style.top = '8px'
        overlay.style.bottom = '8px'
        overlay.style.zIndex = '35'
        overlay.style.borderRadius = '18px'
        overlay.style.overflowY = 'auto'
        overlay.style.alignItems = 'center'
        overlay.style.padding = '10px'
      }
      let actions = card.querySelector('.rrr-extra-actions')
      if (!actions) {
        actions = document.createElement('div')
        actions.className = 'rrr-extra-actions'
        card.appendChild(actions)
      }
      if (gameOver || levelComplete) ensureShareButton(card)
      if (gameOver) ensureTrivia(card)
      if (state && state.mode === 'daily') {
        recordDailyPlay()
        ensureStreakBadge(card)
      }
      if (isGoodScore(state) || (dailyWin && state && state.score >= 150) || levelComplete) {
        ensureSignup(card)
      }
    })
  }

  function decorateHomeDaily() {
    const home = document.querySelector('[data-testid="home-screen"]')
    if (!home) return
    const dailyBtn = [...home.querySelectorAll('button')].find((btn) => /^Daily\b/.test((btn.textContent || '').trim()))
    if (!dailyBtn) return
    const label = streakLabel()
    let badge = home.querySelector('[data-testid="daily-streak-home"]')
    if (!label) {
      if (badge) badge.remove()
      dailyBtn.classList.remove('rrr-daily-has-streak')
      return
    }
    dailyBtn.classList.add('rrr-daily-has-streak')
    if (!badge) {
      badge = document.createElement('span')
      badge.className = 'rrr-streak-badge rrr-streak-home'
      badge.setAttribute('data-testid', 'daily-streak-home')
      dailyBtn.appendChild(badge)
    }
    if (dailyBtn.childNodes[0] && dailyBtn.childNodes[0].nodeType === 3 && dailyBtn.childNodes[0].textContent.trim() === 'Daily') {
      // keep original Daily label; badge is extra
    }
    if (badge.textContent !== label) badge.textContent = label
  }

  function decorateBranding() {
    const home = document.querySelector('[data-testid="home-screen"]')
    if (home) {
      const card = home.firstElementChild
      if (card && !card.querySelector('[data-testid="home-logo"]')) {
        const logo = document.createElement('img')
        logo.src = './assets/logo.png'
        logo.alt = ''
        logo.setAttribute('data-testid', 'home-logo')
        logo.className = 'rrr-home-logo'
        logo.decoding = 'async'
        card.insertBefore(logo, card.firstChild)
      }
    }

    const title = document.querySelector('[data-testid="game-title"]')
    if (!title) return
    const cluster = title.parentElement
    if (!cluster) return
    if (!cluster.querySelector('[data-testid="header-icon"]')) {
      const icon = document.createElement('img')
      icon.src = './assets/app-icon.png'
      icon.alt = ''
      icon.setAttribute('data-testid', 'header-icon')
      icon.className = 'rrr-header-icon'
      icon.width = 20
      icon.height = 20
      icon.decoding = 'async'
      cluster.insertBefore(icon, cluster.firstChild)
    }
    const placeholder = cluster.querySelector('svg[aria-hidden="true"]')
    if (placeholder) placeholder.style.display = 'none'
  }

  function decorateDailyHeader() {
    const state = gameState()
    if (!state || state.mode !== 'daily') return
    recordDailyPlay()
    const label = streakLabel()
    if (!label) return
    const playRoot = document.querySelector('[data-testid="game-title"]')
    if (!playRoot) return
    const host = playRoot.closest('div') && playRoot.closest('div').parentElement
    if (!host) return
    let badge = document.querySelector('[data-testid="daily-streak-header"]')
    if (!badge) {
      badge = document.createElement('div')
      badge.className = 'rrr-streak-badge rrr-streak-header'
      badge.setAttribute('data-testid', 'daily-streak-header')
      const hud = [...document.querySelectorAll('span')].find((el) => el.textContent === "TODAY'S BEST")
      const hudCard = hud && hud.parentElement
      if (hudCard && hudCard.parentElement) hudCard.parentElement.appendChild(badge)
      else host.appendChild(badge)
    }
    if (badge.textContent !== label) badge.textContent = label
  }

  let ticking = false
  function tick() {
    if (ticking) return
    ticking = true
    try {
      decorateBranding()
      decorateHomeDaily()
      decorateDailyHeader()
      decorateOverlays()
    } finally {
      ticking = false
    }
  }

  function start() {
    document.addEventListener('click', onBetaTap, true)
    let scheduled = false
    const observer = new MutationObserver(() => {
      if (scheduled) return
      scheduled = true
      requestAnimationFrame(() => {
        scheduled = false
        tick()
      })
    })
    observer.observe(document.documentElement, { childList: true, subtree: true })
    tick()
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start)
  else start()
})()
