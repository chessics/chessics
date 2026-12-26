'use client'

import { forwardRef, useId, type ReactNode } from 'react'

export function Group({ title, children }: { title?: string; children: ReactNode }) {
  const id = useId()
  return (
    <section className="set-group" aria-labelledby={title ? id : undefined}>
      {title && <h4 id={id}>{title}</h4>}
      <div className="set-group-rows">{children}</div>
    </section>
  )
}

export function Row({ id, label, hint, wide = false, children }: { id: string; label: string; hint?: ReactNode; wide?: boolean; children?: ReactNode }) {
  return (
    <div className="set-row" data-setting={id} data-wide={wide || undefined}>
      <div className="set-row-words">
        <p className="set-label">{label}</p>
        {hint && <p className="set-hint">{hint}</p>}
      </div>
      {children}
    </div>
  )
}

export function SwitchRow({
  id, label, hint, checked, disabled = false, onChange, children,
}: {
  id: string
  label: string
  hint?: ReactNode
  checked: boolean
  disabled?: boolean
  onChange: (on: boolean) => void
  children?: ReactNode
}) {
  const hintId = useId()
  return (
    <div className="set-row set-row-switch" data-setting={id} data-disabled={disabled || undefined}>
      <label>
        <span className="set-row-words">
          <span className="set-label">{label}</span>
          {hint && <span className="set-hint" id={hintId} aria-hidden>{hint}</span>}
        </span>
        <input
          type="checkbox"
          role="switch"
          className="set-switch"
          checked={checked}
          disabled={disabled}
          aria-label={label}
          aria-describedby={hint ? hintId : undefined}
          onChange={(e) => onChange(e.target.checked)}
        />
      </label>
      {children}
    </div>
  )
}

export interface Option<V extends string> {
  value: V
  label: string
}

export function SegmentsRow<V extends string>({
  id, label, hint, value, options, disabled = false, onChange, children,
}: {
  id: string
  label: string
  hint?: ReactNode
  disabled?: boolean
  value: V
  options: readonly Option<V>[]
  onChange: (value: V) => void
  children?: ReactNode
}) {
  const name = useId()
  const hintId = useId()
  return (
    <div className="set-row" data-setting={id} data-disabled={disabled || undefined}>
      <div className="set-row-words">
        <p className="set-label" id={`${name}label`}>{label}</p>
        {hint && <p className="set-hint" id={hintId}>{hint}</p>}
      </div>
      <div className="set-row-side">
        <div role="radiogroup" className="set-segments" aria-labelledby={`${name}label`} aria-describedby={hint ? hintId : undefined}>
          {options.map((o) => (
            <label key={o.value}>
              <input type="radio" name={name} value={o.value} checked={o.value === value} disabled={disabled} onChange={() => onChange(o.value)} />
              <span>{o.label}</span>
            </label>
          ))}
        </div>
        {children}
      </div>
    </div>
  )
}

export function TilesRow<V extends string>({
  id, label, hint, kind, value, options, picture, onChange,
}: {
  id: string
  label: string
  hint?: ReactNode
  kind: string
  value: V
  options: readonly Option<V>[]
  picture: (value: V) => ReactNode
  onChange: (value: V) => void
}) {
  const name = useId()
  return (
    <div className="set-row" data-setting={id} data-wide>
      <div className="set-row-words">
        <p className="set-label" id={`${name}label`}>{label}</p>
        {hint && <p className="set-hint">{hint}</p>}
      </div>
      <div role="radiogroup" className="set-tiles" data-kind={kind} aria-labelledby={`${name}label`}>
        {options.map((o) => (
          <label key={o.value} className="set-tile">
            <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} />
            <span className="set-tile-picture" aria-hidden>{picture(o.value)}</span>
            <span className="set-tile-name">{o.label}</span>
          </label>
        ))}
      </div>
    </div>
  )
}

export const Button = forwardRef<HTMLButtonElement, { tone?: 'main' | 'danger' | 'quiet'; busy?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>>(
  function Button({ tone, busy = false, children, onClick, ...rest }, ref) {
    return (
      <button
        type="button"
        {...rest}
        ref={ref}
        className="set-button"
        data-tone={tone}
        aria-disabled={busy || undefined}
        onClick={(e) => { if (busy) e.preventDefault(); else onClick?.(e) }}
      >
        {children}
      </button>
    )
  },
)

export interface Said {
  tone: 'ok' | 'error'
  text: string
}

export function Say({ said, id }: { said: Said | null; id?: string }) {
  return (
    <p className="set-say" id={id} role="status" data-tone={said?.tone}>
      {said?.text ?? ''}
    </p>
  )
}
