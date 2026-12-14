import { lazy, Suspense, useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { get, set } from 'idb-keyval'
import {
  Upload,
  Download,
  CloudCheck,
  CloudOff,
  Box,
  ChevronDown,
  FolderOpen,
  Plus,
  X,
  FileCode2,
  Settings2,
  Trash2,
  Pencil,
  Keyboard,
  PanelLeft,
  FilePlus,
  Check,
  Braces,
  FolderPlus,
  Plug,
} from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/jetbrains-mono/index.css'
import './style.css'
import './typography'
import logo from '../e.png'
import {
  type Pack,
  type Kind,
  type Asset,
  archive,
  bytes,
  saveAs,
  meta,
  json,
  check,
  base,
  parent,
  assetPath,
  dataPath,
  valid,
  readZip,
  format,
} from './pack'
import { canvas, load } from './art'
import { Btn, Modal, isInput } from './ui'
import Pixel from './Pixel'
import { unpackModel } from './exchange'
import { Settings } from './Settings'
import { Tree, FileIcon } from './Tree'
import { Start, NewPack, kindName } from './NewPack'
import { migrate, type State } from './session'
const Model = lazy(() => import('./Model')),
  Code = lazy(() => import('./Code'))
const dbKey = 'coolmctools-v1'
function App({ initial }: { initial: State }) {
  const [state, write] = useState(initial),
    [status, saved] = useState('Saving…')
  useEffect(() => {
    if (state === initial && !state.packs.length) return
    let current = true
    saved('Saving…')
    set(dbKey, state).then(
      () => {
        if (current) saved('Saved locally')
      },
      () => {
        if (current) saved('Save failed')
      },
    )
    return () => {
      current = false
    }
  }, [state, initial])
  if (!state.packs.length) return <Start open={(pack) => write({ packs: [pack], id: pack.id })} />
  return <Editor state={state} write={write} status={status} />
}
function Editor({
  state,
  write,
  status,
}: {
  state: State
  write: React.Dispatch<React.SetStateAction<State>>
  status: string
}) {
  const { packs, id } = state,
    p = packs.find((a) => a.id === id)!,
    path = p.active,
    file = p.files[path],
    resource = p.kind === 'resource'
  const [dialog, show] = useState(''),
    [target, aim] = useState(''),
    [error, warn] = useState(''),
    [pending, queue] = useState<Asset | null>(null)
  const [textures, attach] = useState<Pack['files']>({})
  const [overwrite, allowReplace] = useState(false)
  const [sidebar, toggle] = useState(false),
    [raw, source] = useState(false),
    [revision, bump] = useState(0)
  const [kind, choose] = useState<Kind>('resource')
  const [type, select] = useState('Texture'),
    [location, locate] = useState('')
  const [busy, working] = useState(false)
  const tab = useRef<HTMLDivElement>(null)
  const root = resource ? 'assets/' + p.namespace : 'data/' + p.namespace
  const errors = dialog === 'Export pack' ? check(p) : []
  function patch(s: Partial<Pack>) {
    write((old) => ({
      ...old,
      packs: old.packs.map((pack) => (pack.id === id ? { ...pack, ...s } : pack)),
    }))
  }
  function update(a: Asset) {
    write((old) => ({
      ...old,
      packs: old.packs.map((pack) =>
        pack.id === id ? { ...pack, files: { ...pack.files, [path]: a } } : pack,
      ),
    }))
  }
  function close() {
    show('')
    warn('')
    queue(null)
    attach({})
    allowReplace(false)
  }
  function switchTo(pack: Pack) {
    write((old) => ({ packs: [pack, ...old.packs.filter((a) => a.id !== pack.id)], id: pack.id }))
    close()
    source(false)
    toggle(false)
  }
  function opened(key: string) {
    return { active: key, tabs: p.tabs.includes(key) ? p.tabs : [...p.tabs, key] }
  }
  function open(key: string) {
    patch(opened(key))
    toggle(false)
    source(false)
    close()
  }
  function removeTab(key: string) {
    const tabs = p.tabs.filter((t) => t !== key)
    patch({ tabs: tabs.length ? tabs : [meta], active: key === path ? tabs.at(-1) || meta : path })
  }
  function dest(t: string, dir = '') {
    const f = dataPath(p.max)
    const map: Record<string, string> = {
      Texture: root + '/textures/block' + assetPath(p.max) + '/new_texture.png',
      Model: root + '/models/block/new_model.json',
      Function: root + '/' + f + '/new_function.mcfunction',
      Recipe: root + '/recipe' + f.slice(8) + '/new_recipe.json',
      Tag: root + '/tags/' + f + '/new_tag.json',
      Animation:
        (path.endsWith('.png')
          ? path
          : root + '/textures/block' + assetPath(p.max) + '/new_texture.png') + '.mcmeta',
      JSON: root + '/new_file.json',
      Text: root + '/new_file.txt',
      Folder: root + '/folder',
    }
    return dir ? dir + '/' + base(map[t]) : map[t]
  }
  function action(name: string, key = '') {
    warn('')
    show(name)
    aim(key)
    if (name === 'New pack') {
      choose(p.kind)
    }
    if (name === 'New file' || name === 'New folder') {
      const t = name === 'New folder' ? 'Folder' : resource ? 'Texture' : 'Function'
      select(t)
      locate(dest(t, key))
    }
    if (name === 'Rename or move') locate(key)
  }
  function put(key: string, a: Asset) {
    if (
      !valid(key) ||
      key === meta ||
      key.startsWith(meta + '/') ||
      p.dirs.includes(key) ||
      Object.keys(p.files).some((k) => k.startsWith(key + '/') || key.startsWith(k + '/'))
    )
      throw Error('Use a valid file path without folder conflicts.')
    const files = { ...p.files }
    for (const [name, asset] of Object.entries(textures)) {
      if (files[name]?.url === asset.url) continue
      if (!files[name] || overwrite) files[name] = asset
    }
    if (Object.keys(textures).length && !/^assets\/[a-z0-9_.-]+\/models\/[a-z0-9_./-]+\.json$/.test(key))
      throw Error('Use a Java JSON path inside models.')
    patch({ files: { ...files, [key]: a }, ...opened(key) })
    bump((v) => v + 1)
    toggle(false)
    source(false)
    close()
  }
  function create(form: FormData) {
    const key = location.trim()
    if (
      !valid(key) ||
      key === meta ||
      key.startsWith(meta + '/') ||
      p.files[key] ||
      p.dirs.includes(key) ||
      Object.keys(p.files).some((k) => key.startsWith(k + '/') || k.startsWith(key + '/'))
    )
      throw Error('This path already exists or is invalid.')
    if (dialog === 'Rename or move') {
      if (key.split('.').pop() !== target.split('.').pop())
        throw Error('Keep the original file extension.')
      const files = { ...p.files, [key]: p.files[target] }
      delete files[target]
      patch({
        files,
        tabs: p.tabs.map((k) => (k === target ? key : k)),
        active: path === target ? key : path,
      })
      close()
      return
    }
    if (!/^[a-z0-9_./-]+$/.test(key))
      throw Error('Use lowercase letters, numbers, dots, underscores and hyphens.')
    if (type === 'Folder') {
      patch({ dirs: [...p.dirs, key] })
      close()
      return
    }
    if (type === 'Texture') {
      if (!key.endsWith('.png')) throw Error('Textures need a .png extension.')
      put(key, { url: canvas(Number(size)).toDataURL() })
      return
    }
    const dataVersion = format('data', p.max)[0]
    const ingredient = String(form.get('ingredient') || '')
    const item = String(form.get('result') || '')
    const count = Number(form.get('count') || 1)
    const recipe = {
      type: 'minecraft:crafting_shapeless',
      ingredients: [dataVersion < 57 ? { item: ingredient } : ingredient],
      result: dataVersion >= 35 ? { id: item, count } : { item, count },
    }
    const templates: Record<string, string> = {
      Recipe: json(recipe),
      Animation: json({ animation: { frametime: 2 } }),
      Function: '',
      Tag: json({ values: [] }),
      Model: json({ textures: {}, elements: [] }),
      JSON: '{}',
      Text: '',
    }
    if (type !== 'Text' && !key.endsWith('.' + dest(type).split('.').at(-1)))
      throw Error('Use the extension for this template.')
    put(key, { text: templates[type] })
  }
  const textureDirs = [
    'block' + assetPath(p.max),
    'item' + assetPath(p.max),
    'entity',
    'gui',
    'environment',
    'particle',
  ].map((sub) => root + '/textures/' + sub)
  const [size, resize] = useState('16')
  async function importFile(input: File, icon = false) {
    working(true)
    warn('')
    try {
      if (input.size > 96 * 1024 * 1024) throw Error('Select a file below 96 MB.')
      if (!icon && /\.zip$/i.test(input.name)) {
        switchTo(await readZip(input))
        return
      }
      let key = '',
        a: Asset = {}
      const name = input.name.toLowerCase().replace(/[^a-z0-9_.-]/g, '_')
      if (!icon && /\.(cmtmodel|bbmodel)$/i.test(name)) {
        if (!resource) throw Error('Open a resource pack to import a model.')
        const { added, asset, target } = await unpackModel(input, p.namespace)
        attach(added)
        allowReplace(false)
        queue(asset)
        locate(
          target ||
            (path.includes('/models/') ? parent(path) : parent(dest('Model'))) +
              '/' +
              name.replace(/\.[^.]+$/, '.json'),
        )
        show('Save imported file')
        return
      }
      if (icon || /^image\//.test(input.type) || /\.(png|jpg|jpeg|webp)$/i.test(name)) {
        const url = URL.createObjectURL(input)
        try {
          const i = await load(url)
          if (icon && i.width !== i.height) throw Error('Choose a square image.')
          if (i.width * i.height > 16777216) throw Error('Image exceeds 16 megapixels.')
          const c = canvas(i.width, i.height)
          c.getContext('2d')!.drawImage(i, 0, 0)
          a.url = c.toDataURL()
        } finally {
          URL.revokeObjectURL(url)
        }
        if (icon) {
          patch({ files: { ...p.files, 'pack.png': a } })
          close()
          return
        }
        key =
          (path.includes('/textures/') ? parent(path) : parent(dest('Texture'))) +
          '/' +
          name.replace(/\.[^.]+$/, '.png')
      } else {
        if (/\.(json|mcfunction|mcmeta|txt|vsh|fsh|lang|properties|glsl)$/.test(name))
          a.text = await input.text()
        else a.binary = new Uint8Array(await input.arrayBuffer())
        key =
          (resource && name.endsWith('.json')
            ? path.includes('/models/')
              ? parent(path)
              : parent(dest('Model'))
            : parent(path) || root) +
          '/' +
          name
      }
      queue(a)
      locate(key)
      show('Save imported file')
    } catch (e) {
      warn(String(e))
      show('Import')
    } finally {
      working(false)
    }
  }
  function exportPack() {
    try {
      if (errors.length) return
      saveAs(archive(p), p.name.trim().replace(/[\\/:*?"<>|]/g, '_') + '.zip')
      close()
    } catch (e) {
      warn(String(e))
    }
  }
  useEffect(() => {
    tab.current?.querySelector('.current')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [path, id])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        close()
        toggle(false)
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (!dialog) action('Export pack')
      }
      if (!isInput(e) && e.key === '?' && !dialog) action('Keyboard shortcuts')
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const isModel = path.includes('/models/') && path.endsWith('.json')
  const isFolder = dialog === 'Folder actions'
  return (
    <main
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        const f = e.dataTransfer.files[0]
        if (f) importFile(f)
      }}
    >
      <header>
        <a className="brand" href="/" aria-label="CoolMCTools home" title="CoolMCTools home">
          <img src={logo} alt="" />
          <strong>CoolMCTools</strong>
        </a>
        <i />
        <Btn className="project" title="Switch or create pack" onClick={() => action('My packs')}>
          <FolderOpen />
          <span className="truncate">{p.name || 'Untitled'}</span>
          <ChevronDown />
        </Btn>
        <Btn title="Create new pack" className="quickNew" onClick={() => action('New pack')}>
          <Plus />
        </Btn>
        <div className="modes row">
          {(['resource', 'data'] as Kind[]).map((k) => (
            <Btn
              key={k}
              className={k === p.kind ? 'current' : ''}
              onClick={() => {
                const other = packs.find((a) => a.kind === k)
                if (other) switchTo(other)
                else {
                  action('New pack')
                  choose(k)
                }
              }}
            >
              {k === 'resource' ? <Box /> : <FileCode2 />}
              {kindName(k)}
            </Btn>
          ))}
        </div>
        <span className={'status row ' + (status === 'Save failed' ? 'error' : '')}>
          {status === 'Save failed' ? <CloudOff /> : <CloudCheck />}
          {status}
        </span>
        <Btn className="outline" title="Import" onClick={() => action('Import')}>
          <Upload />
          <span>Import</span>
        </Btn>
        <Btn className="primary" title="Export pack" onClick={() => action('Export pack')}>
          <Download />
          <span>Export pack</span>
        </Btn>
      </header>
      <div className={'workspace ' + (sidebar ? 'showTree' : '')}>
        {sidebar && <div className="shade" onClick={() => toggle(false)} />}
        <Tree key={id} p={p} open={open} action={action} />
        <section className="work">
          <div className="tabheader row">
            <Btn title="Toggle explorer" className="mobile" onClick={() => toggle(!sidebar)}>
              <PanelLeft />
            </Btn>
            <div className="tabs row" ref={tab}>
              {p.tabs.map((key) => (
                <div className={'row tab ' + (key === path ? 'current' : '')} key={key}>
                  <Btn title={'Open ' + key} onClick={() => open(key)}>
                    <FileIcon path={key} p={p} />
                    <span className="truncate">{base(key)}</span>
                  </Btn>
                  <Btn title={'Close ' + base(key)} onClick={() => removeTab(key)}>
                    <X />
                  </Btn>
                </div>
              ))}
              <Btn title="Create file" onClick={() => action('New file')}>
                <Plus />
              </Btn>
            </div>
            {isModel && (
              <Btn onClick={() => source(!raw)}>
                {raw ? <Box /> : <Braces />}
                {raw ? 'Model' : 'JSON'}
              </Btn>
            )}
          </div>
          <Suspense fallback={<p className="pad">Opening editor…</p>} key={id + path + revision}>
            {path === meta ? (
              <Settings p={p} set={patch} icon={() => action('Import icon')} />
            ) : file?.url ? (
              <Pixel path={path} file={file} onChange={update} />
            ) : isModel && !raw ? (
              <Model
                open={open}
                version={format('resource', p.max)[0]}
                files={p.files}
                path={path}
                update={(text) => update({ text })}
              />
            ) : file?.text !== undefined ? (
              <Code
                path={path}
                text={file.text}
                update={(text) => update({ text })}
                paths={Object.keys(p.files)}
              />
            ) : (
              <div className="pad">
                <p>Binary file · {file.binary?.length} bytes</p>
                <Btn className="outline" onClick={() => saveAs(bytes(file), base(path))}>
                  <Download />
                  Download file
                </Btn>
              </div>
            )}
          </Suspense>
        </section>
      </div>
      <footer className="row">
        <Btn onClick={() => open(meta)}>
          <b />
          Java {p.max}
        </Btn>
        <i />
        <span className="truncate">{path.split('/').join('  /  ')}</span>
        <span className="grow" />
        <Btn onClick={() => action('Keyboard shortcuts')}>
          <Keyboard />
          Shortcuts
        </Btn>
      </footer>
      {dialog && (
        <Modal title={dialog} close={close}>
          {dialog === 'My packs' && (
            <>
              <div className="packList">
                {packs.map((a) => (
                  <div key={a.id} className="row">
                    <Btn className="grow" onClick={() => switchTo(a)}>
                      {a.kind === 'resource' ? <Box /> : <FileCode2 />}
                      <span className="truncate">{a.name}</span>
                      <small>
                        {kindName(a.kind)} · {a.max}
                      </small>
                      {a.id === id && <Check />}
                    </Btn>
                    <Btn title={'Delete ' + a.name} onClick={() => action('Delete pack', a.id)}>
                      <Trash2 />
                    </Btn>
                  </div>
                ))}
              </div>
              <Btn className="primary" onClick={() => action('New pack')}>
                <Plus />
                New pack
              </Btn>
            </>
          )}
          {dialog === 'New pack' && <NewPack initial={kind} open={switchTo} />}
          {['New file', 'New folder', 'Rename or move', 'Save imported file'].includes(dialog) && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                try {
                  if (pending) {
                    if (pending.url && !location.endsWith('.png'))
                      throw Error('Textures need a .png extension.')
                    put(location, pending)
                  } else create(new FormData(e.currentTarget))
                } catch (err) {
                  warn(String(err))
                }
              }}
            >
              {dialog === 'New file' && (
                <label>
                  Template
                  <select
                    value={type}
                    onChange={(e) => {
                      select(e.target.value)
                      locate(dest(e.target.value, target))
                    }}
                  >
                    {[
                      ...(resource ? ['Texture', 'Model', 'Animation'] : ['Function', 'Recipe', 'Tag']),
                      'JSON',
                      'Text',
                    ].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
              )}
              {type === 'Recipe' && dialog === 'New file' && (
                <>
                  <label>
                    Ingredient ID
                    <input required name="ingredient" pattern="([a-z0-9_.\-]+:)?[a-z0-9_.\/\-]+" />
                  </label>
                  <label>
                    Result ID
                    <input required name="result" pattern="([a-z0-9_.\-]+:)?[a-z0-9_.\/\-]+" />
                  </label>
                  <label>
                    Count
                    <input required name="count" type="number" min="1" max="64" defaultValue="1" />
                  </label>
                </>
              )}
              {type === 'Animation' && dialog === 'New file' && (
                <p>
                  Use a vertical strip of square frames. The companion .png.mcmeta sets how many ticks
                  each frame lasts.
                </p>
              )}
              {type === 'Texture' && dialog === 'New file' && (
                <label>
                  Canvas size
                  <select value={size} onChange={(e) => resize(e.target.value)}>
                    {[8, 16, 32, 64, 128, 256, 512, 1024].map((n) => (
                      <option key={n} value={n}>
                        {n} × {n}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {resource && ((dialog === 'New file' && type === 'Texture') || pending?.url) && (
                <label>
                  Texture folder
                  <select
                    value={textureDirs.includes(parent(location)) ? parent(location) : ''}
                    onChange={(e) => {
                      if (e.target.value) locate(e.target.value + '/' + base(location))
                    }}
                  >
                    <option value="" disabled>
                      Custom path
                    </option>
                    {textureDirs.map((d) => (
                      <option key={d} value={d}>
                        {base(d)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Path in pack
                <input
                  autoFocus
                  onFocus={(e) => {
                    const field = e.currentTarget
                    field.setSelectionRange(
                      location.lastIndexOf('/') + 1,
                      Math.max(
                        location.lastIndexOf('/') + 1,
                        location.lastIndexOf('.') > location.lastIndexOf('/')
                          ? location.lastIndexOf('.')
                          : location.length,
                      ),
                    )
                  }}
                  required
                  value={location}
                  onChange={(e) => locate(e.target.value)}
                />
              </label>
              {pending && Object.keys(textures).length > 0 && (
                <>
                  <p>{Object.keys(textures).length} embedded PNGs</p>
                  {Object.keys(textures).some(
                    (k) => p.files[k] && p.files[k].url !== textures[k].url,
                  ) && (
                    <label className="checkLine">
                      <input
                        type="checkbox"
                        checked={overwrite}
                        onChange={(e) => allowReplace(e.target.checked)}
                      />
                      Replace conflicting textures and their layers
                    </label>
                  )}
                </>
              )}
              {pending && p.files[location] && (
                <p className="warning">
                  This will replace the existing file{pending.url ? ' and its layers' : ''}.
                </p>
              )}
              <button className="primary">
                {pending
                  ? p.files[location]
                    ? 'Replace file'
                    : 'Import file'
                  : dialog.startsWith('Rename')
                    ? 'Save path'
                    : 'Create'}
              </button>
            </form>
          )}
          {(dialog === 'File actions' || isFolder) && (
            <>
              <p>{target}</p>
              {isFolder ? (
                <>
                  <Btn className="outline" onClick={() => action('New file', target)}>
                    <FilePlus />
                    New file here
                  </Btn>{' '}
                  <Btn className="outline" onClick={() => action('New folder', target)}>
                    <FolderPlus />
                    New folder here
                  </Btn>
                </>
              ) : (
                <>
                  <Btn className="outline" onClick={() => action('Rename or move', target)}>
                    <Pencil />
                    Rename or move
                  </Btn>{' '}
                  <Btn className="outline" onClick={() => saveAs(bytes(p.files[target]), base(target))}>
                    <Download />
                    Download
                  </Btn>
                </>
              )}
              <hr />
              <Btn className="danger" onClick={() => action('Confirm deletion', target)}>
                Delete {isFolder ? 'folder' : 'file'}
              </Btn>
            </>
          )}
          {dialog === 'Confirm deletion' && (
            <>
              <p>
                Remove {target} and its contents from {p.name}?
              </p>
              <Btn
                className="danger"
                onClick={() => {
                  const keep = (s: string) => s !== target && !s.startsWith(target + '/'),
                    tabs = p.tabs.filter(keep)
                  patch({
                    files: Object.fromEntries(Object.entries(p.files).filter(([s]) => keep(s))),
                    dirs: p.dirs.filter(keep),
                    tabs: tabs.length ? tabs : [meta],
                    active: keep(path) ? path : tabs[0] || meta,
                  })
                  close()
                }}
              >
                Delete permanently
              </Btn>
            </>
          )}
          {dialog === 'Delete pack' && (
            <>
              <p>
                Delete the local copy of {packs.find((a) => a.id === target)?.name} and all its files?
              </p>
              <Btn
                className="danger"
                onClick={() => {
                  const left = packs.filter((a) => a.id !== target)
                  write({ packs: left, id: target === id ? left[0]?.id || '' : id })
                  close()
                }}
              >
                Delete permanently
              </Btn>
            </>
          )}
          {dialog.startsWith('Import') && (
            <>
              <label className="drop">
                <Upload />
                {dialog === 'Import icon'
                  ? 'Choose a square image'
                  : 'Choose a ZIP, image, Java JSON, .bbmodel or .cmtmodel'}
                <input
                  type="file"
                  disabled={busy}
                  accept={dialog === 'Import icon' ? 'image/*' : undefined}
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) importFile(f, dialog === 'Import icon')
                    e.target.value = ''
                  }}
                />
              </label>
              {dialog === 'Import' && (
                <>
                  <p>
                    Drop a file anywhere in the editor. ZIPs open as separate packs. Images become
                    editable PNGs.
                  </p>
                  <a href="/coolmctools.js" download>
                    <Plug />
                    Download Blockbench plugin
                  </a>
                </>
              )}
            </>
          )}
          {dialog === 'Export pack' && (
            <>
              <h3>{p.name}.zip</h3>
              <p>
                {kindName(p.kind)} · Java {p.range ? p.min + ' – ' : ''}
                {p.max} · {Object.keys(p.files).length + 1} files
              </p>
              {errors.map((s) => (
                <p className="error" key={s}>
                  {s}
                </p>
              ))}
              {!errors.length && (
                <p>
                  Includes pack.mcmeta{resource ? ' and flattened PNG textures' : ''}. Your editable
                  project stays in this browser.
                </p>
              )}
              <div className="row">
                <Btn className="outline" onClick={() => open(meta)}>
                  <Settings2 />
                  Pack settings
                </Btn>
                <span className="grow" />
                <Btn className="primary" disabled={!!errors.length} onClick={exportPack}>
                  <Download />
                  Download ZIP
                </Btn>
              </div>
            </>
          )}
          {dialog === 'Keyboard shortcuts' && (
            <>
              {[
                ['Pencil, eraser, fill, eyedropper', 'B  E  G  I'],
                ['Line, rectangle, ellipse, pan', 'L  R  O  H'],
                ['Swap colors / brush size', 'X  /  [ ]'],
                ['Pan / sample color', 'Space / Alt + drag'],
                ['Paint secondary color', 'Right click'],
                ['Undo / redo', 'Ctrl Z / Ctrl Y'],
                ['Search code / complete', 'Ctrl F / Ctrl Space'],
                ['Export pack', 'Ctrl S'],
              ].map(([label, k]) => (
                <p key={k} className="row">
                  {label}
                  <span className="grow" />
                  <kbd>{k}</kbd>
                </p>
              ))}
            </>
          )}
          {busy && <p>Importing…</p>}
          {error && <p className="error">{error}</p>}
        </Modal>
      )}
    </main>
  )
}
async function init() {
  let state: State | undefined
  try {
    state = await get<State>(dbKey)
  } catch {}
  state = state ? await migrate(state) : { packs: [], id: '' }
  createRoot(document.getElementById('root')!).render(<App initial={state} />)
}
init()
