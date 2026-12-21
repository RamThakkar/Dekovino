import { useEffect, useRef, type ComponentType, type ReactNode } from 'react'
import './account-menu.css'

const previewNote = 'Changes are saved in this browser. Notifications, authentication and fulfilment actions are demonstrations; no live messages, payments or deliveries are created.'

export function AccountMenu({ name, role, Icon, onSignOut, onResetPassword, onChangePassword, note = previewNote }: {
  name: string
  role: string
  Icon: ComponentType<{ name: string; size?: number }>
  onSignOut: () => void
  onResetPassword?: () => void
  /** Shows "Change password" (the signed-in person picks a new password). */
  onChangePassword?: () => void
  /** "About this preview" text; null hides it (apps wired to the API). */
  note?: ReactNode
}) {
  const root = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const closeOutside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) root.current?.removeAttribute('open') }
    const closeRoute = () => root.current?.removeAttribute('open')
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape' && root.current?.open) { root.current.open = false; root.current.querySelector('summary')?.focus() } }
    document.addEventListener('pointerdown', closeOutside); document.addEventListener('keydown', escape); addEventListener('hashchange', closeRoute)
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', escape); removeEventListener('hashchange', closeRoute) }
  }, [])
  return <details className="account-menu" ref={root}>
    <summary aria-label="Account menu" title="Account"><Icon name="UserRound" size={20} /></summary>
    <div className="account-menu-panel">
      <div className="account-menu-identity"><span><Icon name="UserRound" size={20} /></span><div><strong>{name}</strong><small>{role}</small></div></div>
      {note !== null && <details className="account-preview-info"><summary>About this preview</summary><p>{note}</p></details>}
      {onChangePassword && <button type="button" className="account-signout" onClick={() => { root.current?.removeAttribute('open'); onChangePassword() }}><Icon name="KeyRound" size={18} /><span>Change password</span></button>}
      {onResetPassword && <button type="button" className="account-signout" onClick={() => {root.current?.removeAttribute("open");onResetPassword()}}><Icon name="KeyRound" size={18}/><span>Reset password</span></button>}
      <button type="button" className="account-signout" onClick={() => { root.current?.removeAttribute('open'); onSignOut() }}><Icon name="LogOut" size={18} /><span>Sign out</span></button>
    </div>
  </details>
}
