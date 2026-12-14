import { X } from 'lucide-react'
import type { ReactNode, ButtonHTMLAttributes } from 'react'
export function Btn({ title, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" title={title} aria-label={title} {...props}>
      {children}
    </button>
  )
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  return (
    <div
      className="veil"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section role="dialog" aria-label={title} className="modal">
        <div className="row">
          <h2>{title}</h2>
          <span className="grow" />
          <Btn title="Close dialog" onClick={close}>
            <X />
          </Btn>
        </div>
        {children}
      </section>
    </div>
  )
}
export const isInput = (e: KeyboardEvent) =>
  e.target instanceof HTMLElement &&
  (e.target.isContentEditable || !!e.target.closest('input,textarea,select'))
