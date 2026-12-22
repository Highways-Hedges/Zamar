import type { ItemRef } from '../../../shared/types'
import { useUi } from '../ui'
import { useLooks } from './LooksSection'
import { ItemEffect } from '../next/edit/ItemEffect'

interface Props {
  ref_: ItemRef
  /** The item's place in today's list, when it was picked from there. */
  serviceItemId: number | null
  onEditText(): void
  onUseLook(lookId: string): void
}

/** Beside an item's title: change typed words, and pick a saved look for this one item. */
export function ItemExtras({ ref_, serviceItemId, onEditText, onUseLook }: Props) {
  const { t } = useUi()
  const looks = useLooks()
  return (
    <>
      {ref_.kind === 'text' ? (
        <button className="btn" onClick={onEditText}>
          {t('text.edit')}
        </button>
      ) : null}
      <ItemEffect ref_={ref_} serviceItemId={serviceItemId} />
      {serviceItemId !== null && (looks.length || ref_.look) ? (
        <label className="field" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, fontSize: 13 }} title={t('looks.forItemHint')}>
          {t('looks.forItem')}
          <select className="select" style={{ padding: '6px 8px', fontSize: 13 }} value={ref_.look ?? ''} onChange={(e) => onUseLook(e.target.value)}>
            <option value="">{t('looks.usual')}</option>
            {looks.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </>
  )
}

/** In the header: switch the usual look for everything in one go. */
export function LookSwitch({ onTheme }: { onTheme(t: import('../../../shared/types').Theme): void }) {
  const { t } = useUi()
  const looks = useLooks()
  if (!looks.length) return null
  return (
    <select
      className="select"
      style={{ padding: '6px 8px', fontSize: 13, maxWidth: 150 }}
      aria-label={t('looks.header')}
      title={t('looks.headerHint')}
      value=""
      onChange={async (e) => {
        if (e.target.value) onTheme(await window.zamar.v1a.looks.apply(e.target.value))
      }}
    >
      <option value="">{t('looks.choose')}</option>
      {looks.map((l) => (
        <option key={l.id} value={l.id}>
          {l.name}
        </option>
      ))}
    </select>
  )
}
