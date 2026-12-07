import { AnimatePresence, motion } from 'framer-motion'
import type { ReactNode } from 'react'
import { IconClose } from './Icons'
import { IconButton } from './Button'

interface Props {
  open: boolean
  onClose: () => void
  title?: string
  children: ReactNode
  /** Full height sheet (exercise tutorial). */
  tall?: boolean
}

/** Bottom sheet. Closes in one tap (the X, or the backdrop). */
export function Sheet({ open, onClose, title, children, tall }: Props) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            type="button"
            aria-label="Close"
            className="fixed inset-0 z-40 bg-black/60"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={`fixed bottom-0 left-1/2 z-50 w-full max-w-[430px] bg-card rounded-t-3xl safe-bottom flex flex-col ${tall ? 'h-[92dvh]' : 'max-h-[88dvh]'}`}
            style={{ x: '-50%' }}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'tween', duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <div className="flex items-center justify-between px-5 pt-4 pb-2 shrink-0">
              <h2 className="display text-2xl">{title}</h2>
              <IconButton label="Close" onClick={onClose} className="bg-card-3">
                <IconClose size={24} />
              </IconButton>
            </div>
            <div className="overflow-y-auto px-5 pb-5 flex-1">{children}</div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
