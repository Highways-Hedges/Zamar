// The recovery code, shown once to write down.

import { useUi } from '../../ui'

export function RecoveryCode({ code, lead, onDone }: { code: string; lead: string; onDone(): void }) {
  const { t } = useUi()
  return (
    <div className="overlay centered roles-top" role="dialog" aria-modal="true" aria-label={t('roles.pro.codeTitle')}>
      <div className="welcome roles-card">
        <h1>{t('roles.pro.codeTitle')}</h1>
        <p>{lead}</p>
        <div className="roles-code" aria-label={t('roles.recover.code')}>
          {code}
        </div>
        <button className="btn primary" autoFocus onClick={onDone}>
          {t('roles.pro.codeDone')}
        </button>
      </div>
    </div>
  )
}
