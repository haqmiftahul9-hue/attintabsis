import { flushSync } from 'react-dom'

type DocumentWithViewTransition = Document & {
  startViewTransition?: (callback: () => void) => { finished: Promise<void> }
}

/**
 * Progressive-enhancement wrapper around document.startViewTransition()
 * following Modern Web Guidance:
 * - Respects prefers-reduced-motion: reduce
 * - Falls back cleanly when View Transitions API is unavailable
 * - Uses flushSync so React commits synchronously inside the snapshot callback
 */
export function runWithViewTransition(update: () => void, onFinished?: () => void): void {
  if (typeof document === 'undefined') {
    update()
    onFinished?.()
    return
  }

  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const doc = document as DocumentWithViewTransition

  if (prefersReduced || typeof doc.startViewTransition !== 'function') {
    update()
    onFinished?.()
    return
  }

  const transition = doc.startViewTransition(() => {
    flushSync(() => {
      update()
    })
  })

  if (onFinished) {
    transition.finished.finally(onFinished)
  }
}
