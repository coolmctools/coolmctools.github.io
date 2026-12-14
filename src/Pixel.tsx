import { useState, useEffect, useRef, useLayoutEffect, type PointerEvent, type ReactNode } from 'react'
import {
  Pencil,
  Eraser,
  PaintBucket,
  Pipette,
  Minus,
  Plus,
  Hand,
  Square,
  Circle,
  Grid3X3,
  Undo2,
  Redo2,
  Maximize,
  FlipHorizontal2,
  FlipVertical2,
  Trash2,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  Copy,
  ArrowLeftRight,
  Slash,
  Download,
  Scaling,
  PanelRight,
} from 'lucide-react'
import { canvas, load, combine } from './art'
import { type Asset, type Layer, base, bytes, saveAs } from './pack'
import { Btn, isInput, Modal } from './ui'
const tools = [Pencil, Eraser, PaintBucket, Pipette, Slash, Square, Circle, Hand]
const names = [
  'Pencil (B)',
  'Eraser (E)',
  'Fill (G)',
  'Eyedropper (I)',
  'Line (L)',
  'Rectangle (R)',
  'Ellipse (O)',
  'Pan (H)',
]
const palette =
  'ffffff c7cbd1 939ba9 5c687e 354256 202935 10151e 000000 ffa9a5 ff6060 dc3745 ff9847 ffd463 fbf69c a2e863 57bd58 9bffce 51e39c 11b594 057278 57ecf5 24bfeb 3782ed 2441a6 d3c0ff 9f7afa 7244cb 513579 f48bd2 de5486 bb8062 704537'.split(
    ' ',
  )
function rgb(h: number, s: number, v: number) {
  const channel = (n: number) => {
    const k = (n + h * 6) % 6
    return Math.round(255 * v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))))
      .toString(16)
      .padStart(2, '0')
  }
  return '#' + channel(5) + channel(3) + channel(1)
}
function hsv(c: string) {
  const [r, g, b] = c
      .slice(1)
      .match(/../g)!
      .map((n) => parseInt(n, 16) / 255),
    v = Math.max(r, g, b),
    d = v - Math.min(r, g, b)
  return [
    d ? (((v === r ? (g - b) / d : v === g ? 2 + (b - r) / d : 4 + (r - g) / d) + 6) % 6) / 6 : 0,
    v ? d / v : 0,
    v,
  ]
}
function flood(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  const { width: w, height: h } = ctx.canvas
  if (x < 0 || x >= w || y < 0 || y >= h) return
  const img = ctx.getImageData(0, 0, w, h),
    a = new Uint32Array(img.data.buffer),
    seed = y * w + x,
    old = a[seed]
  const sample = canvas(1).getContext('2d')!
  sample.fillStyle = color
  sample.fillRect(0, 0, 1, 1)
  const fill = new Uint32Array(sample.getImageData(0, 0, 1, 1).data.buffer)[0]
  if (old === fill) return
  const stack = [seed]
  while (stack.length) {
    const n = stack.pop()!
    if (a[n] !== old) continue
    a[n] = fill
    if (n % w) stack.push(n - 1)
    if ((n + 1) % w) stack.push(n + 1)
    stack.push(n + w, n - w)
  }
  ctx.putImageData(img, 0, 0)
}
export default function Pixel({
  file,
  path,
  onChange,
  region,
  onPreview,
  regionBar,
}: {
  file: Asset
  path: string
  onChange: (a: Asset) => void
  region?: readonly [number, number, number, number]
  onPreview?: (sheet: HTMLCanvasElement) => void
  regionBar?: (edit: (operation: (layer: HTMLCanvasElement) => void) => void) => ReactNode
}) {
  const [layers, setLayers] = useState<Layer[]>(
    () => file.layers || [{ name: 'Background', url: file.url! }],
  )
  const [index, select] = useState(layers.length - 1),
    [tool, setTool] = useState(0),
    [size, setSize] = useState(1)
  const [color, pick] = useState('#57ecf5'),
    [back, setBack] = useState('#182638'),
    [coords, setCoords] = useState(hsv(color))
  const [grid, setGrid] = useState(!!region),
    [mx, mirrorX] = useState(false),
    [my, mirrorY] = useState(false),
    [space, hold] = useState(false)
  const [pos, move] = useState([0, 0]),
    [zoom, scale] = useState(0),
    [fit, setFit] = useState(1),
    [dims, dimension] = useState([0, 0])
  const [ox, oy, w, h] = region || [0, 0, ...dims],
    z = zoom || fit
  const [cursor, point] = useState(''),
    [err, error] = useState(''),
    [ready, enable] = useState(false)
  const [modal, show] = useState(''),
    [panel, toggle] = useState(false)
  const view = useRef<HTMLCanvasElement>(null),
    area = useRef<HTMLDivElement>(null)
  const buffers = useRef<HTMLCanvasElement[]>([]),
    drag = useRef<any>(null)
  const undo = useRef<Layer[][]>([]),
    redo = useRef<Layer[][]>([])
  function paint(cs = buffers.current, ls = layers) {
    const c = view.current!
    c.width = region ? w : cs[0].width
    c.height = region ? h : cs[0].height
    const ctx = c.getContext('2d')!
    cs.forEach((buf, i) => {
      if (!ls[i].hidden) ctx.drawImage(buf, -ox, -oy)
    })
    onPreview?.(combine(cs, ls))
  }
  useLayoutEffect(() => {
    move([0, 0])
    scale(0)
    point('')
  }, [ox, oy, w, h])
  useLayoutEffect(() => {
    let dead = false
    enable(false)
    Promise.all(layers.map((l) => load(l.url)))
      .then((images) => {
        if (dead) return
        const { width, height } = images[0]
        if (width * height > 16777216) throw Error('This texture is too large to edit.')
        buffers.current = images.map((img) => {
          const c = canvas(width, height)
          c.getContext('2d')!.drawImage(img, 0, 0)
          return c
        })
        paint()
        dimension([width, height])
        enable(true)
      })
      .catch(() => {
        if (!dead) error('Cannot edit this image. Check its size and PNG data.')
      })
    return () => {
      dead = true
    }
  }, [layers, ox, oy, region?.[2], region?.[3]])
  useEffect(() => {
    if (!w) return
    const el = area.current!
    const observer = new ResizeObserver(() => {
      const ratio = Math.min(
        (el.clientHeight - 114) / h,
        (el.clientWidth - (el.clientWidth < 500 ? 94 : 166)) / w,
        region ? 54 : 22,
      )
      setFit(Math.max(0.01, ratio >= 1 ? Math.floor(ratio) : ratio))
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [w, h])
  function commit(ls: Layer[], cs: HTMLCanvasElement[], next = index, record = true) {
    if (record) {
      undo.current.push(layers)
      if (undo.current.length > 60) undo.current.shift()
      redo.current = []
    }
    const data = ls.map((l, i) => ({ ...l, url: cs[i].toDataURL() }))
    select(Math.min(next, ls.length - 1))
    setLayers(data)
    onChange({ layers: data, url: combine(cs, ls).toDataURL() })
  }
  async function history(forward = false) {
    if (!ready || drag.current) return
    const next = (forward ? redo : undo).current.pop()
    if (!next) return
    enable(false)
    ;(forward ? undo : redo).current.push(layers)
    const cs = await Promise.all(
      next.map(async (l) => {
        const i = await load(l.url),
          c = canvas(i.width, i.height)
        c.getContext('2d')!.drawImage(i, 0, 0)
        return c
      }),
    )
    commit(next, cs, index, false)
  }
  function change(c: string) {
    pick(c)
    setCoords(hsv(c))
  }
  function swap() {
    change(back)
    setBack(color)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (isInput(e) || modal || document.querySelector('[role=dialog]')) return
      const k = e.key.toLowerCase()
      if (e.ctrlKey || e.metaKey) {
        if (k === 'z' || k === 'y') {
          e.preventDefault()
          history(k === 'y' || e.shiftKey)
        }
        return
      }
      const t = 'begilroh'.indexOf(k)
      if (t >= 0) setTool(t)
      if (k === 'x' && !e.repeat) swap()
      if (k === ' ') {
        hold(true)
        e.preventDefault()
      }
      if (k === '[' || k === ']') setSize(Math.min(64, Math.max(1, size + (k === '[' ? -1 : 1))))
    }
    const up = (e: KeyboardEvent) => {
      if (e.key === ' ') hold(false)
    }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', up)
    }
  })
  function xy(e: PointerEvent) {
    const r = view.current!.getBoundingClientRect()
    return [
      Math.floor(((e.clientX - r.left) * w) / r.width),
      Math.floor(((e.clientY - r.top) * h) / r.height),
    ]
  }
  function start(e: PointerEvent) {
    if (
      !ready ||
      modal ||
      drag.current ||
      (e.target instanceof HTMLElement && e.target.closest('button,.tools,.zoom'))
    )
      return
    const [x, y] = xy(e),
      t = space || e.button === 1 ? 7 : e.altKey ? 3 : tool
    if (t !== 7 && (x < 0 || x >= w || y < 0 || y >= h)) return
    if (t === 3) {
      const [r, g, b, a] = view.current!.getContext('2d')!.getImageData(x, y, 1, 1).data
      if (a) change('#' + [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join(''))
      return
    }
    if (layers[index].hidden && t !== 7) {
      show('Show this layer before painting')
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    // Isolate the working face so fills, wide brushes and mirrors cannot spill into adjacent UVs.
    const layer = buffers.current[index]
    const ctx = (region ? canvas(w, h) : layer).getContext('2d')!
    if (region) ctx.drawImage(layer, -ox, -oy)
    drag.current = {
      t,
      x,
      y,
      c: e.button === 2 ? back : color,
      ctx,
      px: e.clientX - pos[0],
      py: e.clientY - pos[1],
      before: t >= 4 && t <= 6 ? ctx.getImageData(0, 0, w, h) : null,
    }
    draw(e)
  }
  function draw(e: PointerEvent) {
    const [x, y] = xy(e)
    point(x >= 0 && x < w && y >= 0 && y < h ? x + ', ' + y : '')
    const d = drag.current
    if (!d) return
    const { t, ctx, c } = d
    if (t === 7) {
      move([e.clientX - d.px, e.clientY - d.py])
      return
    }
    if (t === 2 && d.used) return
    if (d.before) ctx.putImageData(d.before, 0, 0)
    ctx.fillStyle = c
    function dot(a: number, b: number) {
      const r = Math.floor(size / 2)
      for (const u of mx ? [a, w - 1 - a] : [a])
        for (const v of my ? [b, h - 1 - b] : [b]) {
          if (t === 2) flood(ctx, u, v, c)
          else if (t === 1) ctx.clearRect(u - r, v - r, size, size)
          else ctx.fillRect(u - r, v - r, size, size)
        }
    }
    function line(ax: number, ay: number, bx: number, by: number) {
      const n = Math.max(1, Math.abs(bx - ax), Math.abs(by - ay))
      for (let i = 0; i <= n; i++)
        dot(Math.round(ax + ((bx - ax) * i) / n), Math.round(ay + ((by - ay) * i) / n))
    }
    if (t === 2) {
      dot(x, y)
      d.used = true
    } else if (t === 5) {
      line(d.x, d.y, x, d.y)
      line(d.x, d.y, d.x, y)
      line(x, d.y, x, y)
      line(d.x, y, x, y)
    } else if (t === 6) {
      const rx = (x - d.x) / 2,
        ry = (y - d.y) / 2
      for (let a = 0; a < Math.PI * 2; a += 0.5 / Math.max(1, Math.abs(rx), Math.abs(ry)))
        dot(Math.round(d.x + rx * (1 + Math.cos(a))), Math.round(d.y + ry * (1 + Math.sin(a))))
    } else line(d.x, d.y, x, y)
    if (t < 2) {
      d.x = x
      d.y = y
    }
    if (region) {
      const layer = buffers.current[index].getContext('2d')!
      layer.clearRect(ox, oy, w, h)
      layer.drawImage(ctx.canvas, ox, oy)
    }
    paint()
  }
  function end() {
    const d = drag.current
    drag.current = null
    if (d && d.t !== 7) commit(layers, buffers.current)
  }
  function adjust(n: number) {
    scale(Math.min(100, Math.max(0.01, z >= 2 ? z + n : z * (n > 0 ? 1.25 : 0.8))))
  }
  function layerOp(action: string) {
    if (!ready) return
    const ls = [...layers],
      cs = [...buffers.current]
    let i = index
    if (action === 'add' || action === 'copy') {
      i++
      ls.splice(i, 0, {
        name: action === 'copy' ? layers[index].name + ' copy' : 'Layer ' + (ls.length + 1),
        url: '',
      })
      cs.splice(i, 0, action === 'copy' ? cs[index] : canvas(cs[0].width, cs[0].height))
    } else if (action === 'delete') {
      ls.splice(i, 1)
      cs.splice(i, 1)
    } else {
      const j = i + (action === 'up' ? 1 : -1)
      ls.splice(j, 0, ...ls.splice(i, 1))
      cs.splice(j, 0, ...cs.splice(i, 1))
      i = j
    }
    commit(ls, cs, i)
  }
  function gradient(e: PointerEvent, hue = false) {
    if (!e.buttons) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const rect = e.currentTarget.getBoundingClientRect()
    const clamp = (v: number) => Math.min(1, Math.max(0, v)),
      x = clamp((e.clientX - rect.left) / rect.width)
    const [a, b, c] = hue
      ? [x, coords[1], coords[2]]
      : [coords[0], x, 1 - clamp((e.clientY - rect.top) / rect.height)]
    setCoords([a, b, c])
    pick(rgb(a, b, c))
  }
  return (
    <div className="pixel">
      <section className="center">
        {regionBar?.((operation) => {
          if (!ready || drag.current) return
          if (layers[index].hidden) return show('Show this layer before painting')
          operation(buffers.current[index])
          commit(layers, buffers.current)
        })}
        <div className="toolbar row">
          <Btn title="Undo (Ctrl+Z)" disabled={!undo.current.length} onClick={() => history()}>
            <Undo2 />
          </Btn>
          <Btn title="Redo (Ctrl+Y)" disabled={!redo.current.length} onClick={() => history(true)}>
            <Redo2 />
          </Btn>
          <i />
          <span className="muted label">Size</span>
          <div className="step row">
            <Btn title="Smaller brush" onClick={() => setSize(Math.max(1, size - 1))}>
              <Minus />
            </Btn>
            <span>{size} px</span>
            <Btn title="Larger brush" onClick={() => setSize(Math.min(64, size + 1))}>
              <Plus />
            </Btn>
          </div>
          <i />
          <Btn title="Mirror horizontally" className={mx ? 'on' : ''} onClick={() => mirrorX(!mx)}>
            <FlipHorizontal2 />
          </Btn>
          <Btn title="Mirror vertically" className={my ? 'on' : ''} onClick={() => mirrorY(!my)}>
            <FlipVertical2 />
          </Btn>
          <span className="grow" />
          {!region && (
            <>
              <Btn title="Resize image" onClick={() => show('Resize image')}>
                <Scaling />
              </Btn>
              <Btn title="Download PNG" onClick={() => saveAs(bytes(file), base(path))}>
                <Download />
              </Btn>
            </>
          )}
          <i />
          <Btn title="Pixel grid" className={grid ? 'on' : ''} onClick={() => setGrid(!grid)}>
            <Grid3X3 />
          </Btn>
          <Btn title="Toggle colors and layers" className="smallOnly" onClick={() => toggle(!panel)}>
            <PanelRight />
          </Btn>
        </div>
        <div
          className="surface"
          ref={area}
          onPointerDown={start}
          onPointerMove={draw}
          onLostPointerCapture={end}
          onPointerUp={end}
          onPointerCancel={end}
          onContextMenu={(e) => e.preventDefault()}
          onWheel={(e) => adjust(e.deltaY > 0 ? -1 : 1)}
          style={{ cursor: tool === 7 || space ? 'grab' : 'crosshair' }}
        >
          <div
            className="sheet checker"
            style={{
              width: w * z,
              height: h * z,
              transform: `translate(${pos[0]}px,${pos[1]}px)`,
              backgroundSize: `${z >= 6 ? z * 2 : 20}px ${z >= 6 ? z * 2 : 20}px`,
            }}
          >
            <canvas ref={view} />
            {grid && z >= 4 && <div className="grid" style={{ backgroundSize: z + 'px ' + z + 'px' }} />}
          </div>
          {err && <div className="error">{err}</div>}
          <div className="tools">
            {tools.map((Icon, i) => (
              <Btn
                key={i}
                title={names[i]}
                className={tool === i ? 'selected' : ''}
                onClick={() => setTool(i)}
              >
                <Icon />
              </Btn>
            ))}
            <hr />
            <Btn title="Swap colors (X)" className="swap" onClick={swap}>
              <span style={{ background: back }} />
              <span style={{ background: color }} />
              <ArrowLeftRight />
            </Btn>
          </div>
          <div className="zoom row">
            <Btn title="Zoom out" onClick={() => adjust(-1)}>
              <Minus />
            </Btn>
            <span>{Math.round(100 * z)}%</span>
            <Btn title="Zoom in" onClick={() => adjust(1)}>
              <Plus />
            </Btn>
            <i />
            <Btn
              title="Fit canvas"
              onClick={() => {
                move([0, 0])
                scale(0)
              }}
            >
              <Maximize />
            </Btn>
          </div>
          <div className="dimensions">
            {w} × {h} px {cursor && '  ·  ' + cursor}
          </div>
        </div>
      </section>
      <aside className={'inspector ' + (panel ? 'open' : '')}>
        <section>
          <div className="row heading">
            Color
            <span className="grow" />
            <Btn
              title="Eyedropper"
              onClick={() => {
                setTool(3)
                toggle(false)
              }}
            >
              <Pipette />
            </Btn>
          </div>
          <div
            className="sv"
            style={{ backgroundColor: rgb(coords[0], 1, 1) }}
            onPointerDown={gradient}
            onPointerMove={gradient}
          >
            <b style={{ left: coords[1] * 100 + '%', top: (1 - coords[2]) * 100 + '%' }} />
          </div>
          <div
            className="hue"
            onPointerDown={(e) => gradient(e, true)}
            onPointerMove={(e) => gradient(e, true)}
          >
            <b style={{ left: coords[0] * 100 + '%' }} />
          </div>
          <div className="row hex">
            <span style={{ background: color }} />
            <input
              aria-label="Hex color"
              key={color}
              defaultValue={color.toUpperCase()}
              onBlur={(e) => {
                const c = e.target.value.replace('#', '')
                if (/^[a-f\d]{6}$/i.test(c)) change('#' + c.toLowerCase())
                else e.target.value = color
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
            <Btn title="Copy hex color" onClick={() => navigator.clipboard.writeText(color)}>
              <Copy />
            </Btn>
          </div>
          <div className="row heading">
            Palette
            <span className="grow" />
            <small>Default</small>
          </div>
          <div className="palette">
            {palette.map((v) => (
              <Btn
                key={v}
                title={'#' + v}
                style={{ background: '#' + v }}
                className={color === '#' + v ? 'chosen' : ''}
                onClick={() => change('#' + v)}
              />
            ))}
          </div>
        </section>
        <section className="layers">
          <div className="heading row">
            Layers
            <span className="grow" />
            <Btn title="Duplicate layer" onClick={() => layerOp('copy')}>
              <Copy />
            </Btn>
            <Btn title="Add layer" onClick={() => layerOp('add')}>
              <Plus />
            </Btn>
          </div>
          {layers
            .map((l, i) => (
              <div
                className={'layer row ' + (index === i ? 'active' : '')}
                key={i}
                onClick={() => select(i)}
                onDoubleClick={() => show('Rename layer')}
              >
                <Btn
                  title={l.hidden ? 'Show layer' : 'Hide layer'}
                  onClick={(e) => {
                    e.stopPropagation()
                    commit(
                      layers.map((a, j) => (j === i ? { ...a, hidden: !a.hidden } : a)),
                      buffers.current,
                    )
                  }}
                >
                  {l.hidden ? <EyeOff /> : <Eye />}
                </Btn>
                <img
                  className="checker"
                  src={l.url}
                  alt=""
                  style={region ? { objectFit: 'contain' } : undefined}
                />
                <span className="truncate">{l.name}</span>
              </div>
            ))
            .reverse()}
        </section>
        <div className="row layerbar">
          <Btn
            title="Move layer up"
            disabled={index === layers.length - 1}
            onClick={() => layerOp('up')}
          >
            <ArrowUp />
          </Btn>
          <Btn title="Move layer down" disabled={!index} onClick={() => layerOp('down')}>
            <ArrowDown />
          </Btn>
          <span className="grow" />
          <Btn title="Delete layer" disabled={layers.length === 1} onClick={() => layerOp('delete')}>
            <Trash2 />
          </Btn>
        </div>
      </aside>
      {modal && (
        <Modal title={modal} close={() => show('')}>
          {modal === 'Resize image' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const data = new FormData(e.currentTarget)
                commit(
                  layers,
                  buffers.current.map((b) => {
                    const c = canvas(Number(data.get('w')), Number(data.get('h'))),
                      ctx = c.getContext('2d')!
                    ctx.imageSmoothingEnabled = false
                    ctx.drawImage(b, 0, 0, c.width, c.height)
                    return c
                  }),
                )
                move([0, 0])
                scale(0)
                show('')
              }}
            >
              <label>
                Width
                <input name="w" type="number" min="1" max="4096" required defaultValue={w} />
              </label>
              <label>
                Height
                <input name="h" type="number" min="1" max="4096" required defaultValue={h} />
              </label>
              <button className="primary">Resize</button>
            </form>
          ) : modal === 'Rename layer' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                commit(
                  layers.map((l, i) =>
                    i === index ? { ...l, name: String(new FormData(e.currentTarget).get('name')) } : l,
                  ),
                  buffers.current,
                )
                show('')
              }}
            >
              <input autoFocus required name="name" defaultValue={layers[index].name} />
              <button className="primary">Rename</button>
            </form>
          ) : null}
        </Modal>
      )}
    </div>
  )
}
