import { useEffect, useRef, type ReactNode } from 'react'

interface NativeDialogProps {
  open: boolean
  onClose: () => void
  variant?: 'modal' | 'sheet' | 'drawer'
  labelledBy?: string
  ariaLabel?: string
  closeOnBackdrop?: boolean
  className?: string
  children: ReactNode
}

/**
 * Native <dialog> wrapper following Modern Web Guidance:
 * - Uses showModal() for top-layer focus trapping, inert background & Esc handling
 * - Does not add redundant role="dialog" or aria-modal="true"
 * - Implements pointerdown+pointerup rect fallback for browsers lacking closedby
 */
export function NativeDialog({
  open,
  onClose,
  variant = 'modal',
  labelledBy,
  ariaLabel,
  closeOnBackdrop = true,
  className = '',
  children,
}: NativeDialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const pressedOutsideRef = useRef(false)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return

    if (open) {
      if (!dialog.open) {
        dialog.showModal()
      }
    } else if (dialog.open) {
      dialog.returnValue = ''
      dialog.close()
    }
  }, [open])

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return

    const handleClose = () => {
      dialog.returnValue = ''
      onClose()
    }

    const handleCancel = (e: Event) => {
      e.preventDefault()
      onClose()
    }

    dialog.addEventListener('close', handleClose)
    dialog.addEventListener('cancel', handleCancel)
    return () => {
      dialog.removeEventListener('close', handleClose)
      dialog.removeEventListener('cancel', handleCancel)
    }
  }, [onClose])

  const isOutside = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = ref.current
    if (!dialog) return false
    const rect = dialog.getBoundingClientRect()
    return e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDialogElement>) => {
    if (!closeOnBackdrop) return
    pressedOutsideRef.current = isOutside(e)
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLDialogElement>) => {
    if (!closeOnBackdrop) return
    if (pressedOutsideRef.current && isOutside(e)) {
      onClose()
    }
    pressedOutsideRef.current = false
  }

  const hasCustomMaxWidth = /\bmax-w-/.test(className)
  const variantClass =
    variant === 'sheet'
      ? 'dialog-sheet'
      : variant === 'drawer'
        ? 'dialog-drawer'
        : hasCustomMaxWidth
          ? 'dialog-modal'
          : 'dialog-modal w-[calc(100%-1.5rem)] max-w-md sm:w-[calc(100%-2rem)]'

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      {...({ closedby: closeOnBackdrop ? 'any' : 'closerequest' } as Record<string, string>)}
      className={`${variantClass} ${className}`}
    >
      <div className="dialog-panel">{children}</div>
    </dialog>
  )
}
