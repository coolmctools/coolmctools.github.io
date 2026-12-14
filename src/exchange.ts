import { type FileMap, valid, bytes, saveAs, base, json } from './pack'
import { load } from './art'

export function textureId(model: any, key: string) {
  for (let n = 0; n < 24 && key?.startsWith('#'); n++) {
    const ref = model.textures?.[key.slice(1)]
    key = typeof ref === 'string' ? ref : ref?.sprite
  }
  if (!key || key.startsWith('#')) return ''
  return key.includes(':') ? key : 'minecraft:' + key
}
export function texturePath(id: string) {
  const [ns, link] = id.split(':')
  return 'assets/' + ns + '/textures/' + link + '.png'
}
export function sendModel(model: any, path: string, images: Record<string, string>) {
  const textures: Record<string, string> = {}
  for (const k of Object.keys(model.textures || {})) {
    const id = textureId(model, '#' + k)
    if (images[id]) textures[id] = images[id]
  }
  saveAs(
    bytes({ text: JSON.stringify({ coolmctools: 1, path, model, textures }) }),
    base(path).replace(/\.json$/, '.cmtmodel'),
  )
}

const safePart = (s: string) => s.toLowerCase().replace(/[^a-z0-9_./-]/g, '_')
function fromProject(project: any, ns: string) {
  const textures: Record<string, string> = {},
    refs: Record<string, string> = {}
  const width = Number(project.resolution?.width) || 16,
    height = Number(project.resolution?.height) || 16
  const groups = Array.isArray(project.groups) ? project.groups : []
  if (groups.some((g: any) => g.rotation?.some(Number)) || project.animations?.length)
    throw Error('Animated or rotated groups need conversion to Java block format in Blockbench first.')
  for (const [i, t] of (project.textures || []).entries()) {
    const id =
      safePart(t.namespace || ns) +
      ':' +
      safePart(t.folder || 'block') +
      '/' +
      safePart((t.name || 'texture_' + i).replace(/\.png$/i, ''))
    refs[i] = id
    if (t.source?.startsWith('data:image/png;base64,')) {
      if (textures[id] && textures[id] !== t.source)
        throw Error('Give each texture a unique filename in Blockbench.')
      textures[id] = t.source
    }
  }
  const elements = project.elements
    .filter((e: any) => e.export !== false)
    .map((e: any) => {
      if (e.type && e.type !== 'cube')
        throw Error(
          'This project contains non-cube elements. Convert it to Java block format in Blockbench.',
        )
      const faces: Record<string, any> = {}
      for (const [dir, f] of Object.entries(e.faces || {}) as [string, any][]) {
        if (f.texture === null) continue
        const i =
          typeof f.texture === 'string'
            ? project.textures.findIndex((t: any) => t.uuid === f.texture)
            : f.texture
        const face: any = { texture: '#' + (i >= 0 ? i : 'missing') }
        if (f.uv) face.uv = f.uv.map((n: number, j: number) => (16 * n) / (j % 2 ? height : width))
        if (f.rotation) face.rotation = f.rotation
        if (f.tint >= 0) face.tintindex = f.tint
        if (f.cullface) face.cullface = f.cullface
        faces[dir] = face
      }
      const out: any = {
        name: e.name,
        from: e.from.map((v: number) => v - (e.inflate || 0)),
        to: e.to.map((v: number) => v + (e.inflate || 0)),
        faces,
      }
      if (e.shade === false) out.shade = false
      if (e.origin || e.rotation) {
        const [x, y, z] = e.rotation || [0, 0, 0]
        const axis = x ? 'x' : z ? 'z' : 'y'
        out.rotation = {
          origin: e.origin || [8, 8, 8],
          ...([x, y, z].filter(Boolean).length > 1 ? { x, y, z } : { axis, angle: x || y || z || 0 }),
          rescale: !!e.rescale,
        }
      }
      return out
    })
  return { coolmctools: 1, model: { elements, textures: refs }, textures, path: '' }
}
export async function unpackModel(input: File, ns: string) {
  const data = JSON.parse(await input.text())
  const bundle = /\.bbmodel$/i.test(input.name) ? fromProject(data, ns) : data
  const { model, textures, path } = bundle
  if (bundle.coolmctools !== 1 || !model || (!model.parent && !Array.isArray(model.elements)))
    throw Error('Invalid CoolMCTools model.')
  const added: FileMap = {}
  for (const [id, url] of Object.entries(textures || {})) {
    const key = texturePath(id)
    if (
      !/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(id) ||
      !valid(key) ||
      typeof url !== 'string' ||
      !url.startsWith('data:image/png;base64,iVBORw0KGgo')
    )
      throw Error('Invalid embedded PNG or resource ID.')
    const img = await load(url)
    if (img.width * img.height > 16777216) throw Error('Texture exceeds 16 megapixels.')
    added[key] = { url }
  }
  const target =
    typeof path === 'string' &&
    valid(path) &&
    /^assets\/[a-z0-9_.-]+\/models\/[a-z0-9_./-]+\.json$/.test(path)
      ? path
      : ''
  return { added, target, asset: { text: json(model) } }
}
