import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { get, set } from 'idb-keyval'
import {
  Box,
  ChevronDown,
  Copy,
  Download,
  FilePlus,
  HelpCircle,
  Trash2,
  Upload,
  WrapText,
} from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/jetbrains-mono/index.css'
import './typography'
import './style.css'
import './capes.css'
import logo from '../e.png'
import Pixel from './Pixel'
import { bytes, saveAs } from './pack'
import { Btn, Modal } from './ui'
import { blank, faces, importCape, rect, wrap, type Cape, type Face } from './cape'
import { CapePreview, paintPreview } from './CapePreview'

const dbKey = 'coolmctools-capes-v1'
type Library = { items: Cape[]; active: number }
type Dialog = '' | 'My capes' | 'New cape' | 'Delete cape' | 'Cape editor help' | 'Import failed'
function Editor({ initial, offline }: { initial: Library; offline: boolean }) {
  const [library, save] = useState(initial)
  const { items, active } = library
  const cape = items[active]
  const [face, choose] = useState<Face>('Outside')
  const [preview, toggle] = useState(false)
  const [dialog, show] = useState<Dialog>('')
  const [error, warn] = useState('')
  const [status, report] = useState('')
  const [session, restart] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const panel = useRef<HTMLElement>(null)
  const frame = rect(face, cape.scale)

  useEffect(() => {
    if (offline) return
    let current = true
    report('Saving…')
    set(dbKey, library).then(
      () => {
        if (current) report('Saved locally')
      },
      () => {
        if (current) report('Save failed')
      },
    )
    return () => {
      current = false
    }
  }, [library, offline])
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        show('')
        toggle(false)
      }
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [])

  function update(changes: Partial<Cape>) {
    save((prev) => ({
      ...prev,
      items: prev.items.map((c, i) => (i === prev.active ? { ...c, ...changes } : c)),
    }))
  }
  function open(index: number, list = items) {
    save({ active: index, items: list })
    restart((n) => n + 1)
    choose('Outside')
    toggle(false)
    show('')
  }
  function add(item: Cape) {
    save((prev) => ({ items: [item, ...prev.items], active: 0 }))
    restart((n) => n + 1)
    choose('Outside')
    toggle(false)
    show('')
  }
  async function upload(file?: File) {
    if (!file) return
    try {
      add(await importCape(file))
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Could not read PNG.')
      show('Import failed')
    }
  }
  const name = cape.name.trim() || 'Untitled'
  const filename = name.replace(/[<>:"/\\|?*]/g, '_') + '.png'
  return (
    <main
      className="capes"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        upload(e.dataTransfer.files[0])
      }}
    >
      <header>
        <a className="brand" href="/" title="CoolMCTools home" aria-label="CoolMCTools home">
          <img src={logo} alt="" />
          <strong>CoolMCTools</strong>
        </a>
        <i />
        <h1>Cape Editor</h1>
        <Btn title="My capes" className="capeName" onClick={() => show('My capes')}>
          <span className="truncate">{name}</span>
          <ChevronDown />
        </Btn>
        <span className="grow" />
        <span className="status">{status}</span>
        <Btn title="Cape editor help" onClick={() => show('Cape editor help')}>
          <HelpCircle />
        </Btn>
        <Btn className="outline" title="New cape" onClick={() => show('New cape')}>
          <FilePlus />
          <span>New</span>
        </Btn>
        <input
          hidden
          type="file"
          aria-label="Cape PNG"
          accept="image/png,.png"
          ref={input}
          onChange={(e) => {
            upload(e.currentTarget.files?.[0])
            e.currentTarget.value = ''
          }}
        />
        <Btn className="outline" title="Import PNG" onClick={() => input.current?.click()}>
          <Upload />
          <span>Import</span>
        </Btn>
        <Btn className="primary" title="Export PNG" onClick={() => saveAs(bytes(cape.file), filename)}>
          <Download />
          <span>Export PNG</span>
        </Btn>
      </header>
      {(offline || status === 'Save failed') && (
        <div className="error" role="alert">
          Local storage unavailable. Export a PNG before leaving.
        </div>
      )}
      <div className="workspace">
        {preview && (
          <button className="shade" aria-label="Dismiss preview" onClick={() => toggle(false)} />
        )}
        <CapePreview
          root={panel}
          face={face}
          choose={choose}
          close={() => toggle(false)}
          scale={cape.scale}
          open={preview}
        />
        <Pixel
          key={session}
          file={cape.file}
          path={filename}
          region={frame}
          onPreview={(sheet) => paintPreview(panel.current, sheet)}
          onChange={(file) => update({ file })}
          regionBar={(edit) => (
            <div className="row regionBar">
              <Btn className="showPreview" title="3D preview" onClick={() => toggle(true)}>
                <Box />
              </Btn>
              <select
                aria-label="Cape face"
                value={face}
                onChange={(e) => choose(e.target.value as Face)}
              >
                {faces.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
              <span className="regionSize">
                {frame[2]} × {frame[3]} px
              </span>
              <span className="grow" />
              {face === 'Outside' && (
                <Btn title="Wrap outside onto lining and edges of this layer" onClick={() => edit(wrap)}>
                  <WrapText />
                  Wrap
                </Btn>
              )}
            </div>
          )}
        />
      </div>
      {dialog && (
        <Modal title={dialog} close={() => show('')}>
          {dialog === 'My capes' && (
            <>
              <label>
                Cape name
                <input
                  value={cape.name}
                  maxLength={80}
                  onChange={(e) => update({ name: e.target.value })}
                />
              </label>
              <div className="row manage">
                <Btn className="outline" onClick={() => add({ ...cape, name: name + ' copy' })}>
                  <Copy />
                  Duplicate
                </Btn>
                <Btn className="danger" onClick={() => show('Delete cape')}>
                  <Trash2 />
                  Delete
                </Btn>
              </div>
              <hr />
              <div className="capeList">
                {items.map((c, i) => (
                  <Btn key={i} className={i === active ? 'on' : ''} onClick={() => open(i)}>
                    <span className="truncate">{c.name.trim() || 'Untitled'}</span>
                    <span className="grow" />
                    <small>
                      {64 * c.scale} × {32 * c.scale}
                    </small>
                  </Btn>
                ))}
              </div>
            </>
          )}
          {dialog === 'Delete cape' && (
            <>
              <p>Delete “{name}” and all its layers from this browser?</p>
              <Btn
                className="danger"
                onClick={() =>
                  open(
                    0,
                    items.length === 1 ? [blank('Untitled', 1)] : items.filter((_, i) => i !== active),
                  )
                }
              >
                Delete permanently
              </Btn>
            </>
          )}
          {dialog === 'New cape' && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const form = new FormData(e.currentTarget)
                add(blank(String(form.get('name')).trim() || 'Untitled', Number(form.get('scale'))))
              }}
            >
              <label>
                Cape name
                <input autoFocus name="name" maxLength={80} placeholder="Untitled" />
              </label>
              <label>
                Texture size
                <select name="scale" defaultValue="1">
                  {[1, 2, 4, 8, 16].map((s) => (
                    <option key={s} value={s}>
                      {64 * s} × {32 * s} · {10 * s} × {16 * s} outside
                    </option>
                  ))}
                </select>
              </label>
              <button className="primary">Create cape</button>
            </form>
          )}
          {dialog === 'Import failed' && <p role="alert">{error}</p>}
          {dialog === 'Cape editor help' && (
            <>
              <p>
                Paint the outside first. Wrap replaces the lining and four edges of the selected layer
                using the outside design. Undo reverses this.
              </p>
              <p>
                Drop a PNG here to make a new draft. Use a 64 × 32 texture, a 22 × 17 layout or a 10 × 16
                outside image. Larger integer scales work too.
              </p>
              <p>
                Use Full texture to edit the entire sheet. The preview shows only the cape. Click its
                name in the header to manage your drafts.
              </p>
              <p>
                Export combines visible layers into a PNG for compatible mods and tools. It does not add
                a cape to your Minecraft account.
              </p>
            </>
          )}
        </Modal>
      )}
    </main>
  )
}

async function start() {
  let saved: Library | undefined
  let offline = false
  try {
    saved = await get<Library>(dbKey)
  } catch {
    offline = true
  }
  createRoot(document.getElementById('root')!).render(
    <Editor initial={saved || { active: 0, items: [blank('Untitled', 1)] }} offline={offline} />,
  )
}
start()
