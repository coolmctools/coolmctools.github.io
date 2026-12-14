import { useState } from 'react'
import { Download, Copy, ImagePlus, Package } from 'lucide-react'
import { Btn } from './ui'
import {
  type Pack,
  type Kind,
  catalog,
  json,
  metadata,
  saveAs,
  bytes,
  meta,
  format,
  check,
  dataPath,
  assetPath,
} from './pack'
export function Versions({
  kind,
  value,
  select,
}: {
  kind: Kind
  value: string
  select: (v: string) => void
}) {
  const list = catalog.filter((v) => kind === 'resource' || v[3])
  return (
    <select value={value} onChange={(e) => select(e.target.value)}>
      {[true, false].map((stable) => (
        <optgroup key={String(stable)} label={stable ? 'Releases' : 'Snapshots & previews'}>
          {list
            .filter((v) => v[5] === stable)
            .map((v) => (
              <option key={v[0]} value={v[0]}>
                {v[0]}
              </option>
            ))}
        </optgroup>
      ))}
    </select>
  )
}
function retarget(p: Pack, max: string) {
  const change = (path: string) => {
    if (p.kind === 'resource' && assetPath(max) !== assetPath(p.max))
      return path
        .replace(/^(assets\/[^/]+\/textures\/(?:block|item))s?\//, '$1' + assetPath(max) + '/')
        .replace(/^(assets\/[^/]+\/textures\/(?:block|item))s?$/, '$1' + assetPath(max))
    if (p.kind === 'data' && dataPath(max) !== dataPath(p.max))
      return path.replace(
        /^(data\/[^/]+\/(?:tags\/)?)(function|advancement|recipe|loot_table|predicate|item_modifier|structure|block|item|entity_type|fluid|game_event)s?(?=\/|$)/,
        '$1$2' + dataPath(max).slice(8),
      )
    return path
  }
  const files = Object.fromEntries(Object.entries(p.files).map(([path, a]) => [change(path), a]))
  if (Object.keys(files).length !== Object.keys(p.files).length) return { max }
  return { max, files, tabs: p.tabs.map(change), dirs: p.dirs.map(change) }
}
function Description({ description }: { description: unknown }): React.ReactNode {
  const colors = [
    '000000',
    '0000aa',
    '00aa00',
    '00aaaa',
    'aa0000',
    'aa00aa',
    'ffaa00',
    'aaaaaa',
    '555555',
    '5555ff',
    '55ff55',
    '55ffff',
    'ff5555',
    'ff55ff',
    'ffff55',
    'ffffff',
  ]
  const names =
    'black dark_blue dark_green dark_aqua dark_red dark_purple gold gray dark_gray blue green aqua red light_purple yellow white'.split(
      ' ',
    )
  if (Array.isArray(description))
    return description.map((v, i) => <Description key={i} description={v} />)
  if (description && typeof description === 'object') {
    const { text, translate, extra, color, bold, italic } = description as any
    return (
      <span
        style={{
          color: names.includes(color)
            ? '#' + colors[names.indexOf(color)]
            : typeof color === 'string'
              ? color
              : undefined,
          fontWeight: bold ? 'bold' : undefined,
          fontStyle: italic ? 'italic' : undefined,
        }}
      >
        {String(text ?? translate ?? '')}
        <Description description={extra} />
      </span>
    )
  }
  let style: React.CSSProperties = {}
  return String(description ?? '')
    .split(/(\u00a7[0-9a-fklmnor])/i)
    .map((part, i) => {
      if (i % 2 === 0)
        return (
          <span style={{ ...style }} key={i}>
            {part}
          </span>
        )
      const code = part[1].toLowerCase()
      if (code === 'r') style = {}
      else if (code === 'l') style.fontWeight = 'bold'
      else if (code === 'o') style.fontStyle = 'italic'
      else if (code === 'n') style.textDecoration = 'underline'
      else if (code === 'm') style.textDecoration = 'line-through'
      else if (code !== 'k') style = { color: '#' + colors[parseInt(code, 16)] }
      return null
    })
}
export function Settings({
  p,
  set,
  icon,
}: {
  p: Pack
  set: (s: Partial<Pack>) => void
  icon: () => void
}) {
  const [copied, copy] = useState(false)
  const text = json(metadata(p)),
    errors = check(p)
  return (
    <div className="settings">
      <h2>Pack settings</h2>
      <div className="settingsGrid">
        <section>
          <label>
            Pack name
            <input value={p.name} onChange={(e) => set({ name: e.target.value })} />
          </label>
          <label>
            Description
            <textarea
              rows={3}
              value={p.description}
              onChange={(e) => set({ description: e.target.value })}
            />
          </label>
          <div className="row">
            <Btn className="outline" onClick={icon}>
              <ImagePlus />
              Import pack icon
            </Btn>
            <small>Square PNG</small>
          </div>
          <hr />
          <h3>Java Edition compatibility</h3>
          <div className="switch row">
            <Btn className={!p.range ? 'active' : ''} onClick={() => set({ range: false })}>
              Automatic
            </Btn>
            <Btn
              className={p.range ? 'active' : ''}
              onClick={() => {
                if (!p.range) set({ range: true, min: p.max })
              }}
            >
              Version range
            </Btn>
          </div>
          {p.range && (
            <label>
              Minimum version
              <Versions kind={p.kind} value={p.min} select={(min) => set({ min })} />
            </label>
          )}
          <label>
            {p.range ? 'Maximum version' : 'Minecraft version'}
            <Versions kind={p.kind} value={p.max} select={(v) => set(retarget(p, v))} />
          </label>
          <p>
            Pack format {format(p.kind, p.max).join('.')} · Common folders follow the target version.
            Check filenames, commands and JSON against the game.
          </p>
          {p.range && (
            <p className="warning">
              A range declares compatibility. Test the files on each version. Versions before 1.20.2 can
              only read one pack format.
            </p>
          )}
          {errors.map((s) => (
            <p className="error" key={s}>
              {s}
            </p>
          ))}
        </section>
        <section>
          <h3>In-game preview</h3>
          <div className="preview">
            <div>
              {p.files['pack.png']?.url ? (
                <img src={p.files['pack.png'].url} />
              ) : (
                <span className="missingIcon" title="No pack icon">
                  <Package />
                </span>
              )}
              <div>
                <strong>{p.name}.zip</strong>
                <div>
                  <Description description={metadata(p).pack.description} />
                </div>
              </div>
            </div>
          </div>
          <div className="row">
            <h3>pack.mcmeta</h3>
            <span className="grow" />
            <Btn
              title="Copy metadata"
              onClick={async () => {
                await navigator.clipboard.writeText(text)
                copy(true)
                setTimeout(() => copy(false), 1400)
              }}
            >
              {copied ? 'Copied' : <Copy />}
            </Btn>
            <Btn
              title="Download pack.mcmeta"
              disabled={!!errors.length}
              onClick={() => saveAs(bytes({ text }), meta)}
            >
              <Download />
            </Btn>
          </div>
          <pre>{text}</pre>
        </section>
      </div>
    </div>
  )
}
