import { useEffect, type ReactNode } from 'react'
import { useUi } from '../ui'

interface Props {
  title: string
  width?: number
  onClose(): void
  children: ReactNode
  /** Buttons at the bottom, before Close. */
  actions?: ReactNode
}

export function Modal({ title, width = 560, onClose, children, actions }: Props) {
  const { t } = useUi()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal" style={{ width: `min(${width}px, 100%)` }}>
        <div className="modalhead">
          <h1>{title}</h1>
        </div>
        {children}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          {actions}
          <button className="btn" onClick={onClose}>
            {t('close')}
          </button>
        </div>
      </div>
    </div>
  )
}
