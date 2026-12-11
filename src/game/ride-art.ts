import type { RideId } from './rides'

type SpriteFrame = readonly [x: number, y: number, width: number, height: number]

const frames: Partial<Record<RideId, SpriteFrame>> = {
  driftCoupe: [58, 123, 474, 215],
  rallyBuggy: [590, 30, 439, 318],
  streetBoard: [102, 382, 355, 297],
  longboard: [559, 382, 466, 299],
  cafeRacer: [49, 707, 461, 345],
  dirtBike: [570, 696, 468, 359],
  bmx: [73, 1072, 400, 368],
  roadBike: [586, 1072, 426, 367],
}

let spriteAtlas: HTMLImageElement | undefined
let atlasLoading: Promise<void> | undefined

export function loadRideArt(ride: RideId) {
  if (!frames[ride]) return
  if (!atlasLoading) {
    const image = new Image()
    image.src = new URL('./ride-sprites.png', import.meta.url).href
    atlasLoading = image.decode().then(() => { spriteAtlas = image }, () => {})
  }
  return atlasLoading
}

export function drawRideArt(ctx: CanvasRenderingContext2D, ride: RideId, x: number, bottom: number, scale: number, sliding: boolean, angle: number) {
  const frame = frames[ride]
  if (!spriteAtlas || !frame) return false

  const [sourceX, sourceY, sourceWidth, sourceHeight] = frame
  const width = Math.min(82, 54 * sourceWidth / sourceHeight) * scale
  const standingHeight = width * sourceHeight / sourceWidth
  const height = sliding ? Math.min(standingHeight, 27 * scale) : standingHeight

  ctx.save()
  ctx.translate(x, bottom)
  ctx.rotate(angle)
  ctx.drawImage(spriteAtlas, sourceX, sourceY, sourceWidth, sourceHeight, -width / 2, -height, width, height)
  ctx.restore()
  return true
}
