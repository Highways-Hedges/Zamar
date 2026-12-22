// Second and third Bible versions on the singers' screen: the people at the
// front see every version the room sees, each under its short name.
// Pure functions, used by the main process when it builds the singers' frame.
import type { VerseChunk } from '../bible'
import type { Slide, StageSettings, StageVersions } from '../types'

/** What the church chose in Settings; anything else means "all". */
export type StageVersionsChoice = NonNullable<StageSettings['bibleVersions']>

export const STAGE_VERSION_CHOICES: StageVersionsChoice[] = ['all', 'first']

export function cleanVersionsChoice(v: unknown): StageVersionsChoice {
  return v === 'first' ? 'first' : 'all'
}

const words = (chunks: VerseChunk[]): string =>
  chunks
    .map((k) => k.text)
    .join(' ')
    .trim()

/**
 * The first Bible's short name. A slide only carries it when its versions sit
 * side by side; otherwise it is the start of the footer ("KJV + URD · Public domain").
 */
function firstName(footer: string | undefined): string {
  const names = (footer ?? '').split(' · ')[0]
  if (!names.includes(' + ')) return ''
  const first = names.split(' + ')[0].trim()
  return first.length <= 16 ? first : ''
}

/**
 * The other Bible versions on this slide, for the singers' screen.
 * Undefined when the slide is not a Bible slide, has one version only, or the
 * church chose to show only the first. A version with no words for these
 * verses (a Bible that lacks the book) is left out.
 */
export function stageVersions(slide: Slide | undefined, choice: unknown): StageVersions | undefined {
  const c = slide?.content
  if (!c || c.kind !== 'bible') return undefined
  if (cleanVersionsChoice(choice) === 'first') return undefined
  const others = [c.parallel, c.third]
    .filter((v): v is NonNullable<typeof v> => !!v)
    .map((v) => ({ abbreviation: v.abbreviation, text: words(v.chunks) }))
    .filter((v) => v.text)
  if (!others.length) return undefined
  return { first: c.abbreviation || firstName(c.footer), others, side: !!c.columns }
}

/**
 * How much of the height each version gets (the first is listed first).
 * Under each other, the first version is a little larger so the eye finds it;
 * side by side they share the width evenly.
 */
export function versionShares(count: number, side: boolean): number[] {
  if (count <= 1) return [1]
  if (side) return Array.from({ length: count }, () => 1)
  return [1.25, ...Array.from({ length: count - 1 }, () => 1)]
}
