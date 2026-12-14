import { canvas, load } from './art'
import type { Asset } from './pack'

// x, y, width and height in a standard 64 by 32 texture.
export const regions = {
  Outside: [1, 1, 10, 16],
  Inside: [12, 1, 10, 16],
  Left: [0, 1, 1, 16],
  Right: [11, 1, 1, 16],
  Top: [1, 0, 10, 1],
  Bottom: [11, 0, 10, 1],
  'Full texture': [0, 0, 64, 32],
} as const
export type Face = keyof typeof regions
export const faces = Object.keys(regions) as Face[]
export const sides = faces.filter((face) => face !== 'Full texture')
export function rect(face: Face, scale: number) {
  const [x, y, w, h] = regions[face]
  return [x * scale, y * scale, w * scale, h * scale] as const
}
export type Cape = { name: string; scale: number; file: Asset }
export function blank(name: string, scale: number): Cape {
  return { name, scale, file: { url: canvas(64 * scale, 32 * scale).toDataURL() } }
}

// Mirror the lining and carry the outermost pixels around the seams on the current layer.
export function wrap(layer: HTMLCanvasElement) {
  const s = layer.width / 64
  const image = canvas(10 * s, 16 * s)
  image.getContext('2d')!.drawImage(layer, -s, -s)
  const ctx = layer.getContext('2d')!
  ctx.save()
  ctx.imageSmoothingEnabled = false
  for (const side of sides) if (side !== 'Outside') ctx.clearRect(...rect(side, s))
  ctx.drawImage(image, 0, 0, 1, image.height, ...rect('Left', s))
  ctx.drawImage(image, image.width - 1, 0, 1, image.height, ...rect('Right', s))
  ctx.drawImage(image, 0, 0, image.width, 1, ...rect('Top', s))
  ctx.drawImage(image, 0, image.height - 1, image.width, 1, ...rect('Bottom', s))
  ctx.translate(22 * s, s)
  ctx.scale(-1, 1)
  ctx.drawImage(image, 0, 0)
  ctx.restore()
}

export async function importCape(file: File): Promise<Cape> {
  if (file.size > 16 * 1024 * 1024) throw Error('Choose a PNG under 16 MB.')
  const signature = new Uint8Array(await file.slice(0, 8).arrayBuffer())
  if (signature.join() !== '137,80,78,71,13,10,26,10') throw Error('Choose a PNG image.')
  const url = URL.createObjectURL(file)
  try {
    const img = await load(url)
    const format = [
      [64, 32],
      [22, 17],
      [10, 16],
    ].find(([w, h]) => img.width % w === 0 && img.width / w === img.height / h)
    if (!format || !img.width)
      throw Error(
        'Use a 64 × 32 texture, 22 × 17 layout or 10 × 16 outside image, or an integer multiple.',
      )
    const s = img.width / format[0]
    if (s > 16) throw Error('Maximum texture size is 1024 × 512.')
    const c = canvas(64 * s, 32 * s)
    const offset = format[0] === 10 ? s : 0
    c.getContext('2d')!.drawImage(img, offset, offset)
    if (offset) wrap(c)
    return { name: file.name.replace(/\.png$/i, '') || 'Cape', scale: s, file: { url: c.toDataURL() } }
  } finally {
    URL.revokeObjectURL(url)
  }
}
