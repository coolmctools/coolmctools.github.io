import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Plus, Copy, Trash2, RotateCcw, Download, Box, Plug, Undo2, Redo2 } from 'lucide-react'
import { cube } from './art'
import { base, bytes, json, saveAs, type FileMap } from './pack'
import { Btn, Modal } from './ui'
function Preview({
  model,
  images,
  index,
  pick,
  translate,
}: {
  translate: (delta: number[]) => void
  model: any
  images: Record<string, string>
  index: number
  pick: (n: number) => void
}) {
  const gizmo = useRef<TransformControls | null>(null),
    onMove = useRef(translate)
  onMove.current = translate
  const ref = useRef<HTMLDivElement>(null),
    camera = useRef(new THREE.PerspectiveCamera(40, 1, 0.1, 1000)),
    [fail, setFail] = useState(false)
  const scene = useRef(new THREE.Scene()).current,
    group = useRef(new THREE.Group()).current
  useEffect(() => {
    const el = ref.current!,
      cam = camera.current
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      setFail(true)
      return
    }
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    el.appendChild(renderer.domElement)
    cam.position.set(36, 31, 48)
    const controls = new OrbitControls(cam, renderer.domElement)
    controls.target.set(8, 8, 8)
    controls.update()
    const mover = new TransformControls(cam, renderer.domElement)
    gizmo.current = mover
    mover.setSize(0.86)
    mover.setTranslationSnap(1)
    scene.add(mover.getHelper())
    const original = new THREE.Vector3()
    mover.addEventListener('mouseDown', () => {
      original.copy(mover.object!.position)
      controls.enabled = false
    })
    mover.addEventListener('mouseUp', () => {
      controls.enabled = true
      const delta = mover.object!.position.clone().sub(original)
      if (delta.lengthSq() > 0) onMove.current(delta.toArray())
    })
    const grid = new THREE.GridHelper(80, 40, 0x636570, 0x383a42)
    grid.position.set(8, -0.05, 8)
    const light = new THREE.DirectionalLight(0xffffff, 2.2)
    light.position.set(4, 10, 7)
    scene.add(group, grid, new THREE.AmbientLight(0xffffff, 1.35), light)
    const obs = new ResizeObserver(() => {
      const w = el.clientWidth,
        h = el.clientHeight
      renderer.setSize(w, h)
      cam.aspect = w / h
      cam.updateProjectionMatrix()
    })
    obs.observe(el)
    renderer.setAnimationLoop(() => renderer.render(scene, cam))
    let start = [0, 0]
    renderer.domElement.onpointerdown = (e) => {
      start = [e.clientX, e.clientY]
    }
    renderer.domElement.onpointerup = (e) => {
      if (mover.axis || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 3) return
      const ray = new THREE.Raycaster(),
        r = el.getBoundingClientRect()
      ray.setFromCamera(
        new THREE.Vector2(
          ((e.clientX - r.left) * 2) / r.width - 1,
          1 - ((e.clientY - r.top) * 2) / r.height,
        ),
        cam,
      )
      const hit = ray.intersectObjects(group.children, false)[0]
      if (hit) pick(hit.object.userData.index)
    }
    return () => {
      renderer.setAnimationLoop(null)
      obs.disconnect()
      mover.detach()
      mover.dispose()
      controls.dispose()
      grid.dispose()
      scene.clear()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [])
  useEffect(() => {
    const loader = new THREE.TextureLoader(),
      maps = new Map<string, THREE.Texture>()
    model.elements.forEach((elem: any, i: number) => {
      const { from, to } = elem,
        geo = new THREE.BoxGeometry(...to.map((n: number, j: number) => Math.max(0.001, n - from[j])))
      const mats = ['east', 'west', 'up', 'down', 'south', 'north'].map((face, j) => {
        const side = elem.faces?.[face]
        let key = side?.texture || ''
        for (let n = 0; n < 12 && key.startsWith('#'); n++)
          key = String(model.textures?.[key.slice(1)] || '')
        const url = images[key.includes(':') ? key : 'minecraft:' + key]
        if (url && !maps.has(url)) {
          const tex = loader.load(url)
          tex.magFilter = tex.minFilter = THREE.NearestFilter
          tex.colorSpace = THREE.SRGBColorSpace
          maps.set(url, tex)
        }
        const uv = geo.attributes.uv,
          [u, v, x, y] = side?.uv || [0, 0, 16, 16]
        const corners = [
          [u, v],
          [x, v],
          [x, y],
          [u, y],
        ]
        for (let k = 0; k < 4; k++) {
          const pt = corners[([0, 1, 3, 2][k] + 4 - Math.round((side?.rotation || 0) / 90)) % 4] || [
            0, 0,
          ]
          uv.setXY(j * 4 + k, pt[0] / 16, 1 - pt[1] / 16)
        }
        return new THREE.MeshLambertMaterial({
          map: maps.get(url) || null,
          color: url ? 0xffffff : 0xb5c5db,
          alphaTest: 0.4,
          visible: !!side,
        })
      })
      const mesh = new THREE.Mesh(geo, mats)
      mesh.userData.index = i
      mesh.position.set(
        ...(from.map((n: number, j: number) => (n + to[j]) / 2) as [number, number, number]),
      )
      if (elem.rotation?.axis && Array.isArray(elem.rotation.origin)) {
        const origin = new THREE.Vector3(...elem.rotation.origin),
          axis = new THREE.Vector3(
            Number(elem.rotation.axis === 'x'),
            Number(elem.rotation.axis === 'y'),
            Number(elem.rotation.axis === 'z'),
          )
        mesh.rotateOnAxis(axis, THREE.MathUtils.degToRad(elem.rotation.angle))
        mesh.position.sub(origin).applyQuaternion(mesh.quaternion).add(origin)
      }
      if (i === index)
        mesh.add(
          new THREE.LineSegments(
            new THREE.EdgesGeometry(geo),
            new THREE.LineBasicMaterial({ color: 0x93ffaf }),
          ),
        )
      group.add(mesh)
      if (i === index) gizmo.current?.attach(mesh)
    })
    return () => {
      gizmo.current?.detach()
      group.traverse((m: any) => {
        m.geometry?.dispose()
        if (m.material) for (const a of [m.material].flat()) a.dispose()
      })
      maps.forEach((t) => t.dispose())
      group.clear()
    }
  }, [model, index])
  return (
    <div className="scene" ref={ref}>
      {fail && <p>WebGL is unavailable. Use the element controls or edit JSON.</p>}
    </div>
  )
}
export default function Model({
  files,
  path,
  update,
}: {
  files: FileMap
  path: string
  update: (s: string) => void
}) {
  const [index, pick] = useState(0),
    [reset, refresh] = useState(0),
    [info, show] = useState(false)
  const [face, faceSelect] = useState('all')
  const prev = useRef<string[]>([]),
    next = useRef<string[]>([])
  const images: Record<string, string> = {}
  for (const [key, a] of Object.entries(files))
    if (a.url && key.includes('/textures/'))
      images[key.replace(/^assets\/(.*?)\/textures\//, '$1:').replace(/\.png$/, '')] = a.url
  let model: any
  const raw = files[path].text!
  try {
    model = JSON.parse(raw)
    model.elements ??= []
    if (
      (model.textures && typeof model.textures !== 'object') ||
      !model.elements.every(
        (e: any) =>
          [e.from, e.to].every((a) => a?.length === 3 && a.every(Number.isFinite)) &&
          (!e.name || typeof e.name === 'string') &&
          Object.values(e.faces || {}).every(
            (f: any) => typeof f.texture === 'string' && (!f.uv || Array.isArray(f.uv)),
          ),
      )
    )
      throw Error()
  } catch {
    return (
      <p className="pad">
        Check the model in the JSON editor. Each cuboid needs three coordinates in both from and to.
      </p>
    )
  }
  const els = model.elements,
    el = els[index]
  function apply() {
    prev.current.push(raw)
    next.current = []
    update(json(model))
  }
  const imageKeys = Object.keys(images)
  function assign(element: any, id: string, target = 'all') {
    model.textures ??= {}
    let key = Object.keys(model.textures).find((k) => model.textures[k] === id)
    if (!key) {
      key = 'texture' + Object.keys(model.textures).length
      while (key in model.textures) key += '_'
      model.textures[key] = id
    }
    element.faces ??= cube('#' + key).faces
    if (target === 'all') for (const f of Object.values(element.faces) as any[]) f.texture = '#' + key
    else element.faces[target] = { uv: [0, 0, 16, 16], ...element.faces[target], texture: '#' + key }
    model.textures.particle ??= '#' + key
  }
  return (
    <div className="model">
      <div className="center">
        <div className="toolbar row">
          <Btn
            title="Undo model edit"
            disabled={!prev.current.length}
            onClick={() => {
              next.current.push(raw)
              update(prev.current.pop()!)
              pick(0)
            }}
          >
            <Undo2 />
          </Btn>
          <Btn
            title="Redo model edit"
            disabled={!next.current.length}
            onClick={() => {
              prev.current.push(raw)
              update(next.current.pop()!)
              pick(0)
            }}
          >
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
        <Preview
          key={reset}
          model={model}
          images={images}
          index={index}
          pick={pick}
          translate={(delta) => {
            for (const field of [el.from, el.to, el.rotation?.origin])
              if (Array.isArray(field)) delta.forEach((d, i) => (field[i] += d))
            apply()
          }}
        />
        <p className="hint">Drag arrows to move · Drag background to orbit · Scroll to zoom</p>
      </div>
      <aside className="inspector pad">
        <h3>Elements</h3>
        <div className="row">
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
              pick(els.length)
              els.push(a)
              apply()
            }}
          >
            <Plus />
            Cube
          </Btn>
          <Btn
            title="Duplicate cube"
            disabled={!el}
            onClick={() => {
              pick(els.length)
              els.push(structuredClone(el))
              apply()
            }}
          >
            <Copy />
          </Btn>
          <Btn
            title="Delete cube"
            disabled={!el}
            onClick={() => {
              els.splice(index, 1)
              pick(0)
              apply()
            }}
          >
            <Trash2 />
          </Btn>
        </div>
        {!els.length && (
          <p>
            {model.parent ? 'Parent geometry is inherited in game. ' : ''}Add a cube to start modeling.
          </p>
        )}
        {els.map((e: any, n: number) => (
          <Btn key={n} className={'element ' + (index === n ? 'active' : '')} onClick={() => pick(n)}>
            <Box />
            {e.name || 'Cube ' + (n + 1)}
          </Btn>
        ))}
        {el && (
          <>
            <hr />
            {['from', 'to'].map((f) => (
              <label key={f}>
                {f === 'from' ? 'From' : 'To'} · X, Y, Z
                <div className="row">
                  {el[f].map((n: number, j: number) => (
                    <input
                      key={j + '_' + index + '_' + reset}
                      aria-label={f + ' ' + 'xyz'[j]}
                      type="number"
                      min={-16}
                      max={32}
                      step="any"
                      value={n}
                      onChange={(e) => {
                        el[f][j] = Number(e.target.value)
                        apply()
                      }}
                    />
                  ))}
                </div>
              </label>
            ))}
            <label>
              Rotation
              <div className="row">
                <select
                  aria-label="Rotation axis"
                  value={el.rotation?.axis || 'y'}
                  onChange={(e) => {
                    el.rotation = { origin: [8, 8, 8], angle: 0, ...el.rotation, axis: e.target.value }
                    apply()
                  }}
                >
                  {['x', 'y', 'z'].map((v) => (
                    <option value={v} key={v}>
                      {v.toUpperCase()}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Rotation angle"
                  value={el.rotation?.angle || 0}
                  onChange={(e) => {
                    el.rotation = {
                      origin: el.from.map((n: number, j: number) => (n + el.to[j]) / 2),
                      axis: 'y',
                      ...el.rotation,
                      angle: Number(e.target.value),
                    }
                    apply()
                  }}
                >
                  {[-45, -22.5, 0, 22.5, 45].map((v) => (
                    <option key={v} value={v}>
                      {v}°
                    </option>
                  ))}
                </select>
              </div>
            </label>
            <label>
              Texture
              <select aria-label="Face" value={face} onChange={(e) => faceSelect(e.target.value)}>
                <option value="all">All faces</option>
                {['up', 'down', 'north', 'south', 'east', 'west'].map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
              <select
                aria-label="Assign texture"
                value=""
                onChange={(e) => {
                  assign(el, e.target.value, face)
                  apply()
                }}
              >
                <option value="" disabled>
                  Assign texture…
                </option>
                {imageKeys.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <small>Use JSON for per-face UVs. Missing textures appear gray.</small>
          </>
        )}
      </aside>
      {info && (
        <Modal title="Blockbench" close={() => show(false)}>
          <p>
            In Blockbench, open Plugins and choose Load Plugin from File. Select the downloaded script.
          </p>
          <p>
            Download the model JSON here and choose File → Import from CoolMCTools in Blockbench. Use
            File → Export to CoolMCTools to bring your changes back via Import in this editor.
          </p>
          <a className="primary" href="/coolmctools.js" download>
            <Download />
            Download plugin
          </a>
        </Modal>
      )}
    </div>
  )
}
