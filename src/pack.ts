import versions from './versions.json'
import { strToU8, strFromU8, zipSync, unzipSync } from 'fflate'
export type Kind = 'resource' | 'data'
export type Layer = { name: string; url: string; hidden?: boolean }
export type Asset = { text?: string; url?: string; layers?: Layer[]; binary?: Uint8Array }
export type FileMap = Record<string, Asset>
export type Pack = {
  id: string
  name: string
  kind: Kind
  description: string
  namespace: string
  min: string
  max: string
  range: boolean
  files: FileMap
  dirs: string[]
  active: string
  tabs: string[]
  extra?: any
}
export const catalog = versions as [string, number, number, number, number, boolean][]
export const latest = catalog.find((v) => v[5])![0]
export const credit = 'made with CoolMCTools (coolmctools.github.io)'
export const meta = 'pack.mcmeta'
export const base = (s: string) => s.split('/').pop()!
export const parent = (s: string) => s.slice(0, Math.max(0, s.lastIndexOf('/')))
export const json = (o: unknown) => JSON.stringify(o, null, 2)
export const dataPath = (v: string) => (format('data', v)[0] >= 45 ? 'function' : 'functions')
export const assetPath = (v: string) => (format('resource', v)[0] < 4 ? 's' : '')
export function format(k: Kind, id: string) {
  const v = catalog.find((v) => v[0] === id)!
  return k === 'data' ? [v[3], v[4]] : [v[1], v[2]]
}
export function metadata(p: Pack) {
  const hi = format(p.kind, p.max),
    lo = p.range ? format(p.kind, p.min) : hi,
    cut = p.kind === 'data' ? 82 : 65
  const { pack_format, supported_formats, min_format, max_format, description, ...other } =
    p.extra?.pack || {}
  const pack: any = {
    ...other,
    description:
      typeof description === 'object' && json(description) === p.description
        ? description
        : p.description,
  }
  if (lo[0] < cut) {
    pack.pack_format = lo[0]
    if (hi[0] >= cut || (hi[0] >= 18 && lo[0] !== hi[0])) pack.supported_formats = [lo[0], hi[0]]
  }
  if (hi[0] >= cut) {
    pack.min_format = lo
    pack.max_format = hi
  }
  return { ...p.extra, pack, credit }
}
export function blank(kind: Kind, name: string, namespace: string, max: string): Pack {
  const p: Pack = {
    id: crypto.randomUUID(),
    kind,
    name,
    namespace,
    max,
    min: max,
    range: false,
    description: '',
    files: {},
    dirs: [],
    active: meta,
    tabs: [meta],
  }
  if (kind === 'data') p.dirs = ['data/' + namespace + '/' + dataPath(max)]
  else
    p.dirs = ['textures/block' + assetPath(max), 'textures/item' + assetPath(max), 'models'].map(
      (d) => 'assets/' + namespace + '/' + d,
    )
  return p
}
export function valid(path: string) {
  return (
    path.length < 500 &&
    path
      .split('/')
      .every(
        (part) =>
          !!part &&
          part !== '.' &&
          part !== '..' &&
          !Object.hasOwn(Object.prototype, part) &&
          !/[\\:\0-\x1f]/.test(part),
      )
  )
}
export function check(p: Pack) {
  const errors: string[] = []
  if (!p.name.trim()) errors.push('Enter a pack name.')
  const lo = format(p.kind, p.min),
    hi = format(p.kind, p.max)
  if (
    p.range &&
    (lo[0] > hi[0] ||
      (lo[0] === hi[0] &&
        (lo[1] > hi[1] ||
          (lo[1] === hi[1] &&
            catalog.findIndex((v) => v[0] === p.min) < catalog.findIndex((v) => v[0] === p.max)))))
  )
    errors.push('Minimum version must come before maximum.')
  for (const [file, a] of Object.entries(p.files))
    if (a.text !== undefined && /\.(json|mcmeta)$/.test(file)) {
      try {
        JSON.parse(a.text)
      } catch {
        errors.push('Invalid JSON in ' + file)
      }
    }
  return errors
}
export function bytes(a: Asset) {
  if (a.url) return Uint8Array.from(atob(a.url.split(',')[1]), (c) => c.charCodeAt(0))
  return a.binary || strToU8(a.text || '')
}
export function archive(p: Pack) {
  const files: Record<string, Uint8Array> = { [meta]: strToU8(json(metadata(p))) }
  for (const [path, a] of Object.entries(p.files)) {
    if (!valid(path) || path === meta) throw Error('Invalid path ' + path)
    files[path] = bytes(a)
  }
  // An empty data/ directory distinguishes a blank datapack from a resource pack
  // when the two editions of a pack format share the same number.
  if (p.kind === 'data' && !Object.keys(files).some((path) => path.startsWith('data/')))
    files['data/'] = new Uint8Array()
  return zipSync(files, { level: 5 })
}
export function saveAs(data: Uint8Array, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([new Uint8Array(data)]))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
export function pngURL(data: Uint8Array) {
  let s = ''
  for (let i = 0; i < data.length; i += 8192) s += String.fromCharCode(...data.subarray(i, i + 8192))
  return 'data:image/png;base64,' + btoa(s)
}
export async function readZip(file: File) {
  let total = 0,
    count = 0
  const dirs = new Set<string>()
  const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (e) => {
      if ((total += e.originalSize) > 96 * 1024 * 1024 || ++count > 12000)
        throw Error('Pack exceeds 96 MB or 12,000 files.')
      if (e.name.endsWith('/')) dirs.add(e.name)
      return !e.name.endsWith('/') && valid(e.name) && !e.name.startsWith('__MACOSX/')
    },
  })
  const paths = Object.keys(entries)
  const root = paths.sort((a, b) => a.length - b.length).find((path) => base(path) === meta)
  if (!root) throw Error('Missing pack.mcmeta in ZIP.')
  const extra = JSON.parse(strFromU8(entries[root])),
    m = extra.pack,
    prefix = root.slice(0, -meta.length)
  const kind =
    dirs.has(prefix + 'data/') || paths.some((path) => path.startsWith(prefix + 'data/'))
      ? 'data'
      : 'resource'
  const match = (value: any) => {
    const [major, minor] = Array.isArray(value) ? value : [value, 0]
    const same = catalog.filter((v) => major > 0 && major === v[kind === 'data' ? 3 : 1])
    const exact = same.filter((v) => minor === v[kind === 'data' ? 4 : 2])
    const found = exact.length ? exact : same
    return (found.find((v) => v[5]) || found[0])?.[0]
  }
  const low = match(
    m.min_format ?? m.supported_formats?.min_inclusive ?? m.supported_formats?.[0] ?? m.pack_format,
  )
  const high = match(
    m.max_format ?? m.supported_formats?.max_inclusive ?? m.supported_formats?.[1] ?? m.pack_format,
  )
  if (!low || !high) throw Error('Unrecognized pack format. Check pack.mcmeta.')
  const files: FileMap = {}
  for (const path of paths) {
    if (!path.startsWith(prefix) || path === root) continue
    const key = path.slice(prefix.length),
      buf = entries[path]
    if (!valid(key)) continue
    files[key] = /\.png$/i.test(key)
      ? { url: pngURL(buf) }
      : /\.(json|mcmeta|mcfunction|lang|txt|fsh|vsh|glsl|properties|csv)$/i.test(key)
        ? { text: strFromU8(buf) }
        : { binary: buf }
  }
  const namespace =
    Object.keys(files)
      .find((s) => s.startsWith(kind === 'data' ? 'data/' : 'assets/'))
      ?.split('/')[1] || 'minecraft'
  const p = blank(kind, file.name.replace(/\.zip$/i, ''), namespace, high)
  return {
    ...p,
    files,
    dirs: [],
    extra,
    min: low,
    range: low !== high,
    description: typeof m.description === 'string' ? m.description : json(m.description || ''),
    active: meta,
    tabs: [meta],
  }
}
