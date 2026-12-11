import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const storageKey = 'bae-runner-and-friends:profile'
const browserPath = process.env.BAE_BROWSER_PATH ?? [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync)

async function checkResponsive(page) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
  const game = await page.getByRole('region', { name: 'Game arena' }).boundingBox()
  assert.ok(game && game.width <= page.viewportSize().width && game.height > 350)
}

async function saveRunnerName(page, name) {
  await page.getByRole('textbox', { name: 'Runner name', exact: true }).fill(name)
  await page.getByRole('button', { name: 'Save name' }).click()
  await page.getByRole('button', { name: 'Start run' }).waitFor()
}

async function waitForPixels(page, { left, top, width, height, color = 'cyan', timeout = 2000 }) {
  await page.waitForFunction(({ left, top, width, height, color }) => {
    const canvas = document.querySelector('canvas')
    const context = canvas.getContext('2d')
    const bounds = canvas.getBoundingClientRect()
    const worldWidth = Math.max(310, bounds.width / bounds.height * 480)
    const runnerX = Math.max(58, Math.min(worldWidth * 0.17, 152))
    const scaleX = canvas.width / worldWidth
    const scaleY = canvas.height / 480
    const pixels = context.getImageData(Math.floor((runnerX + left) * scaleX), Math.floor(top * scaleY), Math.ceil(width * scaleX), Math.ceil(height * scaleY)).data
    let matches = 0
    for (let index = 0; index < pixels.length; index += 4) {
      const red = pixels[index]
      const green = pixels[index + 1]
      const blue = pixels[index + 2]
      if (color === 'coupe') {
        if (red < 100 && green > 135 && blue > 150) matches++
        continue
      }
      if (color === 'pink' ? red > 195 && red - green > 65 && red - blue > 25 : red < 155 && green > 225 && blue > 227) return true
    }
    return matches >= 8
  }, { left, top, width, height, color }, { timeout })
}

const jumpingRunner = { left: -12, top: 230, width: 27, height: 75 }
const standingRunner = { left: -7, top: 323, width: 22, height: 14 }
const slidingRunner = { left: 25, top: 342, width: 22, height: 17 }

for (const file of ['dist/index.html', 'dist/favicon.svg']) {
  assert.ok(existsSync(file), 'Run npm run build before browser tests.')
}
await mkdir('test-results', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const origin = `http://127.0.0.1:${server.httpServer.address().port}`
let browser

try {
  browser = await chromium.launch({ executablePath: browserPath, headless: true })
  const issues = []
  const requests = []

  function monitor(page) {
    page.on('pageerror', (error) => issues.push(error.message))
    page.on('response', (response) => { if (response.status() >= 400) issues.push(`${response.status()} ${response.url()}`) })
    page.on('request', (request) => requests.push(request.url()))
  }

  const desktop = await browser.newPage({ viewport: { width: 1440, height: 940 }, reducedMotion: 'reduce' })
  monitor(desktop)
  await desktop.goto(origin)
  await desktop.getByRole('heading', { name: 'Bae Runner and Friends' }).waitFor()
  assert.equal(await desktop.title(), 'Bae Runner and Friends')
  await checkResponsive(desktop)
  await desktop.screenshot({ path: 'test-results/home-desktop.png', fullPage: true })
  await desktop.getByRole('button', { name: 'Open Store with 0 Energy' }).click()
  const store = desktop.getByRole('dialog', { name: 'Energy Store' })
  assert.equal(await store.getByRole('button', { name: 'Unlock Neon Skateboard for 15 Energy' }).isDisabled(), true)
  const addedRides = ['driftCoupe', 'rallyBuggy', 'streetBoard', 'longboard', 'cafeRacer', 'dirtBike', 'bmx', 'roadBike']
  await desktop.waitForFunction((rides) => {
    const fingerprints = rides.map((ride) => {
      const canvas = document.querySelector(`canvas[data-ride="${ride}"]`)
      const pixels = canvas?.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
      return pixels?.reduce((hash, value) => (hash * 31 + value) | 0, 0)
    })
    return fingerprints.every((fingerprint) => fingerprint !== undefined) && new Set(fingerprints).size === rides.length
  }, addedRides)
  await desktop.screenshot({ path: 'test-results/store-desktop.png', fullPage: true })
  await store.getByRole('button', { name: 'Tools', exact: true }).click()
  await store.getByText('Need 20 more Energy').waitFor()
  await desktop.keyboard.press('Escape')
  await saveRunnerName(desktop, 'Cyber Bae')
  await desktop.getByRole('button', { name: 'Leaderboard' }).click()
  await desktop.getByText('Complete a run to post your first score.').waitFor()
  await desktop.keyboard.press('Escape')

  await desktop.getByRole('button', { name: 'Settings' }).click()
  assert.equal(await desktop.getByRole('textbox', { name: 'Runner nickname' }).inputValue(), 'Cyber Bae')
  await desktop.getByRole('switch', { name: 'Sound effects' }).click()
  await desktop.getByRole('button', { name: 'Save settings' }).click()

  await desktop.getByRole('button', { name: 'Start run' }).click()
  await desktop.getByRole('button', { name: 'Pause game' }).waitFor()
  await desktop.keyboard.press('Space')
  await waitForPixels(desktop, jumpingRunner)
  await desktop.keyboard.press('KeyP')
  await desktop.getByRole('heading', { name: 'Run paused' }).waitFor()
  const pausedScore = await desktop.getByTestId('run-score').textContent()
  await desktop.waitForTimeout(240)
  assert.equal(await desktop.getByTestId('run-score').textContent(), pausedScore)
  await desktop.getByRole('button', { name: 'Resume run' }).click()
  await desktop.waitForFunction((score) => document.querySelector('[data-testid="run-score"]').textContent !== score, pausedScore)
  await desktop.getByRole('button', { name: 'Pause game' }).click()
  await desktop.getByRole('button', { name: 'Restart' }).click()
  await desktop.getByRole('button', { name: 'Pause game' }).waitFor()
  await desktop.keyboard.press('ArrowUp')
  await waitForPixels(desktop, jumpingRunner)
  await waitForPixels(desktop, standingRunner)
  await desktop.keyboard.down('ArrowDown')
  await waitForPixels(desktop, slidingRunner)
  await desktop.keyboard.up('ArrowDown')
  await waitForPixels(desktop, { left: 54, top: 349, width: 11, height: 13, color: 'pink', timeout: 7000 })
  await desktop.keyboard.press('ArrowUp')
  await waitForPixels(desktop, jumpingRunner)
  await desktop.waitForFunction(() => Number(document.querySelector('[data-testid="run-energy"]').textContent) > 0, undefined, { timeout: 2000 })
  await desktop.getByRole('heading', { name: 'Game over' }).waitFor({ timeout: 12000 })
  await desktop.getByText('New best score').waitFor()
  await desktop.getByRole('button', { name: 'Store', exact: true }).click()
  await store.getByRole('heading', { name: 'Energy Store' }).waitFor()
  await store.getByRole('button', { name: 'Close dialog' }).click()
  await desktop.screenshot({ path: 'test-results/game-over-desktop.png', fullPage: true })
  const saved = await desktop.evaluate((key) => JSON.parse(localStorage.getItem(key)), storageKey)
  assert.equal(saved.history.length, 1)
  assert.equal(saved.history[0].nickname, 'Cyber Bae')
  assert.equal(saved.leaderboard[0].id, saved.history[0].id)
  assert.ok(saved.history[0].score > 0)
  assert.ok(saved.history[0].gems > 0)
  assert.equal(saved.garage.energy, saved.history[0].gems)
  assert.equal(saved.settings.sound, false)

  await desktop.getByRole('button', { name: 'Run again' }).click()
  await desktop.getByRole('button', { name: 'Pause game' }).waitFor()
  await desktop.reload()
  assert.equal(await desktop.getByRole('button', { name: 'Sound effects' }).getAttribute('aria-pressed'), 'false')
  await desktop.getByRole('button', { name: 'Leaderboard' }).click()
  await desktop.getByRole('table', { name: 'Leaderboard' }).getByText('Cyber Bae').waitFor()
  await desktop.getByRole('button', { name: 'Run history' }).click()
  await desktop.getByRole('table', { name: 'Run history' }).getByText('Cyber Bae').waitFor()
  await desktop.getByRole('button', { name: 'Close dialog' }).click()

  await desktop.evaluate((key) => {
    const profile = JSON.parse(localStorage.getItem(key))
    profile.garage.energy = 145
    localStorage.setItem(key, JSON.stringify(profile))
  }, storageKey)
  await desktop.reload()
  await desktop.getByRole('button', { name: 'Open Store with 145 Energy' }).click()
  for (const item of ['Neon Skateboard for 15', 'Drift Coupe for 45', 'Hover Bike for 40']) {
    await store.getByRole('button', { name: `Unlock ${item} Energy` }).click()
  }
  await store.getByRole('button', { name: 'Tools', exact: true }).click()
  for (const item of ['Energy Magnet for 20', 'Slow-Mo for 25']) {
    await store.getByRole('button', { name: `Unlock ${item} Energy` }).click()
  }
  await store.getByRole('listitem').filter({ hasText: 'Slow-Mo' }).getByText('Owned').waitFor()
  const purchases = await desktop.evaluate((key) => JSON.parse(localStorage.getItem(key)).garage, storageKey)
  assert.deepEqual(purchases, { energy: 0, owned: ['foot', 'skateboard', 'driftCoupe', 'bike'], equipped: 'foot', ownedTools: ['magnet', 'slowmo'], equippedTool: null })
  await store.getByRole('button', { name: 'Garage', exact: true }).click()
  const garage = desktop.getByRole('dialog', { name: 'Garage' })
  await garage.getByRole('button', { name: 'Equip Neon Skateboard' }).click()
  const skateboard = garage.getByRole('listitem').filter({ hasText: 'Neon Skateboard' })
  await skateboard.getByText('Equipped').waitFor()
  await garage.getByRole('button', { name: 'Equip On foot' }).click()
  await garage.getByRole('button', { name: 'Equip Neon Skateboard' }).click()
  await skateboard.getByText('Equipped').waitFor()
  await garage.getByRole('button', { name: 'Equip Drift Coupe' }).click()
  await garage.getByRole('listitem').filter({ hasText: 'Drift Coupe' }).getByText('Equipped').waitFor()
  await garage.getByRole('button', { name: 'Close dialog' }).click()
  await desktop.reload()
  await desktop.getByRole('button', { name: 'Start run' }).click()
  await waitForPixels(desktop, { left: -30, top: 348, width: 10, height: 18, color: 'coupe' })
  await desktop.getByRole('button', { name: 'Bae Runner and Friends home' }).click()
  await desktop.getByRole('button', { name: 'Garage', exact: true }).click()
  await garage.getByRole('button', { name: 'Equip Hover Bike' }).click()
  await garage.getByRole('listitem').filter({ hasText: 'Hover Bike' }).getByText('Equipped').waitFor()
  await garage.getByRole('button', { name: 'Equip Energy Magnet' }).click()
  await garage.getByRole('listitem').filter({ hasText: 'Energy Magnet' }).getByText('Equipped').waitFor()
  await garage.getByRole('button', { name: 'Close dialog' }).click()
  await desktop.reload()
  await desktop.getByRole('button', { name: 'Start run' }).click()
  await desktop.getByRole('img', { name: 'Shield ready' }).waitFor()
  await desktop.getByRole('button', { name: 'Use Energy Magnet' }).waitFor()
  await desktop.keyboard.press('e')
  await desktop.getByRole('button', { name: 'Energy Magnet active' }).waitFor()
  await desktop.waitForFunction(() => Number(document.querySelector('[data-testid="run-energy"]').textContent) > 0, undefined, { timeout: 6500 })
  await desktop.getByRole('img', { name: 'Shield used' }).waitFor({ timeout: 7000 })
  await desktop.getByRole('heading', { name: 'Game over' }).waitFor({ timeout: 12000 })
  await desktop.getByRole('button', { name: 'Home', exact: true }).click()
  await desktop.getByRole('button', { name: 'Settings' }).click()
  assert.equal(await desktop.getByRole('textbox', { name: 'Runner nickname' }).inputValue(), 'Cyber Bae')
  await desktop.getByRole('button', { name: 'Reset local data' }).click()
  await desktop.getByRole('button', { name: 'Reset all data' }).click()
  await desktop.getByRole('textbox', { name: 'Runner name', exact: true }).waitFor()
  await desktop.reload()
  const reset = await desktop.evaluate((key) => JSON.parse(localStorage.getItem(key)), storageKey)
  assert.deepEqual(reset, { version: 2, hasName: false, settings: { nickname: 'Runner', sound: true }, garage: { energy: 0, owned: ['foot'], equipped: 'foot', ownedTools: [], equippedTool: null }, history: [], leaderboard: [] })
  await desktop.evaluate((key) => localStorage.setItem(key, '{ malformed'), storageKey)
  await desktop.reload()
  await desktop.getByRole('button', { name: 'Settings' }).click()
  assert.equal(await desktop.getByRole('textbox', { name: 'Runner nickname' }).inputValue(), 'Runner')
  console.log('Desktop: naming, gameplay, Store unlocks, Garage loadout, keyboard magnet, shield, scores, and local reset passed.')

  const tablet = await browser.newPage({ viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true })
  monitor(tablet)
  await tablet.goto(origin)
  await checkResponsive(tablet)
  await saveRunnerName(tablet, 'Tablet Runner')
  await tablet.getByRole('button', { name: 'Start run' }).tap()
  await tablet.getByRole('button', { name: 'Slide', exact: true }).waitFor()
  await tablet.close()
  console.log('Tablet: 768 px layout and touch controls passed.')

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, reducedMotion: 'reduce' })
  monitor(mobile)
  await mobile.goto(origin)
  await checkResponsive(mobile)
  await mobile.screenshot({ path: 'test-results/home-mobile.png', fullPage: true })
  await mobile.setViewportSize({ width: 320, height: 700 })
  await checkResponsive(mobile)
  await mobile.setViewportSize({ width: 390, height: 844 })
  await saveRunnerName(mobile, 'Mobile Runner')
  await mobile.evaluate((key) => {
    const profile = JSON.parse(localStorage.getItem(key))
    profile.garage.energy = 25
    localStorage.setItem(key, JSON.stringify(profile))
  }, storageKey)
  await mobile.reload()
  await mobile.getByRole('button', { name: 'Open Store with 25 Energy' }).tap()
  const mobileStore = mobile.getByRole('dialog', { name: 'Energy Store' })
  await mobileStore.getByRole('button', { name: 'Tools', exact: true }).tap()
  await mobile.screenshot({ path: 'test-results/store-mobile.png', fullPage: true })
  await mobileStore.getByRole('button', { name: 'Unlock Slow-Mo for 25 Energy' }).tap()
  await mobileStore.getByRole('listitem').filter({ hasText: 'Slow-Mo' }).getByText('Owned').waitFor()
  await mobileStore.getByRole('button', { name: 'Garage', exact: true }).tap()
  const mobileGarage = mobile.getByRole('dialog', { name: 'Garage' })
  await mobileGarage.getByRole('button', { name: 'Equip Slow-Mo' }).tap()
  await mobileGarage.getByRole('listitem').filter({ hasText: 'Slow-Mo' }).getByText('Equipped').waitFor()
  await mobileGarage.getByRole('button', { name: 'Close dialog' }).tap()
  await mobile.getByRole('button', { name: 'Start run' }).tap()
  await mobile.getByRole('button', { name: 'Jump', exact: true }).tap()
  await waitForPixels(mobile, jumpingRunner)
  await waitForPixels(mobile, standingRunner)
  const slide = await mobile.getByRole('button', { name: 'Slide', exact: true }).boundingBox()
  const cdp = await mobile.context().newCDPSession(mobile)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: slide.x + slide.width / 2, y: slide.y + slide.height / 2 }] })
  await waitForPixels(mobile, slidingRunner)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await mobile.getByRole('button', { name: 'Use Slow-Mo' }).tap()
  await mobile.getByRole('button', { name: 'Slow-Mo active' }).waitFor()
  await mobile.getByRole('button', { name: 'Pause game' }).tap()
  await mobile.getByRole('heading', { name: 'Run paused' }).waitFor()
  await mobile.getByRole('button', { name: 'Resume run' }).tap()
  await mobile.getByRole('heading', { name: 'Game over' }).waitFor({ timeout: 12000 })
  await mobile.getByRole('button', { name: 'Home', exact: true }).tap()
  await mobile.getByRole('button', { name: 'Start run' }).waitFor()
  assert.deepEqual(issues, [])
  assert.ok(requests.every((url) => url.startsWith(`${origin}/`)))
  console.log('Mobile: 390 px and 320 px layout, Store and Garage, touch Slow-Mo, overlays, and local-only network requests passed.')
} finally {
  try {
    await browser?.close()
  } finally {
    await new Promise((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()))
  }
}
