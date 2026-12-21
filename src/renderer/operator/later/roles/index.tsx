// User permissions and several campuses: the operator window's parts.

import { useEffect, useState, type ReactNode } from 'react'
import { useUi } from '../../ui'
import { rolesApi } from './client'
import { onRoleRefused, useRoles, watchRoleRefusals, whyNot, type reasonKey } from './store'
import { SignIn } from './SignIn'
import { RecoveryCode } from './RecoveryCode'
import { RolesSettingsSection } from './RolesSettings'
import { roleWord } from './words'
import './roles.css'

export { refuseByRole, onRolesChanged, can, useRoles } from './store'

/** Its part of the Settings window. */
export function RolesSettings() {
  return <RolesSettingsSection />
}

/**
 * Wraps buttons and fields that need a role: when the person signed in may not
 * use them, they are greyed out (a disabled fieldset) with the reason on hover.
 */
export function Need({ action, children }: { action: string; children: ReactNode }) {
  const { t } = useUi()
  const s = useRoles()
  const why = whyNot(action, s)
  if (!why) return <>{children}</>
  return (
    <fieldset className="roles-need" disabled title={t(why)}>
      {children}
    </fieldset>
  )
}

/** At the top of Settings: why some of it is greyed out. */
export function RolesSettingsNote() {
  const { t } = useUi()
  const s = useRoles()
  if (!s.on || s.person?.role === 'admin') return null
  return <div className="roles-note">{t('roles.settings.notAdmin')}</div>
}

/** The campus's default Bible, used once when this computer moves to that campus. */
function useCampusBible(): void {
  const s = useRoles()
  useEffect(() => {
    const here = s.campuses.find((c) => c.id === s.campusId)
    if (!here?.bibleId || localStorage.getItem('zamar.roles.bibleFor') === `${here.id}:${here.bibleId}`) return
    localStorage.setItem('zamar.roles.bibleFor', `${here.id}:${here.bibleId}`)
    localStorage.setItem('zamar.bible', here.bibleId)
    window.dispatchEvent(new CustomEvent('zamar:bible', { detail: here.bibleId }))
  }, [s.campusId, s.campuses])
}

/** Its button(s) in the top bar: who is signed in and "Switch person"; the sign-in screen when nobody is. */
export function RolesToolbar() {
  const { t } = useUi()
  const s = useRoles()
  const [refused, setRefused] = useState<ReturnType<typeof reasonKey> | null>(null)
  const [code, setCode] = useState<string | null>(null)
  useCampusBible()

  useEffect(() => {
    const offs = [watchRoleRefusals(), onRoleRefused(setRefused)]
    return () => offs.forEach((o) => o())
  }, [])
  // A note meant for the last person is not for the next one.
  useEffect(() => setRefused(null), [s.person?.id])
  useEffect(() => {
    if (!refused) return
    const id = setTimeout(() => setRefused(null), 4000)
    return () => clearTimeout(id)
  }, [refused])

  return (
    <>
      {s.on && s.person ? (
        <div className="roles-who">
          <span className="roles-name" title={t('roles.head.signedIn', { name: s.person.name, role: t(roleWord(s.person.role)) })}>
            {t('roles.head.signedIn', { name: s.person.name, role: t(roleWord(s.person.role)) })}
          </span>
          <button className="linkbtn" title={t('roles.head.switchHint')} onClick={() => void rolesApi.signOut()}>
            {t('roles.head.switch')}
          </button>
        </div>
      ) : null}
      {refused ? (
        <div className="roles-toast" role="alert" onClick={() => setRefused(null)}>
          {t(refused)}
        </div>
      ) : null}
      {s.on && !s.person ? <SignIn state={s} onCode={setCode} /> : null}
      {code ? <RecoveryCode code={code} lead={t('roles.recover.newCode')} onDone={() => setCode(null)} /> : null}
    </>
  )
}
