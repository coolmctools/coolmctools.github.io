import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  angles,
  axes,
  defaultUV,
  extent,
  pivot,
  pose,
  resize,
  setPivot,
  shift,
  sides,
  turn,
  world,
  type Mode,
  type Axis,
} from './geometry'
import { textureId } from './exchange'

function renderCube(
  e: any,
  images: Record<string, string>,
  model: any,
  maps: Map<string, T.Texture>,
  selected: boolean,
) {
  const geo = new T.BoxGeometry()
  const mats = sides.map((dir, j) => {
    const face = e.faces?.[dir]
    const url = images[textureId(model, face?.texture)]
    if (url && !maps.has(url)) {
      const tex = new T.TextureLoader().load(url)
      tex.magFilter = tex.minFilter = T.NearestFilter
      tex.colorSpace = T.SRGBColorSpace
      tex.wrapS = tex.wrapT = T.RepeatWrapping
      maps.set(url, tex)
    }
    const [u, v, x, y] = face?.uv || defaultUV(e, dir)
    const corners = [
      [u, v],
      [x, v],
      [x, y],
      [u, y],
    ]
    for (let k = 0; k < 4; k++) {
      const pt = corners[([0, 1, 3, 2][k] + 4 - Math.round((face?.rotation || 0) / 90)) % 4] || [0, 0]
      geo.attributes.uv.setXY(j * 4 + k, pt[0] / 16, 1 - pt[1] / 16)
    }
    return new T.MeshLambertMaterial({
      map: maps.get(url) || null,
      color: url ? 0xffffff : 0xb5c5db,
      alphaTest: 0.4,
      visible: !!face,
    })
  })
  const mesh = new T.Mesh(geo, mats)
  pose(mesh, e)
  if (selected)
    mesh.add(new T.LineSegments(new T.EdgesGeometry(geo), new T.LineBasicMaterial({ color: 0x93ffaf })))
  return mesh
}

type Props = {
  model: any
  images: Record<string, string>
  version: number
  index: number
  mode: Mode
  step: number
  degrees: number
  local: boolean
  pick: (index: number, side?: string) => void
  change: (e: any) => void
}

export default function Viewport(props: Props) {
  const { model, images, index, mode, step, degrees, local, version } = props
  const cache = useRef(new Map<string, T.Texture>())
  const latest = useRef(props)
  latest.current = props
  const ref = useRef<HTMLDivElement>(null),
    [fail, setFail] = useState(false)
  const stage = useRef<{
    scene: T.Scene
    cam: T.PerspectiveCamera
    mover: TransformControls
    elem: HTMLCanvasElement
  } | null>(null)
  const [tip, hint] = useState('')
  useEffect(() => {
    const el = ref.current!
    let renderer: T.WebGLRenderer
    try {
      renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      setFail(true)
      return
    }
    const scene = new T.Scene(),
      cam = new T.PerspectiveCamera(40, 1, 0.1, 1000),
      elem = renderer.domElement
    el.appendChild(elem)
    cam.position.set(36, 31, 48)
    const mover = new TransformControls(cam, elem),
      controls = new OrbitControls(cam, elem)
    stage.current = { scene, cam, mover, elem }
    controls.target.set(8, 8, 8)
    controls.update()
    mover.setSize(0.86)
    mover.showE = false
    mover.showXYZE = false
    mover.addEventListener('dragging-changed', (e) => {
      controls.enabled = !e.value
    })
    const grid = new T.GridHelper(80, 40, 0x636570, 0x383a42)
    grid.position.set(8, -0.05, 8)
    const light = new T.DirectionalLight(0xffffff, 2.2)
    light.position.set(4, 10, 7)
    scene.add(mover.getHelper(), grid, new T.AmbientLight(0xffffff, 1.35), light)
    const obs = new ResizeObserver(() => {
      const w = el.clientWidth,
        h = el.clientHeight
      if (!w || !h) return
      renderer.setPixelRatio(Math.min(2, devicePixelRatio))
      renderer.setSize(w, h)
      cam.aspect = w / h
      cam.updateProjectionMatrix()
    })
    obs.observe(el)
    renderer.setAnimationLoop(() => renderer.render(scene, cam))
    return () => {
      cache.current.forEach((t) => t.dispose())
      cache.current.clear()
      renderer.setAnimationLoop(null)
      obs.disconnect()
      mover.detach()
      mover.dispose()
      controls.dispose()
      grid.dispose()
      scene.clear()
      renderer.dispose()
      elem.remove()
      stage.current = null
    }
  }, [])
  useEffect(() => {
    if (!stage.current) return
    const { cam, scene, mover, elem } = stage.current
    const maps = cache.current
    const group = new T.Group(),
      handle = new T.Object3D()
    scene.add(group, handle)
    const meshes: T.Mesh[] = model.elements.map((e: any, i: number) => {
      const mesh = renderCube(e, images, model, maps, i === index)
      mesh.userData.index = i
      group.add(mesh)
      return mesh
    })
    const original = model.elements[index],
      mesh = meshes[index]
    let start = [0, 0],
      editing = false,
      changed: any = null
    const source = new T.Vector3()
    const verts: { point: T.Vector3; i: number }[] = []
    let anchor: T.Vector3 | null = null
    hint('')
    if (mesh && mode !== 'Snap') {
      handle.position.copy(mode === 'Pivot' || mode === 'Rotate' ? pivot(original) : mesh.position)
      if (mode === 'Resize' || (mode === 'Move' && local)) handle.quaternion.copy(mesh.quaternion)
      mover.setSpace(mode === 'Resize' || (local && mode === 'Move') ? 'local' : 'world')
      mover.setMode(mode === 'Rotate' ? 'rotate' : mode === 'Resize' ? 'scale' : 'translate')
      mover.setRotationSnap(T.MathUtils.degToRad(version < 63 ? 22.5 : degrees))
      mover.attach(handle)
    }
    if (mode === 'Snap') {
      hint('Click a source corner, then a target corner')
      model.elements.forEach((e: any, i: number) => {
        for (let k = 0; k < 8; k++) {
          const v = new T.Vector3(...axes.map((_, j) => (k & (1 << j) ? e.to[j] : e.from[j])))
          verts.push({ i, point: world(e, v) })
        }
      })
      const dots = new T.Points(
        new T.BufferGeometry().setFromPoints(verts.map((v) => v.point)),
        new T.PointsMaterial({ color: 0x86efa8, size: 8, sizeAttenuation: false, depthTest: false }),
      )
      dots.renderOrder = 5
      group.add(dots)
    }
    function onStart() {
      editing = true
      source.copy(handle.position)
    }
    function onChange() {
      if (!editing) return
      const next = structuredClone(original),
        snap = (n: number) => (step ? Math.round(n / step) * step : n)
      if (mode === 'Rotate') {
        const axis = mover.axis?.toLowerCase() as Axis
        if (!axes.includes(axis)) return
        const delta = T.MathUtils.radToDeg(
          (mover as TransformControls & { rotationAngle: number }).rotationAngle,
        )
        turn(next, axis, angles(original)[axes.indexOf(axis)] + delta, version)
      } else if (mode === 'Resize') {
        const size = extent(original).multiply(handle.scale)
        for (const a of axes)
          size[a] =
            handle.scale[a] === 1 ? extent(original)[a] : Math.max(step || 0.01, snap(Math.abs(size[a])))
        resize(next, size)
      } else {
        const delta = handle.position.clone().sub(source)
        if (local && mode === 'Move') delta.applyQuaternion(mesh.quaternion.clone().invert())
        for (const a of axes) delta[a] = snap(delta[a])
        if (local && mode === 'Move') delta.applyQuaternion(mesh.quaternion)
        if (mode === 'Pivot') setPivot(next, source.clone().add(delta))
        else shift(next, delta)
      }
      changed = next
      pose(mesh, next)
    }
    function onEnd() {
      if (changed) latest.current.change(changed)
      changed = null
    }
    mover.addEventListener('mouseDown', onStart)
    mover.addEventListener('objectChange', onChange)
    mover.addEventListener('mouseUp', onEnd)
    elem.onpointerdown = (e) => {
      start = [e.clientX, e.clientY]
    }
    elem.onpointerup = (e) => {
      if (editing) {
        editing = false
        return
      }
      if (e.button !== 0 || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 4) return
      const r = elem.getBoundingClientRect(),
        x = e.clientX - r.left,
        y = e.clientY - r.top
      if (mode === 'Snap') {
        let found: (typeof verts)[number] | undefined,
          dist = 18
        for (const vertex of verts) {
          const p = vertex.point.clone().project(cam)
          const d = Math.hypot(((p.x + 1) * r.width) / 2 - x, ((1 - p.y) * r.height) / 2 - y)
          if (d < dist) {
            dist = d
            found = vertex
          }
        }
        if (!found) return
        if (!anchor) {
          if (found.i !== index) {
            hint('Choose a corner of the selected cube first')
            return
          }
          anchor = found.point
          hint('Click a target corner')
        } else {
          const next = structuredClone(original)
          shift(next, found.point.clone().sub(anchor))
          anchor = null
          latest.current.change(next)
        }
        return
      }
      const ray = new T.Raycaster()
      ray.setFromCamera(new T.Vector2((x * 2) / r.width - 1, 1 - (y * 2) / r.height), cam)
      const hit = ray
        .intersectObjects(meshes, false)
        .find((h) => !!model.elements[h.object.userData.index].faces?.[sides[h.face!.materialIndex]])
      if (hit) latest.current.pick(hit.object.userData.index, sides[hit.face!.materialIndex])
    }
    return () => {
      mover.removeEventListener('mouseDown', onStart)
      mover.removeEventListener('objectChange', onChange)
      mover.removeEventListener('mouseUp', onEnd)
      mover.detach()
      elem.onpointerdown = null
      elem.onpointerup = null
      group.traverse((m: any) => {
        m.geometry?.dispose()
        if (m.material) for (const a of [m.material].flat()) a.dispose()
      })
      scene.remove(group, handle)
    }
  }, [model, index, mode, local, step, degrees, version])
  return (
    <div className="scene" ref={ref}>
      {fail && <p>WebGL unavailable. Use the numeric controls.</p>}
      {tip && <span className="snapTip">{tip}</span>}
    </div>
  )
}
