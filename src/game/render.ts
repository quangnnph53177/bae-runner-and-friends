import { GROUND, WORLD_HEIGHT, type Obstacle, type World } from './world'
import type { RideId } from './rides'
import { drawRideArt } from './ride-art'
import { MAGNET_RADIUS } from './tools'

type Context = CanvasRenderingContext2D

function polygon(ctx: Context, points: ReadonlyArray<readonly [number, number]>, fill: string) {
  ctx.beginPath()
  points.forEach(([x, y], index) => {
    if (index === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
}

function line(ctx: Context, x1: number, y1: number, x2: number, y2: number, color: string, width = 1) {
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
}

function panel(ctx: Context, x: number, y: number, width: number, height: number, radius: number, color: string | CanvasGradient, border?: string) {
  ctx.beginPath()
  ctx.roundRect(x, y, width, height, radius)
  ctx.fillStyle = color
  ctx.fill()
  if (border) {
    ctx.strokeStyle = border
    ctx.lineWidth = 1.25
    ctx.stroke()
  }
}

function noise(index: number) {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453
  return value - Math.floor(value)
}

function skyline(ctx: Context, width: number, scroll: number, layer: number) {
  const pitch = [35, 54, 74][layer]!
  const steps = layer === 2 ? 15 : 11
  const offset = scroll * [0.12, 0.27, 0.5][layer]!
  const base = 342 + layer * 11
  const first = Math.floor(offset / pitch)

  for (let index = first - 1; index < first + width / pitch + 1; index++) {
    const seed = index + layer * 113
    const x = index * pitch - offset
    const size = pitch * (0.58 + noise(seed + 20) * 0.36)
    const height = 23 + noise(seed) * (102 + layer * 25)
    const top = base - height
    const fill = ['#251940', '#1b1434', '#100f24'][layer]!
    const trim = ['#452959', '#39274e', '#2a2141'][layer]!
    ctx.fillStyle = fill
    ctx.fillRect(x, top, size, height)
    line(ctx, x, top, x + size, top, trim)

    if (noise(seed + 14) > 0.64) {
      ctx.fillStyle = fill
      ctx.fillRect(x + size * 0.32, top - 12, size * 0.34, 13)
      line(ctx, x + size * 0.5, top - 24, x + size * 0.5, top - 12, trim)
      ctx.fillStyle = layer === 2 ? '#b149b0' : '#744478'
      ctx.fillRect(x + size * 0.5 - 1, top - 25, 2, 2)
    }

    for (let row = 0; top + 10 + row * steps < base - 8; row++) {
      for (let column = 0; 11 + column * 10 < size; column++) {
        const light = noise(seed * 19 + row * 13 + column * 7)
        if (light < 0.47) continue
        ctx.fillStyle = light > 0.89 ? '#634166' : layer === 2 ? '#23203d' : '#38264f'
        ctx.fillRect(x + 5 + column * 10, top + 8 + row * steps, 3, 4)
      }
    }
  }
}

function backdrop(ctx: Context, width: number, scroll: number, time: number, tint: string) {
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND)
  sky.addColorStop(0, '#101027')
  sky.addColorStop(0.57, '#211637')
  sky.addColorStop(1, tint)
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, width, WORLD_HEIGHT)

  const glowX = width * 0.72
  const horizon = ctx.createRadialGradient(glowX, 265, 20, glowX, 265, Math.max(260, width * 0.46))
  horizon.addColorStop(0, '#a142a58c')
  horizon.addColorStop(0.53, '#702e865e')
  horizon.addColorStop(1, '#34205000')
  ctx.fillStyle = horizon
  ctx.fillRect(0, 0, width, GROUND)

  for (let index = 0; index < Math.ceil(width / 12); index++) {
    const x = noise(index + 200) * width
    const y = 23 + noise(index + 800) * 226
    const alpha = 0.15 + noise(index + 400) * 0.38 + Math.sin(time * 1.4 + index) * 0.08
    ctx.fillStyle = `rgba(206,198,255,${alpha})`
    ctx.fillRect(x, y, index % 10 === 0 ? 2 : 1, 1)
  }

  const radius = Math.min(74, width * 0.16)
  const moonY = 193
  const moon = ctx.createLinearGradient(0, moonY - radius, 0, moonY + radius)
  moon.addColorStop(0, '#a566c4')
  moon.addColorStop(1, '#d570b0')
  ctx.save()
  ctx.beginPath()
  ctx.arc(glowX, moonY, radius, 0, Math.PI * 2)
  ctx.clip()
  ctx.globalAlpha = 0.65
  ctx.fillStyle = moon
  ctx.fillRect(glowX - radius, moonY - radius, radius * 2, radius * 2)
  for (let band = 0; band < 8; band++) {
    ctx.fillStyle = '#452451'
    ctx.fillRect(glowX - radius, moonY - 10 + band * 10, radius * 2, 1 + band * 0.68)
  }
  ctx.restore()

  for (let layer = 0; layer < 3; layer++) skyline(ctx, width, scroll, layer)

  for (let index = 0; index < 13; index++) {
    const x = (((noise(index + 100) * width - scroll * 0.23 - time * (7 + index % 4)) % width) + width) % width
    const y = 242 + noise(index + 70) * 111 + Math.sin(time + index) * 3
    ctx.fillStyle = index % 2 ? '#65f8ff7d' : '#ff8cce99'
    ctx.fillRect(x, y, index % 3 === 0 ? 3 : 2, 1.5)
  }
}

function rooftop(ctx: Context, width: number, scroll: number, groundAt: (x: number) => number, light: string) {
  const samples = Math.ceil(width / 14)
  const surface = Array.from({ length: samples + 1 }, (_, index) => {
    const x = index * width / samples
    return [x, groundAt(x)] as const
  })

  function trace(offset: number) {
    ctx.moveTo(0, surface[0]![1] + offset)
    for (const [x, y] of surface) ctx.lineTo(x, y + offset)
  }

  const gradient = ctx.createLinearGradient(0, 292, 0, WORLD_HEIGHT)
  gradient.addColorStop(0, '#37244e')
  gradient.addColorStop(1, '#100d1c')
  ctx.beginPath()
  trace(0)
  ctx.lineTo(width, WORLD_HEIGHT)
  ctx.lineTo(0, WORLD_HEIGHT)
  ctx.closePath()
  ctx.fillStyle = gradient
  ctx.fill()

  ctx.save()
  ctx.clip()
  for (const offset of [9, 24, 44, 69, 98]) {
    ctx.beginPath()
    trace(offset)
    ctx.strokeStyle = '#47305d'
    ctx.lineWidth = 1
    ctx.stroke()
  }
  for (let x = -(scroll % 95); x < width + 50; x += 95) {
    const y = groundAt(x)
    line(ctx, x, y, x - 48, WORLD_HEIGHT, '#3b2554')
    line(ctx, x, y + 27, x + 22, groundAt(x + 22) + 27, '#875ea1', 1.4)
  }
  ctx.restore()

  ctx.save()
  ctx.beginPath()
  trace(0)
  ctx.strokeStyle = light
  ctx.shadowColor = light
  ctx.shadowBlur = 9
  ctx.lineWidth = 1.8
  ctx.stroke()
  ctx.restore()
}

function robot(ctx: Context, x: number, bottom: number, scale: number, stride: number, sliding: boolean, airborne: boolean) {
  ctx.save()
  ctx.translate(x, bottom)
  ctx.scale(scale, scale)
  if (sliding) {
    ctx.translate(-4, 0)
    ctx.rotate(0.95)
  }

  const swing = Math.sin(stride)
  const lift = airborne ? 8 : 0
  for (const sign of [-1, 1]) {
    const distance = (airborne ? sign * 0.62 : swing * sign) * 12
    const toe = Math.min(0, -lift - Math.max(0, swing * sign) * 7)
    line(ctx, -3, -19, -4 + distance * 0.7, -10 + toe * 0.5, sign < 0 ? '#463779' : '#a88ad9', 6)
    line(ctx, -4 + distance * 0.7, -10 + toe * 0.5, distance, -3 + toe, '#7662ac', 6)
    panel(ctx, distance - 4, -5 + toe, 14, 5, 2, sign < 0 ? '#7666c2' : '#b4a6fc')
    line(ctx, distance - 1, -0.7 + toe, distance + 8, -0.7 + toe, '#78faff', 1.3)
  }

  const shell = ctx.createLinearGradient(-14, -55, 15, -15)
  shell.addColorStop(0, '#e2d7ff')
  shell.addColorStop(0.49, '#a896fc')
  shell.addColorStop(1, '#6452b4')
  panel(ctx, -12, -35, 22, 18, 6, shell, '#d7c2ff')
  polygon(ctx, [[-10, -25], [5, -25], [2, -19], [-6, -19]], '#51418a')
  line(ctx, -5, -25, 2, -25, '#6ae7f8', 1.6)
  line(ctx, -10, -32, -14 + swing * 5, -23, '#c3b2ff', 5)
  panel(ctx, -15 + swing * 5, -25, 6, 5, 2, '#7eeaf7')

  ctx.shadowBlur = 11
  ctx.shadowColor = '#a382f6'
  panel(ctx, -16, -55, 34, 25, 8, shell, '#e2d6ff')
  ctx.shadowBlur = 0
  panel(ctx, -9, -51, 28, 17, 6, '#141730', '#6be7f1')
  panel(ctx, -3, -47, 4, 8, 2, '#7efbff')
  panel(ctx, 8, -47, 4, 8, 2, '#7efbff')
  panel(ctx, -18, -49, 7, 13, 3, '#624da3', '#bda3f7')
  line(ctx, -11, -55, -15, -61, '#caafff', 1.4)
  panel(ctx, -17, -64, 4, 4, 2, '#ff85cf')
  ctx.restore()
}

function companion(ctx: Context, x: number, y: number, scale: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  ctx.shadowColor = '#ff82dd'
  ctx.shadowBlur = 13
  panel(ctx, -15, -9, 30, 18, 7, '#9d4aaf', '#ffb0e9')
  ctx.shadowBlur = 0
  panel(ctx, -10, -5, 20, 10, 5, '#281637')
  panel(ctx, -5, -3, 3, 6, 2, '#f8b7ff')
  panel(ctx, 3, -3, 3, 6, 2, '#f8b7ff')
  line(ctx, -9, 11, 9, 11, '#fa75d5', 1.5)
  line(ctx, -6, 15, 6, 15, '#e767c270', 1.1)
  ctx.restore()
}

function mountedRunner(ctx: Context, x: number, bottom: number, scale: number, ride: RideId, stride: number, sliding: boolean, airborne: boolean, angle: number, shield: boolean) {
  if (drawRideArt(ctx, ride, x, bottom, scale, sliding, angle)) return
  if (ride !== 'skateboard' && ride !== 'bike') {
    robot(ctx, x, bottom, scale, stride, sliding, airborne)
    return
  }

  ctx.save()
  ctx.translate(x, bottom)
  ctx.scale(scale, scale)
  ctx.rotate(angle)
  if (ride === 'skateboard') {
    robot(ctx, 0, -7, 0.9, 0.37, sliding, airborne)
    panel(ctx, -22, -9, 44, 4, 2, '#a9fdff', '#4ed0df')
    for (const wheel of [-14, 13]) panel(ctx, wheel - 3, -6, 6, 6, 3, '#c88afe', '#f2b8ff')
  } else {
    if (shield) {
      ctx.beginPath()
      ctx.ellipse(1, sliding ? -19 : -28, 33, sliding ? 19 : 33, 0, 0, Math.PI * 2)
      ctx.strokeStyle = '#ffd48394'
      ctx.lineWidth = 1.4
      ctx.stroke()
    }
    robot(ctx, -2, -12, sliding ? 0.6 : 0.75, 0.5, sliding, airborne)
    polygon(ctx, [[-27, -8], [-16, -16], [15, -17], [28, -11], [22, -5], [-18, -5]], '#663ca3')
    panel(ctx, -18, -9, 41, 4, 2, '#f4b2ff')
    panel(ctx, 20, -13, 7, 3, 1, '#fff0c9')
    line(ctx, -20, -2, 16, -2, '#67e8f9', 1.5)
  }
  ctx.restore()
}

export function renderRidePreview(ctx: Context, ride: RideId) {
  const { width, height } = ctx.canvas
  const x = width / 2
  const bottom = height - 22
  ctx.clearRect(0, 0, width, height)
  ctx.beginPath()
  ctx.ellipse(x, bottom + 3, 55, 5, 0, 0, Math.PI * 2)
  ctx.fillStyle = '#0e081b95'
  ctx.fill()
  mountedRunner(ctx, x, bottom, 1.5, ride, 0, false, false, 0, ride === 'bike')
}

function hazard(ctx: Context, obstacle: Obstacle) {
  const { x, y, width, height, type } = obstacle
  ctx.save()
  ctx.shadowBlur = 9
  ctx.shadowColor = '#ff61a8'
  if (type === 'drone') {
    panel(ctx, x, y + 3, width, height - 8, 6, '#581d4e', '#ff83be')
    panel(ctx, x + 7, y + 7, width - 14, 11, 4, '#211327')
    line(ctx, x + 18, y + 12, x + 35, y + 12, '#ff7ab2', 2)
    line(ctx, x + 9, y + height, x + width - 9, y + height, '#ff76b1', 1.5)
  } else if (type === 'barrier') {
    panel(ctx, x, y, width, height, 4, '#461d43', '#ff73a9')
    ctx.shadowBlur = 0
    panel(ctx, x + 5, y + 6, width - 10, height - 12, 2, '#26152f', '#783665')
    for (let index = 0; index < 3; index++) line(ctx, x + 9, y + 19 + index * 7, x + width - 9, y + 10 + index * 7, '#f076a8', 2.2)
  } else {
    const bottom = y + height
    for (let index = 0; index < 4; index++) {
      const left = x + index * 16
      polygon(ctx, [[left, bottom], [left + 8, y], [left + 16, bottom]], '#be4d87')
      line(ctx, left + 1, bottom - 1, left + 8, y + 2, '#ff8dc3', 1.25)
    }
  }
  ctx.restore()
}

export function render(ctx: Context, world: World, time: number, home: boolean) {
  const { width, scenery, runner, section } = world
  const scroll = home ? time * 6 : scenery
  backdrop(ctx, width, scroll, time, section.sky)
  rooftop(ctx, width, scroll, home ? () => GROUND : (x) => world.groundAt(x), section.light)

  if (home) {
    const compact = width < 660
    const x = width * (compact ? 0.8 : 0.77)
    const scale = compact ? 0.99 : Math.min(2.85, width / 415)
    ctx.fillStyle = '#08061075'
    ctx.beginPath()
    ctx.ellipse(x, GROUND + 5, 19 * scale, 3 * scale, 0, 0, Math.PI * 2)
    ctx.fill()
    mountedRunner(ctx, x, GROUND, scale, world.ride, Math.sin(time * 2.2) * 0.18, false, false, 0, world.shield)
    const companionX = compact && width - x < 74 ? x - 48 : x + scale * 29
    companion(ctx, companionX, GROUND - scale * 43 + Math.sin(time * 2.6) * 4, scale * 0.68)
    return
  }

  if (world.toolStatus === 'active') {
    if (world.tool === 'magnet') {
      ctx.save()
      ctx.beginPath()
      ctx.arc(runner.x, runner.bottom - (runner.sliding ? 12 : 24), MAGNET_RADIUS, 0, Math.PI * 2)
      ctx.fillStyle = '#58f4dc10'
      ctx.strokeStyle = '#77faf16b'
      ctx.setLineDash([5, 9])
      ctx.lineWidth = 1.4
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    } else {
      ctx.fillStyle = '#9577ec1e'
      ctx.fillRect(0, 0, width, WORLD_HEIGHT)
    }
  }

  for (const obstacle of world.obstacles) hazard(ctx, obstacle)
  for (const { x, y } of world.gems) {
    const pulse = Math.sin(time * 6 + x * 0.03) * 2
    ctx.save()
    ctx.shadowBlur = 13
    ctx.shadowColor = '#65faff'
    polygon(ctx, [[x, y - 9], [x + 7 + pulse, y], [x, y + 9], [x - 7 - pulse, y]], '#75edff')
    polygon(ctx, [[x, y - 6], [x + 4, y], [x, y + 6], [x - 4, y]], '#dcfcff')
    ctx.restore()
  }
  const angle = world.grounded ? Math.atan2(world.groundAt(runner.x + 12) - world.groundAt(runner.x - 12), 24) : 0
  mountedRunner(ctx, runner.x, runner.bottom, 1, world.ride, world.elapsed * (12 + world.speed * 0.016), runner.sliding, !world.grounded, angle, world.shield)

  for (const { x, y, age, color } of world.bursts) {
    ctx.globalAlpha = Math.max(0, 1 - age / 0.4)
    ctx.fillStyle = color
    for (let index = 0; index < 7; index++) {
      const angle = index * 2.4
      ctx.fillRect(x + Math.cos(angle) * age * 95, y + Math.sin(angle) * age * 75, 2.5, 2.5)
    }
    ctx.globalAlpha = 1
  }
}
