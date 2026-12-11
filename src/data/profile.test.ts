import { describe, expect, it } from 'vitest'
import { cleanNickname, defaultProfile, equipRide, equipTool, parseProfile, readProfile, recordRun, STORAGE_KEY, unlockItem, writeProfile, type Run } from './profile'

function makeRun(value: number, score = value): Run {
  return { id: `run-${value}`, nickname: 'Bae', score, gems: value, seconds: 5, endedAt: value }
}

describe('local profile', () => {
  it.each([null, '{broken', '42', '[]', '{"version":99}'])('handles invalid stored data %s', (value) => {
    expect(parseProfile(value)).toEqual(defaultProfile())
  })

  it('recovers valid records and settings from partially malformed data', () => {
    const run = makeRun(1)
    const data = parseProfile(JSON.stringify({ settings: { nickname: '  Alex  ', sound: 0 }, history: [run, null, { ...run, score: -4 }, run] }))
    expect(data.settings).toEqual({ nickname: 'Alex', sound: true })
    expect(data.hasName).toBe(true)
    expect(data.history).toEqual([run])
    expect(data.leaderboard).toEqual([run])
  })

  it('keeps the latest 30 unique runs and the all-time top 10', () => {
    let profile = recordRun(defaultProfile(), makeRun(0, 999))
    for (let index = 1; index <= 42; index++) profile = recordRun(profile, makeRun(index))
    profile = recordRun(profile, makeRun(42))
    expect(profile.history.map(({ gems }) => gems)).toEqual(Array.from({ length: 30 }, (_, index) => 42 - index))
    expect(profile.leaderboard.map(({ score }) => score)).toEqual([999, 42, 41, 40, 39, 38, 37, 36, 35, 34])
    expect(parseProfile(JSON.stringify(profile))).toEqual(profile)
  })

  it('stores and reloads data under the profile key', () => {
    const data = new Map<string, string>()
    const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value) } }
    const profile = recordRun(defaultProfile(), makeRun(1))
    expect(writeProfile(profile, storage)).toBe(true)
    expect(data.has(STORAGE_KEY)).toBe(true)
    expect(readProfile(storage)).toEqual(profile)
  })

  it('credits saved gems from a legacy profile only once per distinct run', () => {
    const recent = makeRun(8)
    const best = makeRun(21, 1000)
    const profile = parseProfile(JSON.stringify({ version: 1, history: [recent], leaderboard: [recent, best] }))
    expect(profile.garage.energy).toBe(29)
    const purchased = unlockItem(profile, 'skateboard')
    expect(parseProfile(JSON.stringify(purchased)).garage).toMatchObject({ energy: 14, owned: ['foot', 'skateboard'], equipped: 'foot' })
  })

  it('preserves a saved balance and loadout from before tools were added', () => {
    const profile = parseProfile(JSON.stringify({ version: 2, garage: { energy: 27, owned: ['foot', 'bike'], equipped: 'bike' } }))
    expect(profile.garage).toEqual({ energy: 27, owned: ['foot', 'bike'], equipped: 'bike', ownedTools: [], equippedTool: null })
  })

  it('stores the eight additional vehicle unlocks and preserves an equipped bike', () => {
    let profile = recordRun(defaultProfile(), makeRun(221))
    const newRides = ['driftCoupe', 'rallyBuggy', 'streetBoard', 'longboard', 'cafeRacer', 'dirtBike', 'bmx', 'roadBike'] as const
    for (const ride of newRides) profile = unlockItem(profile, ride)
    profile = equipRide(profile, 'roadBike')
    expect(profile.garage.energy).toBe(0)
    expect(profile.garage.owned).toHaveLength(9)
    expect(profile.garage.owned).toEqual(expect.arrayContaining([...newRides]))
    expect(parseProfile(JSON.stringify(profile)).garage).toEqual(profile.garage)
  })

  it('spends Energy once per unlock and preserves ownership when switching rides', () => {
    let profile = recordRun(defaultProfile(), makeRun(54))
    expect(unlockItem(defaultProfile(), 'skateboard')).toEqual(defaultProfile())
    expect(recordRun(profile, makeRun(54))).toBe(profile)
    profile = unlockItem(profile, 'bike')
    expect(unlockItem(profile, 'skateboard')).toBe(profile)
    profile = recordRun(profile, makeRun(2))
    profile = unlockItem(profile, 'skateboard')
    profile = equipRide(profile, 'bike')
    expect(profile.garage).toMatchObject({ energy: 1, owned: ['foot', 'skateboard', 'bike'], equipped: 'bike' })
    expect(parseProfile(JSON.stringify(profile))).toEqual(profile)
  })

  it('unlocks tools once and lets the player equip one separately from a vehicle', () => {
    let profile = recordRun(defaultProfile(), makeRun(60))
    expect(equipTool(profile, 'magnet')).toBe(profile)
    profile = unlockItem(profile, 'skateboard')
    profile = equipRide(profile, 'skateboard')
    profile = unlockItem(profile, 'magnet')
    expect(profile.garage.equippedTool).toBeNull()
    expect(unlockItem(profile, 'magnet')).toBe(profile)
    profile = equipTool(profile, 'magnet')
    profile = unlockItem(profile, 'slowmo')
    profile = equipTool(profile, 'slowmo')
    expect(profile.garage).toEqual({ energy: 0, owned: ['foot', 'skateboard'], equipped: 'skateboard', ownedTools: ['magnet', 'slowmo'], equippedTool: 'slowmo' })
    expect(parseProfile(JSON.stringify(profile))).toEqual(profile)
    expect(equipTool(profile, null).garage.equippedTool).toBeNull()
  })

  it('handles blocked storage and limits nickname length in Unicode code points', () => {
    const blocked = () => { throw new Error('Storage blocked') }
    expect(readProfile({ getItem: blocked })).toEqual(defaultProfile())
    expect(writeProfile(defaultProfile(), { setItem: blocked })).toBe(false)
    expect(cleanNickname('  ')).toBe('Runner')
    expect(cleanNickname('🏃'.repeat(25))).toBe('🏃'.repeat(20))
  })
})
