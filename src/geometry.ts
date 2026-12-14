import { Euler, Quaternion, Vector3, MathUtils, Mesh } from 'three'
export const axes = ['x', 'y', 'z'] as const
export type Axis = (typeof axes)[number]
export type Mode = 'Move' | 'Resize' | 'Rotate' | 'Pivot' | 'Snap'
export const sides = ['east', 'west', 'up', 'down', 'south', 'north']
export const round = (n: number) => Math.round(n * 10000) / 10000
export const vector = (values: number[]) => new Vector3().fromArray(values)
export const center = (e: any) => vector(e.from).lerp(vector(e.to), 0.5)
export const pivot = (e: any) => (e.rotation ? vector(e.rotation.origin || [8, 8, 8]) : center(e))
export const extent = (e: any) => vector(e.to).sub(vector(e.from))
export function angles(e: any) {
  const r = e.rotation
  return axes.map((axis) => Number(r?.axis ? (r.axis === axis ? r.angle : 0) : r?.[axis]) || 0)
}
export function rotation(e: any) {
  const [x, y, z] = angles(e).map(MathUtils.degToRad)
  return new Quaternion().setFromEuler(new Euler(x, y, z, 'ZYX'))
}
function correction(e: any) {
  const v = new Vector3(1, 1, 1)
  if (e.rotation?.rescale) {
    const a = angles(e)
    for (let i = 0; i < 3; i++) {
      // Rescale relative to the nearest axis, so a quarter turn keeps the cube's size.
      const residual = a[i] - 90 * Math.round(a[i] / 90)
      const c = 1 / Math.cos(MathUtils.degToRad(residual))
      for (let j = 0; j < 3; j++) if (i !== j) v.setComponent(j, v.getComponent(j) * c)
    }
  }
  return v
}
export function world(e: any, v: Vector3) {
  const origin = pivot(e)
  return v.clone().sub(origin).multiply(correction(e)).applyQuaternion(rotation(e)).add(origin)
}
export function pose(mesh: Mesh, e: any) {
  mesh.position.copy(world(e, center(e)))
  mesh.quaternion.copy(rotation(e))
  mesh.scale.copy(extent(e).max(new Vector3(0.001, 0.001, 0.001))).multiply(correction(e))
}
export function shift(e: any, delta: Vector3) {
  for (const key of ['from', 'to']) e[key] = vector(e[key]).add(delta).toArray().map(round)
  if (e.rotation) e.rotation.origin = pivot(e).add(delta).toArray().map(round)
}
export function setPivot(e: any, point: Vector3, keep = true) {
  const old = world(e, center(e))
  e.rotation = { ...(e.rotation || { axis: 'y', angle: 0 }), origin: point.toArray().map(round) }
  if (keep) {
    const delta = old
      .sub(world(e, center(e)))
      .applyQuaternion(rotation(e).invert())
      .divide(correction(e))
    for (const key of ['from', 'to']) e[key] = vector(e[key]).add(delta).toArray().map(round)
  }
}
export function resize(e: any, size: Vector3) {
  const pos = center(e)
  const half = size.multiplyScalar(0.5)
  e.from = pos.clone().sub(half).toArray().map(round)
  e.to = pos.add(half).toArray().map(round)
}
export function turn(e: any, axis: Axis, degrees: number, version: number) {
  const prior = angles(e)
  const a = version >= 75 ? prior : [0, 0, 0]
  let angle = version >= 75 ? degrees : MathUtils.clamp(degrees, -45, 45)
  if (version < 63) angle = Math.round(angle / 22.5) * 22.5
  a[axes.indexOf(axis)] = round(angle)
  const { x, y, z, axis: old, angle: oldAngle, ...rest } = e.rotation || {}
  const single = axes.find((_, i) => a[i]) || axis
  e.rotation = {
    ...rest,
    origin: pivot(e).toArray().map(round),
    ...(a.filter(Boolean).length > 1
      ? { x: a[0], y: a[1], z: a[2] }
      : { axis: single, angle: a[axes.indexOf(single)] }),
  }
}
export function defaultUV(e: any, side: string) {
  const [x, y, z] = e.from,
    [u, v, w] = e.to
  switch (side) {
    case 'up':
      return [x, z, u, w]
    case 'down':
      return [x, 16 - w, u, 16 - z]
    case 'east':
      return [16 - w, 16 - v, 16 - z, 16 - y]
    case 'west':
      return [z, 16 - v, w, 16 - y]
    case 'north':
      return [16 - u, 16 - v, 16 - x, 16 - y]
    default:
      return [x, 16 - v, u, 16 - y]
  }
}
export function flip(e: any, axis: Axis) {
  const n = axes.indexOf(axis)
  const faces = e.faces || {}
  const [a, b] = sides.slice(2 * n, 2 * n + 2)
  for (const [key, side] of Object.entries(faces) as [string, any][]) {
    const uv = side.uv || defaultUV(e, key)
    const vertical = n === 1 || (n === 2 && ['up', 'down'].includes(key))
    const k = Number(vertical !== !!((side.rotation || 0) % 180))
    ;[uv[k], uv[k + 2]] = [uv[k + 2], uv[k]]
    side.uv = uv
    if (side.cullface === a) side.cullface = b
    else if (side.cullface === b) side.cullface = a
  }
  ;[faces[a], faces[b]] = [faces[b], faces[a]]
}
