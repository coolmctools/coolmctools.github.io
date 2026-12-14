import type { Pack } from './pack'
import { load, canvas } from './art'

export type State = { packs: Pack[]; id: string }

// Browser PNG encoders vary. Compare RGBA pixels, layer content and project
// settings while ignoring navigation state, which changes just by opening tabs.
async function pixels(url: string) {
  const image = await load(url)
  if (image.width > 32 || image.height > 32) throw new Error('Not an original image')
  const ctx = canvas(image.width, image.height).getContext('2d')!
  ctx.drawImage(image, 0, 0)
  return [image.width, image.height, ...ctx.getImageData(0, 0, image.width, image.height).data]
}
async function fingerprint(pack: Pack) {
  const { id, active, tabs, files, ...settings } = pack
  const content = await Promise.all(
    Object.entries(files).map(async ([path, file]) => {
      if (!file.url) return [path, file]
      const layers = await Promise.all(
        (file.layers || []).map(async (l) => ({ ...l, url: await pixels(l.url) })),
      )
      return [path, { ...file, url: await pixels(file.url), layers }]
    }),
  )
  const bytes = new TextEncoder().encode(JSON.stringify([settings, content]))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((n) => n.toString(16).padStart(2, '0')).join('')
}

const original = new Set([
  '4309d5587961855b693807df80dbfcb4ba39ce7d4dd530c1e0de779cc1a646f9',
  'bc765e56e1a9ea340b30fd9e97159f267a528ecd5e3775b517152393ed54d8a3',
])
export async function migrate(previous: State): Promise<State> {
  const packs: Pack[] = []
  for (const pack of previous.packs) {
    if (!pack.extra && ['Verdant', 'First Steps'].includes(pack.name)) {
      try {
        if (original.has(await fingerprint(pack))) continue
      } catch {
        /* Preserve any unrecognized content. */
      }
    }
    packs.push(pack)
  }
  return { packs, id: packs.find((pack) => pack.id === previous.id)?.id || packs[0]?.id || '' }
}
