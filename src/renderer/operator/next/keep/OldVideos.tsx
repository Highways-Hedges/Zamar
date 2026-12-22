// Settings: add an old video (converted to MP4 on the way in), and any video
// already in Zamar that is still in an old format, each with "Convert to MP4".
import { useCallback, useEffect, useState } from 'react'
import { sizeText } from '../../../../shared/later/record-logic'
import { targetKey, type OldVideo } from '../../../../shared/next/keep-logic'
import { useUi } from '../../ui'
import { keep } from './api'
import { AddOldVideo } from './AddOldVideo'
import { ConvertButton } from './ConvertButton'
import './keep.css'

const h2 = { margin: '12px 0 0', fontSize: 15 } as const

export function OldVideos() {
  const { t } = useUi()
  const [list, setList] = useState<OldVideo[] | null>(null)
  // Converted ones stay on the page (with their tick) until Settings is closed.
  const [seen, setSeen] = useState<OldVideo[]>([])
  const load = useCallback(() => void keep.convert.list().then(setList), [])
  useEffect(() => {
    load()
    return window.zamar.media.onAdded(() => load())
  }, [load])
  useEffect(() => {
    if (list) setSeen((old) => [...old, ...list.filter((v) => !old.some((o) => targetKey(o.target) === targetKey(v.target)))])
  }, [list])

  return (
    <>
      <h2 style={h2}>{t('keep.convert.title')}</h2>
      <div className="hint">{t('keep.convert.explain')}</div>
      <AddOldVideo />
      {seen.length ? <div className="hint">{t('keep.convert.listTitle')}</div> : null}
      <div className="keep-rows" role="list">
        {seen.map((v) => (
          <div key={targetKey(v.target)} className="rowline" role="listitem">
            <span className="grow">{t('keep.convert.row', { name: v.name, ext: v.ext, size: sizeText(v.bytes) })}</span>
            <ConvertButton target={v.target} onDone={load} />
          </div>
        ))}
      </div>
    </>
  )
}
