import { useState, useRef, useMemo, useEffect } from 'react'
import {
  Plus,
  Copy,
  Trash2,
  RotateCcw,
  Download,
  Box,
  Plug,
  Undo2,
  Redo2,
  Move3d,
  Scaling,
  Rotate3d,
  Focus,
  Magnet,
  Globe,
  LocateFixed,
  Paintbrush,
  FlipHorizontal2,
  FlipVertical2,
} from 'lucide-react'
import { cube } from './art'
import { base, bytes, json, saveAs, type FileMap } from './pack'
import { Btn, Modal, isInput } from './ui'
import Viewport from './Viewport'
import { sendModel, textureId, texturePath } from './exchange'
import {
  angles,
  axes,
  center,
  extent,
  flip,
  pivot,
  round,
  setPivot,
  shift,
  sides,
  turn,
  resize,
  vector,
  world,
  defaultUV,
  type Axis,
  type Mode,
} from './geometry'

const modes: Mode[] = ['Move', 'Resize', 'Rotate', 'Pivot', 'Snap']
const icons = [Move3d, Scaling, Rotate3d, Focus, Magnet]
const keys = ['V', 'S', 'R', 'P', 'N']
function Numeric({
  value,
  change,
  label,
  step,
}: {
  value: number
  change: (n: number) => void
  label: string
  step: number
}) {
  const [empty, clear] = useState(false)
  return (
    <input
      type="number"
      step={step || 'any'}
      aria-label={label}
      value={empty ? '' : round(value)}
      onBlur={() => clear(false)}
      onChange={(e) => {
        const text = e.target.value
        clear(text === '')
        if (text !== '') change(Number(text))
      }}
    />
  )
}
function Fields({
  label,
  values,
  change,
  step = 1,
}: {
  label: string
  values: number[]
  change: (n: number, i: number) => void
  step?: number
}) {
  return (
    <div className="fields">
      <span>{label}</span>
      <div className="row">
        {values.map((value, i) => (
          <Numeric
            key={i}
            step={step}
            label={label.toLowerCase() + ' ' + (values.length === 3 ? axes[i] : i + 1)}
            value={value}
            change={(n) => change(n, i)}
          />
        ))}
      </div>
    </div>
  )
}
type Props = {
  files: FileMap
  path: string
  version: number
  update: (s: string) => void
  open: (s: string) => void
}
type Snapshot = { raw: string; index: number }
export default function Model({ files, path, update, open, version }: Props) {
  const [index, pick] = useState(0),
    [reset, refresh] = useState(0),
    [info, show] = useState(false)
  const start = useRef<HTMLDivElement>(null),
    texture = useRef<HTMLLabelElement>(null),
    rotateRef = useRef<HTMLDivElement>(null)
  function jump(ref: React.RefObject<HTMLElement | null>) {
    ref.current?.scrollIntoView({ block: 'start' })
  }
  const [face, faceSelect] = useState('all'),
    [axis, setAxis] = useState<Axis>('y')
  const [mode, tool] = useState<Mode>('Move'),
    [step, snap] = useState(1),
    [degrees, snapAngle] = useState(22.5),
    [local, space] = useState(false)
  const prev = useRef<Snapshot[]>([]),
    next = useRef<Snapshot[]>([])
  const raw = files[path].text!
  const images: Record<string, string> = {}
  for (const [key, a] of Object.entries(files))
    if (a.url && key.includes('/textures/'))
      images[key.replace(/^assets\/(.*?)\/textures\//, '$1:').replace(/\.png$/, '')] = a.url
  const model = useMemo(() => {
    try {
      const data = JSON.parse(raw)
      data.elements ??= []
      if (
        !Array.isArray(data.elements) ||
        Array.isArray(data) ||
        (data.textures && typeof data.textures !== 'object')
      )
        return null
      for (const e of data.elements) {
        if (
          ![e.from, e.to, e.rotation?.origin || [0, 0, 0]].every(
            (v) => v?.length === 3 && v.every(Number.isFinite),
          )
        )
          return null
        if (e.name && typeof e.name !== 'string') return null
        for (const f of Object.values(e.faces || {}) as any[])
          if (
            typeof f.texture !== 'string' ||
            (f.uv && (!Array.isArray(f.uv) || f.uv.length !== 4 || !f.uv.every(Number.isFinite)))
          )
            return null
      }
      return data
    } catch {
      return null
    }
  }, [raw])
  const els = model?.elements || [],
    el = els[index]
  function select(n: number, side = 'all') {
    pick(n)
    faceSelect(side)
    const r = els[n]?.rotation
    setAxis(r?.axis || axes.find((a) => r?.[a]) || 'y')
  }
  function apply(selected = index) {
    const value = json(model)
    if (value === raw) return
    prev.current.push({ raw, index })
    if (prev.current.length > 120) prev.current.shift()
    next.current = []
    pick(selected)
    update(value)
  }
  function history(redo = false) {
    const state = (redo ? next : prev).current.pop()
    if (!state) return
    ;(redo ? prev : next).current.push({ raw, index })
    pick(state.index)
    update(state.raw)
  }
  function duplicate() {
    if (el) {
      els.push(structuredClone(el))
      apply(els.length - 1)
    }
  }
  function remove() {
    if (el) {
      els.splice(index, 1)
      apply(Math.max(0, index - 1))
    }
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!model || isInput(e) || document.querySelector('[role=dialog]')) return
      const k = e.key.toUpperCase()
      if (e.ctrlKey || e.metaKey) {
        if (['Z', 'Y', 'D'].includes(k)) {
          e.preventDefault()
          if (k === 'D') duplicate()
          else history(k === 'Y' || e.shiftKey)
        }
      } else if (keys.includes(k)) tool(modes[keys.indexOf(k)])
      else if (k === 'DELETE') remove()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  if (!model)
    return (
      <p className="pad">
        Check this model in JSON. Each cube needs numeric coordinates, valid faces and UVs.
      </p>
    )
  function assign(element: any, id: string, target = 'all') {
    model.textures ??= {}
    let key = Object.keys(model.textures).find((k) => textureId(model, '#' + k) === id)
    if (!key) {
      key = 'texture' + Object.keys(model.textures).length
      while (key in model.textures) key += '_'
      model.textures[key] = id
    }
    element.faces ??= cube('#' + key).faces
    if (target === 'all') {
      if (!Object.keys(element.faces).length) element.faces = cube('#' + key).faces
      for (const f of Object.values(element.faces) as any[]) f.texture = '#' + key
    } else element.faces[target] = { uv: [0, 0, 16, 16], ...element.faces[target], texture: '#' + key }
    model.textures.particle ??= '#' + key
  }
  const imageKeys = Object.keys(images)
  const currentFace = el?.faces?.[face]
  const assigned = [
    ...new Set(
      (face === 'all' ? Object.values(el?.faces || {}) : [currentFace]).map((f: any) =>
        textureId(model, f?.texture),
      ),
    ),
  ]
  const active = assigned.length === 1 ? assigned[0] : ''
  const uv = currentFace && (currentFace.uv || defaultUV(el, face))
  const currentAxis = el?.rotation?.axis || axis
  const currentAngle = el ? angles(el)[axes.indexOf(currentAxis)] : 0
  const preset = [...new Set([-45, -22.5, 0, 22.5, 45, currentAngle])].sort((a, b) => a - b)
  function rotate(ax: Axis, angle: number) {
    turn(el, ax, angle, version)
    setAxis(ax)
    apply()
  }
  const legacyConflict =
    version < 75 &&
    els.some(
      (e: any) =>
        angles(e).filter(Boolean).length > 1 ||
        angles(e).some((a) => Math.abs(a) > 45 || (version < 63 && a % 22.5 !== 0)),
    )
  return (
    <div className="model">
      <div className="center">
        <div className="toolbar row modelTop">
          <Btn title="Undo model edit" disabled={!prev.current.length} onClick={() => history()}>
            <Undo2 />
          </Btn>
          <Btn title="Redo model edit" disabled={!next.current.length} onClick={() => history(true)}>
            <Redo2 />
          </Btn>
          <Btn title="Reset camera" onClick={() => refresh(reset + 1)}>
            <RotateCcw />
          </Btn>
          <span className="grow" />
          <Btn onClick={() => show(true)}>
            <Plug />
            Blockbench
          </Btn>
          <Btn title="Download model JSON" onClick={() => saveAs(bytes(files[path]), base(path))}>
            <Download />
          </Btn>
        </div>
        <div className="row transforms">
          {modes.map((m, i) => {
            const Icon = icons[i]
            return (
              <Btn
                key={m}
                title={m + ' (' + keys[i] + ')'}
                aria-pressed={mode === m}
                className={mode === m ? 'on' : ''}
                onClick={() => tool(m)}
              >
                <Icon />
                <span>{m}</span>
              </Btn>
            )
          })}
          <span className="grow" />
          {mode === 'Move' && (
            <Btn
              title={local ? 'Local axes' : 'World axes'}
              className={local ? 'on' : ''}
              onClick={() => space(!local)}
            >
              <Globe />
            </Btn>
          )}
          {mode !== 'Snap' &&
            (mode === 'Rotate' ? (
              <select
                aria-label="Angle snap"
                value={version < 63 ? 22.5 : degrees}
                disabled={version < 63}
                onChange={(e) => snapAngle(Number(e.target.value))}
              >
                {[0, 1, 5, 15, 22.5, 45, 90].map((n) => (
                  <option key={n} value={n}>
                    {n ? n + '°' : 'Free'}
                  </option>
                ))}
              </select>
            ) : (
              <select aria-label="Grid snap" value={step} onChange={(e) => snap(Number(e.target.value))}>
                {[0, 0.125, 0.25, 0.5, 1, 2, 4].map((n) => (
                  <option key={n} value={n}>
                    {n || 'Free'}
                  </option>
                ))}
              </select>
            ))}
        </div>
        <Viewport
          key={reset}
          {...{ model, images, index, mode, local, step, degrees, version }}
          pick={select}
          change={(element) => {
            els[index] = element
            apply()
          }}
        />
        <p className="hint">
          {mode === 'Rotate'
            ? 'Drag a ring to rotate'
            : mode === 'Resize'
              ? 'Drag a handle to resize'
              : mode === 'Pivot'
                ? 'Drag the pivot to change the rotation center'
                : mode === 'Snap'
                  ? 'Match two corners'
                  : 'Drag arrows to move'}{' '}
          · Drag background to orbit
        </p>
      </div>
      <aside className="inspector pad">
        {el && (
          <div className="row jump">
            <Btn onClick={() => jump(start)} title="Cube transforms">
              <Move3d />
            </Btn>
            <Btn onClick={() => jump(rotateRef)} title="Rotation and pivot">
              <Rotate3d />
            </Btn>
            <Btn onClick={() => jump(texture)} title="Face textures and UVs">
              <Paintbrush />
              Texture
            </Btn>
          </div>
        )}
        <div className="row" ref={start}>
          <Btn
            className="primary"
            onClick={() => {
              const a = cube('#all')
              if (el) {
                const y = Math.min(24, el.to[1])
                a.from = [4, y, 4]
                a.to = [12, y + 8, 12]
              }
              if (imageKeys.length) assign(a, imageKeys[0])
              els.push(a)
              select(els.length - 1)
              apply(els.length - 1)
            }}
          >
            <Plus />
            Cube
          </Btn>
          <Btn title="Duplicate cube" disabled={!el} onClick={duplicate}>
            <Copy />
          </Btn>
          <Btn title="Delete cube" disabled={!el} onClick={remove}>
            <Trash2 />
          </Btn>
        </div>
        {!els.length && (
          <p>
            {model.parent ? 'Parent geometry is inherited in game. ' : ''}Add a cube to start modeling.
          </p>
        )}
        <div className="cubeList">
          {els.map((e: any, n: number) => (
            <Btn
              key={n}
              className={'element ' + (index === n ? 'active' : '')}
              onClick={() => select(n)}
            >
              <Box />
              <span className="truncate">{e.name || 'Cube ' + (n + 1)}</span>
            </Btn>
          ))}
        </div>
        {el && (
          <>
            <hr />
            <input
              aria-label="Cube name"
              placeholder={'Cube ' + (index + 1)}
              value={el.name || ''}
              onChange={(e) => {
                el.name = e.target.value
                apply()
              }}
            />
            <div className="row coordNames">
              <b>X</b>
              <b>Y</b>
              <b>Z</b>
            </div>
            {['from', 'to'].map((f) => (
              <Fields
                label={f === 'from' ? 'From' : 'To'}
                key={f}
                step={step}
                values={el[f]}
                change={(n, i) => {
                  el[f][i] = n
                  apply()
                }}
              />
            ))}
            <Fields
              label="Size"
              step={step}
              values={extent(el).toArray()}
              change={(n, i) => {
                el.to[i] = round(el.from[i] + Math.max(0, n))
                apply()
              }}
            />
            <div className="row operations">
              <Btn
                title="Center cube at 8, 8, 8"
                onClick={() => {
                  shift(el, vector([8, 8, 8]).sub(world(el, center(el))))
                  apply()
                }}
              >
                <LocateFixed />
              </Btn>
              {[-1, 1].map((n) => (
                <Btn
                  key={n}
                  title={n === 1 ? 'Inflate' : 'Deflate'}
                  onClick={() => {
                    const size = extent(el).addScalar(n * (step || 0.1) * 2)
                    if (size.toArray().every((v) => v > 0)) {
                      resize(el, size)
                      apply()
                    }
                  }}
                >
                  {n === 1 ? '+' : '−'} Size
                </Btn>
              ))}
            </div>
            <div className="row operations">
              Flip{' '}
              {axes.map((a) => (
                <Btn
                  key={a}
                  title={'Flip ' + a}
                  onClick={() => {
                    flip(el, a)
                    apply()
                  }}
                >
                  {a.toUpperCase()}
                </Btn>
              ))}
            </div>
            <hr />
            <div ref={rotateRef} />
            <Fields
              label="Pivot"
              step={step}
              values={pivot(el).toArray()}
              change={(n, i) => {
                setPivot(el, pivot(el).setComponent(i, n))
                apply()
              }}
            />
            <Btn
              className="outline"
              onClick={() => {
                setPivot(el, world(el, center(el)))
                apply()
              }}
            >
              Center pivot
            </Btn>
            <label>
              Rotation
              <div className="row">
                <select
                  aria-label="Rotation axis"
                  value={currentAxis}
                  onChange={(e) => {
                    const ax = e.target.value as Axis
                    if (version < 75) rotate(ax, currentAngle)
                    else {
                      setAxis(ax)
                      if (el.rotation?.axis) {
                        const a = angles(el)
                        const { axis, angle, ...rest } = el.rotation
                        el.rotation = { ...rest, x: a[0], y: a[1], z: a[2] }
                        apply()
                      }
                    }
                  }}
                >
                  {axes.map((a) => (
                    <option key={a} value={a}>
                      {a.toUpperCase()}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Rotation angle"
                  value={currentAngle}
                  onChange={(e) => rotate(currentAxis, Number(e.target.value))}
                >
                  {preset.map((v) => (
                    <option key={v} value={v}>
                      {v}°
                    </option>
                  ))}
                </select>
              </div>
            </label>
            {version >= 75 ? (
              <Fields label="Degrees" values={angles(el)} change={(n, i) => rotate(axes[i], n)} />
            ) : version >= 63 ? (
              <input
                type="number"
                min={-45}
                max={45}
                aria-label="Degrees"
                value={currentAngle}
                onChange={(e) => rotate(currentAxis, Number(e.target.value))}
              />
            ) : null}
            <label className="checkLine">
              <input
                type="checkbox"
                checked={!!el.rotation?.rescale}
                onChange={(e) => {
                  if (!el.rotation) setPivot(el, pivot(el))
                  el.rotation.rescale = e.target.checked
                  apply()
                }}
              />
              Rescale
            </label>
            {version < 75 && (
              <small>One rotation axis · ±45° {version < 63 ? 'in 22.5° steps' : ''}</small>
            )}
            {legacyConflict && <p className="warning">Some rotations exceed this version’s limits.</p>}
            <hr />
            <label ref={texture}>
              Texture
              <select aria-label="Face" value={face} onChange={(e) => faceSelect(e.target.value)}>
                <option value="all">All faces</option>
                {sides.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
              <select
                aria-label="Assign texture"
                value={images[active] ? active : ''}
                onChange={(e) => {
                  assign(el, e.target.value, face)
                  apply()
                }}
              >
                <option value="" disabled>
                  {(images[active] ? null : active) ||
                    (assigned.length > 1 ? 'Mixed textures' : 'Assign texture…')}
                </option>
                {imageKeys.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            {images[active] ? (
              <Btn className="outline editTexture" onClick={() => open(texturePath(active))}>
                <img src={images[active]} alt="" />
                <Paintbrush />
                Edit pixels
              </Btn>
            ) : (
              <small>Import a PNG into textures to assign it. Missing textures appear gray.</small>
            )}
            {uv && (
              <>
                <Fields
                  label="UV"
                  values={uv}
                  change={(n, i) => {
                    currentFace.uv = uv.slice()
                    currentFace.uv[i] = n
                    apply()
                  }}
                />
                <div className="row operations">
                  <Btn
                    title="Flip U"
                    onClick={() => {
                      currentFace.uv = [uv[2], uv[1], uv[0], uv[3]]
                      apply()
                    }}
                  >
                    <FlipHorizontal2 />
                  </Btn>
                  <Btn
                    title="Flip V"
                    onClick={() => {
                      currentFace.uv = [uv[0], uv[3], uv[2], uv[1]]
                      apply()
                    }}
                  >
                    <FlipVertical2 />
                  </Btn>
                  <Btn
                    title="Rotate UV"
                    onClick={() => {
                      currentFace.rotation = ((currentFace.rotation || 0) + 90) % 360
                      apply()
                    }}
                  >
                    <RotateCcw />
                    {currentFace.rotation || 0}°
                  </Btn>
                  <Btn
                    title="Fit UV"
                    onClick={() => {
                      currentFace.uv = [0, 0, 16, 16]
                      currentFace.rotation = 0
                      apply()
                    }}
                  >
                    Fit
                  </Btn>
                </div>
              </>
            )}
          </>
        )}
      </aside>
      {info && (
        <Modal title="Blockbench" close={() => show(false)}>
          <p>Install the script via Plugins → Load Plugin from File in Blockbench.</p>
          <a className="outline" href="/coolmctools.js" download>
            <Download />
            Download plugin
          </a>
          <p>
            Use File → Import from CoolMCTools. In Tools, choose Cube tools or Texture cubes to assign
            PNGs and paint. Export with textures and import the .cmtmodel here.
          </p>
          <Btn className="primary" onClick={() => sendModel(model, path, images)}>
            <Download />
            Model with textures
          </Btn>
        </Modal>
      )}
    </div>
  )
}
