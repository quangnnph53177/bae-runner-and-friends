import { rideIds, rides, type RideId } from '../game/rides'
import { toolIds, tools, type ToolId } from '../game/tools'
import type { RunStats } from '../game/world'

export const STORAGE_KEY = 'bae-runner-and-friends:profile'
export const NICKNAME_LIMIT = 20
export const HISTORY_LIMIT = 30
export const LEADERBOARD_LIMIT = 10
const DEFAULT_NICKNAME = 'Runner'

export type Settings = { nickname: string; sound: boolean }
export type Run = RunStats & { id: string; nickname: string; endedAt: number }
type Garage = { energy: number; owned: RideId[]; equipped: RideId; ownedTools: ToolId[]; equippedTool: ToolId | null }
export type Profile = { version: 2; hasName: boolean; settings: Settings; garage: Garage; history: Run[]; leaderboard: Run[] }
export type StoreItemId = RideId | ToolId
type ReadStorage = Pick<Storage, 'getItem'>
type WriteStorage = Pick<Storage, 'setItem'>

export function cleanNickname(value: string, fallback = DEFAULT_NICKNAME) {
  return Array.from(value.replace(/\p{Cc}/gu, '').trim()).slice(0, NICKNAME_LIMIT).join('') || fallback
}

export function defaultProfile(): Profile {
  return {
    version: 2,
    hasName: false,
    settings: { nickname: DEFAULT_NICKNAME, sound: true },
    garage: { energy: 0, owned: ['foot'], equipped: 'foot', ownedTools: [], equippedTool: null },
    history: [],
    leaderboard: [],
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER
}

function parseRun(value: unknown): Run | undefined {
  if (!isRecord(value)) return undefined
  const { id, nickname, score, gems, seconds, endedAt } = value
  if (typeof id !== 'string' || !id || id.length > 80 || typeof nickname !== 'string' ||
      !validNumber(score) || !validNumber(gems) || !validNumber(seconds) ||
      !validNumber(endedAt) || endedAt > 8.64e15) return undefined

  return { id, nickname: cleanNickname(nickname), score: Math.floor(score), gems: Math.floor(gems), seconds, endedAt }
}

function parseRuns(values: unknown) {
  return Array.isArray(values) ? values.map(parseRun).filter((run) => run !== undefined) : []
}

function uniqueRuns(runs: Run[]) {
  return Array.from(new Map(runs.map((run) => [run.id, run])).values())
}

function rankRuns(runs: Run[]) {
  return uniqueRuns(runs)
    .sort((a, b) => b.score - a.score || b.gems - a.gems || a.endedAt - b.endedAt)
    .slice(0, LEADERBOARD_LIMIT)
}

function parseGarage(value: unknown): Garage {
  const defaults = defaultProfile().garage
  if (!isRecord(value)) return defaults
  const savedOwnership = Array.isArray(value.owned) ? value.owned : []
  const savedTools = Array.isArray(value.ownedTools) ? value.ownedTools : []
  const owned = rideIds.filter((ride) => ride === 'foot' || savedOwnership.includes(ride))
  const ownedTools = toolIds.filter((tool) => savedTools.includes(tool))
  return {
    energy: validNumber(value.energy) ? Math.floor(value.energy) : 0,
    owned,
    equipped: owned.find((ride) => ride === value.equipped) ?? 'foot',
    ownedTools,
    equippedTool: ownedTools.find((tool) => tool === value.equippedTool) ?? null,
  }
}

export function parseProfile(raw: string | null): Profile {
  const defaults = defaultProfile()
  if (raw === null) return defaults
  try {
    const value: unknown = JSON.parse(raw)
    if (!isRecord(value) || (value.version !== undefined && value.version !== 1 && value.version !== 2)) return defaults

    if (isRecord(value.settings)) {
      const { nickname, sound } = value.settings
      if (typeof nickname === 'string') {
        const cleaned = cleanNickname(nickname, '')
        if (cleaned) {
          defaults.settings.nickname = cleaned
          defaults.hasName = value.version === 2 ? value.hasName === true : cleaned !== DEFAULT_NICKNAME
        }
      }
      if (typeof sound === 'boolean') defaults.settings.sound = sound
    }
    const history = uniqueRuns(parseRuns(value.history)).sort((a, b) => b.endedAt - a.endedAt)
    const leaderboard = rankRuns([...parseRuns(value.leaderboard), ...history])
    const garage = parseGarage(value.garage)
    if (value.version !== 2) {
      const previousRuns = uniqueRuns([...leaderboard, ...history.slice(0, HISTORY_LIMIT)])
      garage.energy = Math.min(Number.MAX_SAFE_INTEGER, previousRuns.reduce((energy, run) => energy + run.gems, 0))
    }
    return {
      ...defaults,
      garage,
      history: history.slice(0, HISTORY_LIMIT),
      leaderboard,
    }
  } catch {
    return defaults
  }
}

export function readProfile(storage?: ReadStorage) {
  try {
    return parseProfile((storage ?? window.localStorage).getItem(STORAGE_KEY))
  } catch {
    return defaultProfile()
  }
}

export function writeProfile(profile: Profile, storage?: WriteStorage) {
  try {
    (storage ?? window.localStorage).setItem(STORAGE_KEY, JSON.stringify(profile))
    return true
  } catch {
    return false
  }
}

export function recordRun(profile: Profile, run: Run): Profile {
  if (profile.history.some(({ id }) => id === run.id) || profile.leaderboard.some(({ id }) => id === run.id)) return profile
  return {
    ...profile,
    garage: { ...profile.garage, energy: Math.min(Number.MAX_SAFE_INTEGER, profile.garage.energy + run.gems) },
    history: uniqueRuns([run, ...profile.history]).sort((a, b) => b.endedAt - a.endedAt).slice(0, HISTORY_LIMIT),
    leaderboard: rankRuns([run, ...profile.leaderboard]),
  }
}

export function equipRide(profile: Profile, ride: RideId): Profile {
  const { garage } = profile
  if (garage.equipped === ride || !garage.owned.includes(ride)) return profile
  return { ...profile, garage: { ...garage, equipped: ride } }
}

export function equipTool(profile: Profile, tool: ToolId | null): Profile {
  const { garage } = profile
  if (garage.equippedTool === tool || (tool !== null && !garage.ownedTools.includes(tool))) return profile
  return { ...profile, garage: { ...garage, equippedTool: tool } }
}

function isTool(item: StoreItemId): item is ToolId {
  return toolIds.some((tool) => tool === item)
}

export function unlockItem(profile: Profile, item: StoreItemId): Profile {
  const { garage } = profile
  if (isTool(item)) {
    const { cost } = tools[item]
    if (garage.ownedTools.includes(item) || garage.energy < cost) return profile
    return {
      ...profile,
      garage: { ...garage, energy: garage.energy - cost, ownedTools: toolIds.filter((id) => id === item || garage.ownedTools.includes(id)) },
    }
  }

  const { cost } = rides[item]
  if (garage.owned.includes(item)) return profile
  if (garage.energy < cost) return profile
  return {
    ...profile,
    garage: { ...garage, energy: garage.energy - cost, owned: rideIds.filter((id) => id === item || garage.owned.includes(id)) },
  }
}

export function createRun(stats: RunStats, nickname: string): Run {
  const endedAt = Date.now()
  const id = globalThis.crypto?.randomUUID?.() ?? `${endedAt}-${Math.random().toString(36).slice(2)}`
  return { ...stats, id, nickname, endedAt }
}
