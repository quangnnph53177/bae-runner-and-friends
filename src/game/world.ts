import { GROUND, heightAt, SECTION_LENGTH, sectionAt } from './course'
import { rides, type RideId } from './rides'
import { MAGNET_RADIUS, tools, type ToolId } from './tools'

export { GROUND } from './course'
export const WORLD_HEIGHT = 480
export const BONUS_PER_GEM = 25

export type ObstacleType = 'barrier' | 'spikes' | 'drone'
export type GameEvent = 'jump' | 'gem' | 'shield' | 'crash'
export type Rect = { x: number; y: number; width: number; height: number }
export type Obstacle = Rect & { type: ObstacleType }
export type Gem = { x: number; y: number }
export type Burst = { x: number; y: number; age: number; color: string }

export type RunStats = { score: number; gems: number; seconds: number }
export type ToolStatus = 'ready' | 'active' | 'spent'

const obstacles: Record<ObstacleType, { width: number; height: number; clearance: number }> = {
  barrier: { width: 37, height: 48, clearance: 0 },
  spikes: { width: 64, height: 28, clearance: 0 },
  drone: { width: 52, height: 28, clearance: 33 },
}

const startingSpeed = 300
const maximumSpeed = 640
const jumpVelocity = -640
const gravity = 1700

export function overlaps(a: Rect, b: Rect) {
  return a.x < b.x + b.width && a.x + a.width > b.x &&
    a.y < b.y + b.height && a.y + a.height > b.y
}

export class World {
  readonly obstacles: Obstacle[] = []
  readonly gems: Gem[] = []
  readonly bursts: Burst[] = []
  readonly runner = { x: 110, bottom: GROUND, velocity: 0, sliding: false }
  elapsed = 0
  distance = 0
  scenery = 0
  collected = 0
  crashed = false
  shield: boolean
  private nextObstacle = 0.45
  private nextTrailSection = 0
  private firstObstacle = true
  private slideHeld = false
  private toolUsed = false
  private remaining = 0
  private runTime = 0

  constructor(public width: number, private readonly random = Math.random, readonly ride: RideId = 'foot', readonly tool: ToolId | null = null) {
    this.shield = ride === 'bike'
    this.resize(width)
  }

  resize(width: number) {
    this.width = width
    // Keep the runner and incoming hazards the same distance apart on resize.
    const x = Math.max(58, Math.min(width * 0.17, 152))
    const shift = x - this.runner.x
    this.runner.x = x
    for (const entity of [...this.obstacles, ...this.gems, ...this.bursts]) entity.x += shift
  }

  get speed() {
    return Math.min(maximumSpeed, startingSpeed + this.elapsed * 6)
  }

  get stats(): RunStats {
    return { score: Math.floor(this.distance / 10) + this.collected * BONUS_PER_GEM, gems: this.collected, seconds: this.runTime }
  }

  get section() {
    return sectionAt(this.scenery)
  }

  get toolRemaining() {
    return this.remaining
  }

  get toolStatus(): ToolStatus {
    if (this.remaining > 0) return 'active'
    return this.toolUsed ? 'spent' : 'ready'
  }

  groundAt(x: number) {
    return heightAt(this.scenery + (x - this.runner.x))
  }

  get grounded() {
    return this.runner.velocity === 0 && this.runner.bottom === this.groundAt(this.runner.x)
  }

  get hitbox(): Rect {
    const { x, bottom, sliding } = this.runner
    const height = sliding ? 23 : 47
    return { x: x - 13, y: bottom - height, width: sliding ? 40 : 26, height: height - 2 }
  }

  jump() {
    if (!this.grounded || this.crashed) return false
    const ride = rides[this.ride]
    this.runner.velocity = jumpVelocity * ('jumpScale' in ride ? ride.jumpScale : 1)
    this.runner.sliding = false
    this.bursts.push({ x: this.runner.x - 8, y: this.runner.bottom - 4, age: 0, color: '#77f8ff' })
    return true
  }

  slide(held: boolean) {
    this.slideHeld = held
    this.runner.sliding = held && this.grounded && this.runner.velocity === 0
  }

  activateTool() {
    if (!this.tool || this.toolUsed || this.crashed) return false
    this.toolUsed = true
    this.remaining = tools[this.tool].duration
    return true
  }

  step(realDelta: number): GameEvent[] {
    const events: GameEvent[] = []
    if (this.crashed || realDelta <= 0) return events

    const activeTime = Math.min(realDelta, this.remaining)
    this.remaining = Math.max(0, this.remaining - realDelta)
    const delta = this.tool === 'slowmo' ? realDelta - activeTime * 0.45 : realDelta

    this.runTime += realDelta
    this.elapsed += delta
    const speed = this.speed
    const travel = speed * Math.max(0.58, Math.min(1, this.width / 620)) * delta
    const wasGrounded = this.grounded
    this.distance += speed * delta
    this.scenery += travel

    const floor = this.groundAt(this.runner.x)
    if (wasGrounded) {
      this.runner.bottom = floor
    } else {
      this.runner.velocity += gravity * delta
      this.runner.bottom = Math.min(floor, this.runner.bottom + this.runner.velocity * delta)
      if (this.runner.bottom === floor) {
        this.runner.velocity = 0
        this.runner.sliding = this.slideHeld
        this.bursts.push({ x: this.runner.x, y: floor - 3, age: 0, color: '#bc8dff' })
      }
    }

    const hitbox = this.hitbox
    for (let index = this.obstacles.length - 1; index >= 0; index--) {
      const obstacle = this.obstacles[index]!
      obstacle.x -= travel
      if (obstacle.x + obstacle.width < -20) this.obstacles.splice(index, 1)
      else if (overlaps(hitbox, {
        x: obstacle.x + 4, y: obstacle.y + 4, width: obstacle.width - 8, height: obstacle.height - 4,
      })) {
        if (!this.shield) {
          this.crashed = true
          break
        }
        this.shield = false
        this.obstacles.splice(index, 1)
        events.push('shield')
        this.bursts.push({ x: this.runner.x, y: this.runner.bottom - 28, age: 0, color: '#ffcf87' })
      }
    }

    const magnetTime = this.tool === 'magnet' ? activeTime : 0
    const targetX = hitbox.x + hitbox.width / 2
    const targetY = hitbox.y + hitbox.height / 2
    for (let index = this.gems.length - 1; index >= 0; index--) {
      const gem = this.gems[index]!
      gem.x -= travel
      if (magnetTime > 0 && !this.crashed) {
        const dx = targetX - gem.x
        const dy = targetY - gem.y
        const distance = Math.hypot(dx, dy)
        if (distance > 0 && distance <= MAGNET_RADIUS) {
          const pull = Math.min(1, 720 * magnetTime / distance)
          gem.x += dx * pull
          gem.y += dy * pull
        }
      }
      if (gem.x < -20) this.gems.splice(index, 1)
      else if (!this.crashed && overlaps(hitbox, { x: gem.x - 9, y: gem.y - 9, width: 18, height: 18 })) {
        this.gems.splice(index, 1)
        this.collected++
        events.push('gem')
        this.bursts.push({ x: gem.x, y: gem.y, age: 0, color: '#6afaff' })
      }
    }

    for (let index = this.bursts.length - 1; index >= 0; index--) {
      const burst = this.bursts[index]!
      burst.age += delta
      if (burst.age >= 0.4) this.bursts.splice(index, 1)
    }

    if (this.crashed) {
      events.push('crash')
      this.bursts.push({ x: this.runner.x, y: this.runner.bottom - 24, age: 0.14, color: '#ff5cb7' })
    } else {
      this.nextObstacle -= delta
      if (this.nextObstacle <= 0) this.spawn()
      this.spawnTerrainEnergy()
    }
    return events
  }

  private spawnTerrainEnergy() {
    const visibleEnd = this.scenery + (this.width - this.runner.x)
    while (this.nextTrailSection <= visibleEnd) {
      const start = this.nextTrailSection
      for (const offset of sectionAt(start).trail ?? []) {
        const distance = start + offset
        const x = this.runner.x + distance - this.scenery
        this.gems.push({ x, y: heightAt(distance) - 24 })
      }
      this.nextTrailSection += SECTION_LENGTH
    }
  }

  private spawn() {
    const x = this.width + 24
    const floor = this.groundAt(x)
    // Keep space for landing and sliding on each side of a hazard.
    if (this.groundAt(x - 96) !== floor || this.groundAt(x + 96) !== floor) {
      this.nextObstacle = 0.1
      return
    }
    const roll = this.random()
    const type = this.firstObstacle || this.elapsed < 3 || roll < 0.43 ? 'barrier' : roll < 0.69 ? 'spikes' : 'drone'
    const { width, height, clearance } = obstacles[type]
    this.obstacles.push({ x, y: floor - clearance - height, width, height, type })

    const gemY = type === 'drone' ? floor - 17 : floor - (type === 'spikes' ? 80 : 92)
    if (this.firstObstacle || this.random() > 0.18) {
      this.gems.push({ x: x - 7, y: gemY + (type === 'drone' ? 0 : 14) })
      this.gems.push({ x: x + 19, y: gemY })
      this.gems.push({ x: x + 45, y: gemY + (type === 'drone' ? 0 : 14) })
    }
    this.firstObstacle = false
    this.nextObstacle = Math.max(0.98, 1.77 - this.elapsed / 95) + this.random() * 0.43
  }
}
