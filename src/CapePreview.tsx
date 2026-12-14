import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { RotateCcw, PersonStanding, X, Grid2X2 } from 'lucide-react'
import { faces, rect, sides, type Face } from './cape'
import { Btn } from './ui'

type Pose = [number, number]
const poses: Record<Face, Pose> = {
  Outside: [-12, -22],
  Inside: [-12, 158],
  Left: [-9, 78],
  Right: [-9, -78],
  Top: [-72, -10],
  Bottom: [72, -10],
  'Full texture': [-12, -22],
}

export function paintPreview(root: HTMLElement | null, image: HTMLCanvasElement) {
  if (!root) return
  root.querySelectorAll('canvas[data-face]').forEach((node) => {
    const c = node as HTMLCanvasElement
    const r = rect(c.dataset.face as Face, image.width / 64)
    c.width = r[2]
    c.height = r[3]
    c.getContext('2d')!.drawImage(image, ...r, 0, 0, c.width, c.height)
  })
}

function Block({
  x,
  y,
  z,
  w,
  h,
  d,
  part,
}: {
  x: number
  y: number
  z: number
  w: number
  h: number
  d: number
  part?: string
}) {
  return (
    <div
      className={'solid ' + (part || 'cloth')}
      style={
        {
          '--w': w,
          '--h': h,
          '--d': d,
          '--x': x,
          '--y': y,
          '--z': z,
        } as CSSProperties
      }
    >
      {sides.map((side) => (
        <div className={'plane ' + side} key={side}>
          {!part && <canvas className="checker" data-face={side} />}
        </div>
      ))}
    </div>
  )
}

export function CapePreview({
  root,
  face,
  choose,
  close,
  scale,
  open,
}: {
  root: RefObject<HTMLElement | null>
  face: Face
  choose: (f: Face) => void
  close: () => void
  scale: number
  open: boolean
}) {
  const [model, setModel] = useState(false)
  const [pose, rotate] = useState(poses[face])
  const drag = useRef<Pose | null>(null)
  useEffect(() => {
    rotate(poses[face])
    if (face === 'Inside') setModel(false)
  }, [face])
  return (
    <aside ref={root} className={'capePreview' + (open ? ' visible' : '')}>
      <div className="row previewTitle">
        <strong>3D preview</strong>
        <span className="grow" />
        <Btn title="Reset view" onClick={() => rotate(poses[face])}>
          <RotateCcw />
        </Btn>
        <Btn className="hidePreview" title="Close preview" onClick={close}>
          <X />
        </Btn>
      </div>
      <div
        className="stage"
        aria-label="Rotate cape preview"
        role="group"
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = [pose[0] + e.clientY * 0.8, pose[1] - e.clientX * 0.8]
        }}
        onPointerMove={(e) => {
          if (!drag.current) return
          rotate([
            Math.max(-90, Math.min(90, drag.current[0] - e.clientY * 0.8)),
            drag.current[1] + e.clientX * 0.8,
          ])
        }}
        onLostPointerCapture={() => {
          drag.current = null
        }}
        onKeyDown={(e) => {
          if (!e.key.startsWith('Arrow')) return
          e.preventDefault()
          rotate([
            Math.max(
              -90,
              Math.min(90, pose[0] + (e.key === 'ArrowUp' ? 10 : e.key === 'ArrowDown' ? -10 : 0)),
            ),
            pose[1] + (e.key === 'ArrowRight' ? 10 : e.key === 'ArrowLeft' ? -10 : 0),
          ])
        }}
      >
        <div
          className={'turntable' + (model ? ' dressed' : '')}
          style={{ transform: 'rotateX(' + pose[0] + 'deg) rotateY(' + pose[1] + 'deg)' }}
        >
          {model && (
            <>
              <Block x={0} y={-12} z={0} w={8} h={8} d={8} part="head" />
              <Block x={0} y={-2} z={0} w={8} h={12} d={4} part="body" />
              {[-1, 1].map((side) => (
                <Block key={side} x={side * 6} y={-2} z={0} w={4} h={12} d={4} part="arm" />
              ))}
              {[-1, 1].map((side) => (
                <Block key={side} x={side * 2} y={10} z={0} w={3.96} h={12} d={4} part="leg" />
              ))}
            </>
          )}
          <div className="hanger">
            <Block x={0} y={0} z={0} w={10} h={16} d={1} />
          </div>
        </div>
      </div>
      <div className="row modelToggle">
        <small>Drag to turn</small>
        <Btn
          title="Show mannequin"
          className={model ? 'on' : ''}
          aria-pressed={model}
          onClick={() => setModel(!model)}
        >
          <PersonStanding />
          Model
        </Btn>
      </div>
      <div className="faceList">
        {faces.map((f) => {
          const [, , w, h] = rect(f, scale)
          return (
            <Btn
              key={f}
              title={'Edit ' + f.toLowerCase()}
              aria-pressed={f === face}
              className={f === face ? 'on' : ''}
              onClick={() => {
                choose(f)
                close()
              }}
            >
              <span className="mini">
                {f === 'Full texture' ? <Grid2X2 /> : <canvas className="checker" data-face={f} />}
              </span>
              {f}
              <span className="grow" />
              <small>
                {w} × {h}
              </small>
            </Btn>
          )
        })}
      </div>
    </aside>
  )
}
