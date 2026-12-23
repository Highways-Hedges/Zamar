import { useEffect, useState } from 'react'
import { parseSongQuery, type TagCount } from '../../../shared/v1a'
import { useUi } from '../ui'

interface Props {
  query: string
  version: number
  onQuery(q: string): void
}

const SHOWN = 8

/** Under the song search: the church's tags, one click to find only those songs. */
export function TagChips({ query, version, onQuery }: Props) {
  const { t } = useUi()
  const [tags, setTags] = useState<TagCount[]>([])
  const [all, setAll] = useState(false)
  useEffect(() => {
    void window.zamar.v1a.songTags().then(setTags)
  }, [version])
  if (!tags.length) return null
  const { tags: chosen, words } = parseSongQuery(query)
  const quote = (tag: string) => (/\s/.test(tag) ? `#"${tag}"` : `#${tag}`)
  const toggle = (tag: string) => {
    const next = chosen.includes(tag) ? chosen.filter((x) => x !== tag) : [...chosen, tag]
    onQuery([...next.map(quote), words].filter(Boolean).join(' '))
  }
  const shown = all ? tags : tags.slice(0, SHOWN)
  // A tag that was typed but is not in the first few still shows, so it can be turned off.
  for (const c of chosen) if (!shown.some((x) => x.tag === c)) shown.push({ tag: c, count: 0 })
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center', fontSize: 12 }} title={t('tags.searchHint')}>
      <span className="hint">{t('tags.label')}</span>
      {chosen.length ? (
        <button className="chip" style={{ border: 'none', cursor: 'pointer' }} onClick={() => onQuery(words)}>
          {t('tags.all')}
        </button>
      ) : null}
      {shown.map((x) => {
        const on = chosen.includes(x.tag)
        return (
          <button
            key={x.tag}
            className="chip"
            aria-pressed={on}
            style={{ border: 'none', cursor: 'pointer', ...(on ? { background: 'var(--live)', color: 'var(--live-ink)', fontWeight: 700 } : null) }}
            onClick={() => toggle(x.tag)}
          >
            #{x.tag}
          </button>
        )
      })}
      {tags.length > SHOWN ? (
        <button className="linkbtn" onClick={() => setAll((a) => !a)}>
          {all ? t('tags.less') : t('tags.more', { n: tags.length - SHOWN })}
        </button>
      ) : null}
    </div>
  )
}
