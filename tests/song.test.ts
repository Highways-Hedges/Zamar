import { describe, expect, it } from 'vitest'
import { buildSongSlides, chunkLines, cleanPastedLyrics, isChordLine, parseSections } from '../src/shared/song'

const LYRICS = `[Verse 1]
Amazing grace! How sweet the sound
That saved a wretch like me!
I once was lost, but now am found;
Was blind, but now I see.

[Chorus]
My chains are gone
I've been set free

[Verse 2]
'Twas grace that taught my heart to fear,
And grace my fears relieved;`

describe('sections and slides', () => {
  it('parses sections with codes', () => {
    const s = parseSections(LYRICS)
    expect(s.map((x) => x.code)).toEqual(['V1', 'C', 'V2'])
    expect(s[0].lines).toHaveLength(4)
  })
  it('numbers unlabelled blocks as verses', () => {
    const s = parseSections('line a\nline b\n\nline c\nline d')
    expect(s.map((x) => x.code)).toEqual(['V1', 'V2'])
  })
  it('splits by lines per slide and follows the arrangement', () => {
    const slides = buildSongSlides(LYRICS, 'V1 C V2 C', 2)
    expect(slides.map((x) => x.code)).toEqual(['V1', 'V1', 'C', 'V2', 'C'])
    expect(slides[0].text).toBe('Amazing grace! How sweet the sound\nThat saved a wretch like me!')
  })
  it('never leaves one lonely line', () => {
    expect(chunkLines(['a', 'b', 'c', 'd', 'e'], 4).map((c) => c.length)).toEqual([3, 2])
    expect(chunkLines(['a', 'b', 'c'], 0)).toEqual([['a', 'b', 'c']])
  })
})

describe('paste and clean', () => {
  it('spots chord lines', () => {
    expect(isChordLine('D          G      D')).toBe(true)
    expect(isChordLine('  Am7  F/C  G  Csus4')).toBe(true)
    expect(isChordLine('Amazing grace how sweet')).toBe(false)
    expect(isChordLine('A')).toBe(true)
  })
  it('cleans a messy web paste', () => {
    const messy = `It Is Well With My Soul Lyrics - Hymn Site

1.
D          G      D
When peace like a river attendeth my way,
        A           D
When sorrows like sea billows roll;

Refrain:
It is well with my soul,
It is [G]well, it is well with my soul. (x2)

2. Though Satan should buffet, though trials should come,
Let this blest assurance control,
Advertisement | Share this hymn
© Public domain`
    const r = cleanPastedLyrics(messy)
    expect(r.text).toBe(`[Verse 1]
When peace like a river attendeth my way,
When sorrows like sea billows roll;

[Chorus]
It is well with my soul,
It is well, it is well with my soul.

[Verse 2]
Though Satan should buffet, though trials should come,
Let this blest assurance control,`)
    expect(r.copyright).toBe('© Public domain')
  })
})
