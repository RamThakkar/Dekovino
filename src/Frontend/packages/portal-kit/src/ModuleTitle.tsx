import type { ComponentType, ReactNode } from 'react'

export function ModuleTitle({ children, Icon, onBack, label = 'Back to dashboard' }: {
  children: ReactNode
  Icon: ComponentType<{ name: string; size?: number }>
  onBack?: () => void
  label?: string
}) {
  return <div className="module-title-row">
    {onBack && <button type="button" className="module-back-button" onClick={onBack} aria-label={label} title={label}><Icon name="ArrowLeft" size={22} /></button>}
    <h1>{children}</h1>
  </div>
}
