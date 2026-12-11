import { describe, expect, it } from 'vitest'
import { heightAt, SECTION_LENGTH, sectionAt } from './course'
import { BONUS_PER_GEM, GROUND, overlaps, World, type Obstacle } from './world'

function advance(world: World, seconds: number) {
  for (let frame = 0; frame < Math.round(seconds * 120); frame++) world.step(1 / 120)
}

function inPath(world: World, obstacle: Omit<Obstacle, 'x'>) {
  world.obstacles.push({ ...obstacle, x: world.runner.x - 1 })
}

describe('endless runner simulation', () => {
  it('uses elapsed time to increase speed and distance score', () => {
    const world = new World(10_000, () => 0)
    advance(world, 5)
    expect(world.elapsed).toBeCloseTo(5)
    expect(world.speed).toBeCloseTo(330)
    expect(world.stats.score).toBe(157)
  })

  it('jumps over a barrier, rejects a second jump in midair, and lands', () => {
    const world = new World(620, () => 0)
    expect(world.jump()).toBe(true)
    advance(world, 0.25)
    expect(world.runner.bottom).toBeLessThan(GROUND - 48)
    expect(world.jump()).toBe(false)
    inPath(world, { type: 'barrier', y: GROUND - 48, width: 37, height: 48 })
    advance(world, 0.52)
    expect(world.crashed).toBe(false)
    expect(world.grounded).toBe(true)
  })

  it.each(['standing', 'sliding'] as const)('resolves a drone encounter while %s', (stance) => {
    const world = new World(620)
    world.slide(stance === 'sliding')
    inPath(world, { type: 'drone', y: GROUND - 61, width: 52, height: 28 })
    const events = world.step(1 / 120)
    expect(events).toEqual(stance === 'standing' ? ['crash'] : [])
    expect(world.crashed).toBe(stance === 'standing')
    world.slide(false)
    expect(world.runner.sliding).toBe(false)
  })

  it('stops scoring and emits the crash event once when hit by spikes', () => {
    const world = new World(620)
    inPath(world, { type: 'spikes', y: GROUND - 28, width: 64, height: 28 })
    expect(world.step(1 / 120)).toEqual(['crash'])
    const result = world.stats
    expect(world.step(1 / 120)).toEqual([])
    expect(world.stats).toEqual(result)
  })

  it('collects a gem once and adds its bonus', () => {
    const world = new World(620)
    world.gems.push({ x: world.runner.x, y: GROUND - 20 })
    expect(world.step(1 / 120)).toEqual(['gem'])
    expect(world.stats).toMatchObject({ gems: 1, score: BONUS_PER_GEM })
    expect(world.gems).toHaveLength(0)
    expect(world.step(1 / 120)).toEqual([])
  })

  it('spawns different hazards and preserves spacing on resize', () => {
    const world = new World(12_000, () => 0.8)
    advance(world, 6)
    expect(world.obstacles.map(({ type }) => type)).toContain('barrier')
    expect(world.obstacles.map(({ type }) => type)).toContain('drone')
    const obstacle = world.obstacles[0]!
    const gap = obstacle.x - world.runner.x
    world.resize(320)
    expect(obstacle.x - world.runner.x).toBeCloseTo(gap)
    expect(world.runner.x).toBe(58)
  })

  it('follows the rising and falling terrain and lands on the elevated roof', () => {
    const world = new World(10_000, () => 0)
    advance(world, 4.2)
    expect(world.runner.bottom).toBeLessThan(GROUND)
    expect(world.grounded).toBe(true)
    expect(world.jump()).toBe(true)
    advance(world, 0.85)
    expect(world.runner.bottom).toBe(GROUND - 58)
    expect(world.grounded).toBe(true)
    advance(world, 1)
    expect(world.runner.bottom).toBeGreaterThan(GROUND - 58)
    expect(world.runner.bottom).toBeLessThan(GROUND)
    expect(world.grounded).toBe(true)
    advance(world, 0.25)
    expect(world.runner.bottom).toBe(GROUND)
    advance(world, 0.75)
    expect(world.section.name).toBe('Skybridge')
  })

  it('jumps higher on the skateboard and uses the bike shield on the first hit only', () => {
    const foot = new World(620, () => 0)
    const skateboard = new World(620, () => 0, 'skateboard')
    foot.jump()
    skateboard.jump()
    advance(foot, 0.3)
    advance(skateboard, 0.3)
    expect(skateboard.runner.bottom).toBeLessThan(foot.runner.bottom - 15)

    const bike = new World(620, () => 0, 'bike')
    const obstacle = { type: 'barrier', y: GROUND - 48, width: 37, height: 48 } as const
    inPath(bike, obstacle)
    expect(bike.step(1 / 120)).toEqual(['shield'])
    expect(bike.obstacles).toHaveLength(0)
    expect(bike.crashed).toBe(false)
    inPath(bike, obstacle)
    expect(bike.step(1 / 120)).toEqual(['crash'])
  })

  it('visits all seven terrains, joins them at ground level, and adds gems along the canal slope once', () => {
    const routes = ['Neon Rooftops', 'Skybridge', 'Flood Canal', 'Lower Deck', 'Garden Terraces', 'Rail Yard', 'Reactor Ridge']
    for (const [index, route] of routes.entries()) {
      const start = index * SECTION_LENGTH
      expect(sectionAt(start).name).toBe(route)
      expect(heightAt(start)).toBe(GROUND)
    }
    expect(sectionAt(routes.length * SECTION_LENGTH).name).toBe(routes[0])
    expect(heightAt(2 * SECTION_LENGTH + 450)).toBe(GROUND + 54)
    expect(heightAt(6 * SECTION_LENGTH + 450)).toBe(GROUND - 100)

    const world = new World(5000, () => 0)
    world.step(1 / 120)
    expect(world.gems).toHaveLength(4)
    for (const jewel of world.gems) expect(jewel.y).toBeCloseTo(world.groundAt(jewel.x) - 24)
    world.resize(4800)
    world.step(1 / 120)
    expect(world.gems).toHaveLength(4)
  })

  it('pulls extra gems when the magnet is active and spends the tool for the run', () => {
    const world = new World(10_000, () => 0, 'foot', 'magnet')
    world.gems.push({ x: world.runner.x + 35, y: GROUND - 68 })
    advance(world, 0.1)
    expect(world.collected).toBe(0)
    expect(world.activateTool()).toBe(true)
    expect(world.activateTool()).toBe(false)
    advance(world, 0.2)
    expect(world.collected).toBe(1)
    expect(world.toolStatus).toBe('active')
    advance(world, 4.81)
    expect(world.toolStatus).toBe('spent')
  })

  it('runs slow motion for three real seconds before returning to normal travel', () => {
    const world = new World(10_000, () => 0, 'foot', 'slowmo')
    const normal = new World(10_000, () => 0)
    expect(world.activateTool()).toBe(true)
    advance(world, 2)
    advance(normal, 2)
    expect(world.distance).toBeLessThan(normal.distance * 0.6)
    expect(world.toolRemaining).toBeCloseTo(1)
    expect(world.stats.seconds).toBeCloseTo(2)
    advance(world, 1.01)
    expect(world.toolStatus).toBe('spent')
    const distance = world.distance
    world.step(1 / 120)
    expect(world.distance - distance).toBeCloseTo(world.speed / 120)
    expect(world.activateTool()).toBe(false)
  })

  it('treats the edges of rectangles as non-colliding', () => {
    const a = { x: 0, y: 0, width: 10, height: 10 }
    expect(overlaps(a, { ...a, x: 10 })).toBe(false)
    expect(overlaps(a, { ...a, x: 9 })).toBe(true)
  })
})
