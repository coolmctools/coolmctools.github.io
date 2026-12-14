import type { Layer } from './pack'
export function canvas(w: number, h = w) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
export function load(url: string) {
  const i = new Image()
  i.src = url
  return i.decode().then(() => i)
}
export function combine(cs: HTMLCanvasElement[], layers: Layer[]) {
  const c = canvas(cs[0].width, cs[0].height)
  cs.forEach((a, i) => {
    if (!layers[i].hidden) c.getContext('2d')!.drawImage(a, 0, 0)
  })
  return c
}
export function cube(texture: string) {
  return {
    from: [0, 0, 0],
    to: [16, 16, 16],
    faces: Object.fromEntries(
      ['up', 'down', 'east', 'west', 'north', 'south'].map((d) => [d, { uv: [0, 0, 16, 16], texture }]),
    ),
  }
}
