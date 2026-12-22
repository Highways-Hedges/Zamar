// Settings: whether the singers' screen shows every Bible version of a slide or only the first.
import { useEffect, useState } from 'react'
import type { StageSettings } from '../../../../shared/types'
import { DEFAULT_STAGE } from '../../../../shared/types'
import { STAGE_VERSION_CHOICES, cleanVersionsChoice } from '../../../../shared/next/stage-versions'
import { useUi } from '../../ui'

export function StageVersionsSection() {
  const { t } = useUi()
  const [stage, setStage] = useState<StageSettings>(DEFAULT_STAGE)
  useEffect(() => {
    void window.zamar.outputs.stage().then(setStage)
  }, [])
  const choice = cleanVersionsChoice(stage.bibleVersions)
  return (
    <>
      <h2 style={{ margin: '12px 0 0', fontSize: 15 }}>{t('singers.versions.title')}</h2>
      <label className="field" data-stage2="versions">
        {t('singers.versions.label')}
        <select className="select" value={choice} onChange={(e) => void window.zamar.outputs.setStage({ bibleVersions: cleanVersionsChoice(e.target.value) }).then(setStage)}>
          {STAGE_VERSION_CHOICES.map((c) => (
            <option key={c} value={c}>
              {t(c === 'all' ? 'singers.versions.all' : 'singers.versions.first')}
            </option>
          ))}
        </select>
      </label>
      <div className="hint">{t('singers.versions.hint')}</div>
    </>
  )
}
