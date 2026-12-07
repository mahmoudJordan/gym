import { useEffect, useState } from 'react'
import { Sheet } from './Sheet'
import { Button } from './Button'
import { vibrate } from '../lib/device'

interface Props {
  open: boolean
  title: string
  initial: number
  allowDecimal?: boolean
  onClose: () => void
  onSubmit: (value: number) => void
}

/** In-app keypad: a fallback for big jumps, never required to finish a workout. */
export function NumPad({ open, title, initial, allowDecimal = true, onClose, onSubmit }: Props) {
  const [text, setText] = useState('')
  useEffect(() => {
    if (open) setText('')
  }, [open, initial])

  const shown = text === '' ? String(initial) : text
  const press = (k: string) => {
    vibrate(6)
    if (k === '⌫') return setText((t) => t.slice(0, -1))
    if (k === '.' && (!allowDecimal || text.includes('.'))) return
    if (text.length >= 6) return
    setText((t) => t + k)
  }
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', allowDecimal ? '.' : '', '0', '⌫']

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="display text-6xl text-center py-3 tabular-nums min-h-[72px]">{shown}</div>
      <div className="grid grid-cols-3 gap-3">
        {keys.map((k, i) => (
          <button
            key={i}
            type="button"
            disabled={k === ''}
            onClick={() => press(k)}
            className="tap btn-press h-16 rounded-2xl bg-card-2 display text-3xl disabled:opacity-0"
          >
            {k}
          </button>
        ))}
      </div>
      <Button
        variant="primary"
        size="lg"
        full
        className="mt-4"
        onClick={() => {
          const v = parseFloat(shown)
          if (!Number.isNaN(v) && v >= 0) onSubmit(v)
          onClose()
        }}
      >
        Set
      </Button>
    </Sheet>
  )
}
