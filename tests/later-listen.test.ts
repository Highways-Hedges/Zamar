import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spotReferences, tokenize, SENSITIVITY_MIN, refKey, type SpotOptions } from '../src/shared/later/listen-spot'
import { bestQuote, compareQuote, plainWords, quoteQuery } from '../src/shared/later/listen-quote'
import { mergeSuggestions, pruneSuggestions, KEEP_MS, LIST_MAX, type Suggestion } from '../src/shared/later/listen-list'
import { Chunker, Pacer, cleanTranscript, downsample, freshWords, isQuiet, meterLevel, rms } from '../src/shared/later/listen-audio'
import { formatReference, type ParsedRef } from '../src/shared/reference'
import { MODELS, MODEL_FILES, LISTEN_WORDS, packMb } from '../src/shared/later/listen'
import { writeBibleFile } from '../src/main/bible-file'
import { BibleStore } from '../src/main/bibles'
import { heardSuggestions } from '../src/main/later/listen-heard'
import { ListenPacks } from '../src/main/later/listen-pack'

/** The references heard, as text, with the score at or above "normal". */
function heard(text: string, opts: SpotOptions = {}, min = SENSITIVITY_MIN.normal): string[] {
  return spotReferences(text, opts)
    .filter((s) => s.score >= min)
    .map((s) => formatReference(s.ref))
}

describe('number words', () => {
  const nums = (s: string) => tokenize(s).filter((t) => t.n !== undefined).map((t) => t.n)
  it('reads spoken numbers', () => {
    expect(nums('three sixteen')).toEqual([3, 16])
    expect(nums('twenty three')).toEqual([23])
    expect(nums('twenty-three')).toEqual([23])
    expect(nums('one hundred and nineteen')).toEqual([119])
    expect(nums('a hundred and fifty')).toEqual([150])
    expect(nums('one hundred nineteen')).toEqual([119])
    expect(nums('hundred and three')).toEqual([103])
    expect(nums('eight twenty eight')).toEqual([8, 28])
    expect(nums('forty')).toEqual([40])
    expect(nums('3:16')).toEqual([3, 16])
    expect(nums('one hundred')).toEqual([100])
  })
  it('keeps ordinals apart', () => {
    expect(tokenize('First Corinthians')[0].ord).toBe(1)
    expect(tokenize('2nd Kings')[0].ord).toBe(2)
    expect(tokenize('third John')[0].ord).toBe(3)
  })
})

describe('spotting references in speech', () => {
  it('hears book, chapter and verse said as words', () => {
    expect(heard('turn with me to John three sixteen')).toEqual(['John 3:16'])
    expect(heard('John chapter three verse sixteen')).toEqual(['John 3:16'])
    expect(heard('Romans eight twenty-eight')).toEqual(['Romans 8:28'])
    expect(heard('Romans chapter 8 and verse 28 says')).toEqual(['Romans 8:28'])
    expect(heard('Genesis one one')).toEqual(['Genesis 1:1'])
  })
  it('hears digits as written by speech-to-text', () => {
    expect(heard('As it says in John 3:16, for God so loved')).toEqual(['John 3:16'])
    expect(heard('Look at Philippians 4.13.')).toEqual(['Philippians 4:13'])
    expect(heard('Romans 8, 28')).toEqual(['Romans 8:28'])
    expect(heard('Isaiah 40 31')).toEqual(['Isaiah 40:31'])
  })
  it('hears verse ranges', () => {
    expect(heard('John three verses sixteen through eighteen')).toEqual(['John 3:16–18'])
    expect(heard('Matthew 5 verses 3 to 12')).toEqual(['Matthew 5:3–12'])
    expect(heard('Ephesians 2:8-9')).toEqual(['Ephesians 2:8–9'])
    expect(heard('Ephesians two eight and nine')).toEqual(['Ephesians 2:8–9'])
    expect(heard('Acts 2 verses 1 thru 4')).toEqual(['Acts 2:1–4'])
  })
  it('hears whole chapters', () => {
    expect(heard('Psalm twenty-three')).toEqual(['Psalms 23'])
    expect(heard('Psalms 23')).toEqual(['Psalms 23'])
    expect(heard('Psalm one hundred and nineteen')).toEqual(['Psalms 119'])
    expect(heard('Psalm a hundred and fifty')).toEqual(['Psalms 150'])
    expect(heard('turn to Romans chapter twelve')).toEqual(['Romans 12'])
    expect(heard('First Corinthians thirteen')).toEqual(['1 Corinthians 13'])
    expect(heard('in chapter 8 of Romans')).toEqual(['Romans 8'])
    expect(heard('chapter three verse sixteen of John')).toEqual(['John 3:16'])
  })
  it('hears numbered books', () => {
    expect(heard('First Corinthians thirteen four')).toEqual(['1 Corinthians 13:4'])
    expect(heard('1st John 4:8')).toEqual(['1 John 4:8'])
    expect(heard('one John four eight')).toEqual(['1 John 4:8'])
    expect(heard('second Kings chapter five')).toEqual(['2 Kings 5'])
    expect(heard('2 Timothy 3:16')).toEqual(['2 Timothy 3:16'])
    expect(heard('Third John verse four')).toEqual(['3 John 1:4'])
    expect(heard('second Samuel 7 12')).toEqual(['2 Samuel 7:12'])
    expect(heard('first Thessalonians five seventeen')).toEqual(['1 Thessalonians 5:17'])
    expect(heard('Second Chronicles seven fourteen')).toEqual(['2 Chronicles 7:14'])
  })
  it('understands spoken variants of book names', () => {
    expect(heard('Revelations 21:4')).toEqual(['Revelation 21:4'])
    expect(heard('Song of Songs 2:4')).toEqual(['Song of Solomon 2:4'])
    expect(heard('Song of Solomon chapter 2')).toEqual(['Song of Solomon 2'])
    expect(heard('Acts of the Apostles 1:8')).toEqual(['Acts 1:8'])
    expect(heard('Phillipians 4:6')).toEqual(['Philippians 4:6'])
    expect(heard('Jude 24')).toEqual(['Jude 1:24'])
    expect(heard('the book of Philemon verse 6')).toEqual(['Philemon 1:6'])
  })
  it('hears more ways preachers say it', () => {
    expect(heard('the Gospel of John chapter 3')).toEqual(['John 3'])
    expect(heard('Psalm 23 verse 1')).toEqual(['Psalms 23:1'])
    expect(heard('Revelation chapter twenty-one verses one to four')).toEqual(['Revelation 21:1–4'])
    expect(heard('Hebrews eleven one')).toEqual(['Hebrews 11:1'])
    expect(heard('first Peter five seven')).toEqual(['1 Peter 5:7'])
    expect(heard('Matthew twenty eight nineteen')).toEqual(['Matthew 28:19'])
    expect(heard('Proverbs three five and six')).toEqual(['Proverbs 3:5–6'])
    expect(heard('Jeremiah 29:11.')).toEqual(['Jeremiah 29:11'])
    expect(heard('Lamentations 3, 22 to 23')).toEqual(['Lamentations 3:22–23'])
  })
  it('does not take a name with an ordinal for a book without a number', () => {
    expect(heard('the second John came in')).toEqual([])
    expect(heard('James and John were fishing')).toEqual([])
    expect(heard('Luke 2 of them')).toEqual([])
  })
  it('hears "Psalm one nineteen" as Psalm 119 when Psalm 1 has no verse 19', () => {
    const opts: SpotOptions = { verseCount: (b, c) => (b === 'PSA' && c === 1 ? 6 : 0) }
    expect(heard('Psalm one nineteen', opts)).toEqual(['Psalms 119'])
    expect(heard('Psalm one three', opts)).toEqual(['Psalms 1:3'])
  })
  it('finds several references in one stretch of speech', () => {
    expect(heard('compare John 3:16 with Romans 5:8 and First John 4:9')).toEqual(['John 3:16', 'Romans 5:8', '1 John 4:9'])
  })
  it('follows on: "the next verse" and "verse 18"', () => {
    const last: ParsedRef = { book: 'JHN', chapter: 3, verseStart: 16 }
    expect(heard('and the next verse says', { last })).toEqual(['John 3:17'])
    expect(heard('now look at verse eighteen', { last })).toEqual(['John 3:18'])
    expect(heard('verses 19 to 21', { last })).toEqual(['John 3:19–21'])
    expect(heard('John 3:16. And the next verse', {})).toEqual(['John 3:16', 'John 3:17'])
    expect(heard('chapter four verse two', { last })).toEqual(['John 4:2'])
    // Nothing said before: nothing to follow.
    expect(heard('the next verse says', {})).toEqual([])
    expect(heard('verse eighteen', {})).toEqual([])
  })

  describe('does not fire on ordinary talk', () => {
    it('needs a number after the book', () => {
      expect(heard('I have one John in my family')).toEqual([])
      expect(heard('Mark my words')).toEqual([])
      expect(heard('the acts of kindness')).toEqual([])
      expect(heard('in the book of Romans Paul writes')).toEqual([])
      expect(heard('I gave it to John')).toEqual([])
    })
    it('ignores counted things', () => {
      expect(heard('John 3 years ago')).toEqual([])
      expect(heard('Mark 2 times', {}, SENSITIVITY_MIN.eager)).toEqual([])
      expect(heard('James 5 more minutes')).toEqual([])
      expect(heard('my son John 3 kids later')).toEqual([])
    })
    it('treats a name and a lone number as weak', () => {
      expect(heard('John 3 was there')).toEqual([])
      expect(heard('when Daniel 12 was born')).toEqual([])
      // ...but a clear cue before it makes it likely.
      expect(heard('turn to John 3')).toEqual(['John 3'])
      expect(heard('open your Bibles to Mark 4')).toEqual(['Mark 4'])
      // and chapter and verse together are always clear.
      expect(heard('John 3:16')).toEqual(['John 3:16'])
    })
    it('rejects chapters and verses that do not exist', () => {
      expect(heard('Jude 3:4')).toEqual([])
      expect(heard('Romans 17 4')).toEqual([])
      expect(heard('Genesis 51')).toEqual([])
      const opts: SpotOptions = { verseCount: (b, c) => (b === 'JHN' && c === 3 ? 36 : 0) }
      // "John 3 50 people": the 50 is not a verse.
      expect(heard('John chapter 3 50 people', opts)).toEqual(['John 3'])
    })
    it('careful mode only takes full references', () => {
      expect(heard('Psalm 23', {}, SENSITIVITY_MIN.careful)).toEqual(['Psalms 23'])
      expect(heard('turn to Mark 4', {}, SENSITIVITY_MIN.careful)).toEqual([])
      expect(heard('Mark 4:39', {}, SENSITIVITY_MIN.careful)).toEqual(['Mark 4:39'])
    })
  })

  it('uses the Bible’s own book names (other languages)', () => {
    const opts: SpotOptions = { extraNames: [{ code: 'JHN', name: 'Juan' }, { code: '1JN', name: '1 Juan' }, { code: 'ROM', name: 'Romanos' }] }
    expect(heard('Juan 3:16', opts)).toEqual(['John 3:16'])
    expect(heard('Romanos 8:28', opts)).toEqual(['Romans 8:28'])
    expect(heard('1 Juan 4:8', opts)).toEqual(['1 John 4:8'])
  })

  it('only looks for books the Bible has', () => {
    expect(heard('John 3:16', { availableBooks: ['MAT', 'MRK'] })).toEqual([])
  })

  it('gives word positions for what was heard', () => {
    const [s] = spotReferences('so turn with me to John three sixteen today')
    expect(s.start).toBe(5)
    expect(s.end).toBe(8)
    expect(refKey(s.ref)).toBe('JHN.3.16..')
  })
})

// ---------------------------------------------------------------- quotes

const FIXTURE: [string, number, number, string][] = [
  ['ROM', 8, 28, 'And we know that all things work together for good to them that love God, to them who are the called according to his purpose.'],
  ['JHN', 3, 16, 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.'],
  ['JHN', 3, 17, 'For God sent not his Son into the world to condemn the world; but that the world through him might be saved.'],
  ['PSA', 23, 1, 'The LORD is my shepherd; I shall not want.'],
  ['PHP', 4, 13, 'I can do all things through Christ which strengtheneth me.'],
  ['JER', 29, 11, 'For I know the thoughts that I think toward you, saith the LORD, thoughts of peace, and not of evil, to give you an expected end.'],
  ['PRO', 3, 5, 'Trust in the LORD with all thine heart; and lean not unto thine own understanding.'],
  ['ISA', 40, 31, 'But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint.'],
  ['MAT', 11, 28, 'Come unto me, all ye that labour and are heavy laden, and I will give you rest.'],
  ['MAT', 19, 26, 'But Jesus beheld them, and said unto them, With men this is impossible; but with God all things are possible.'],
  ['MRK', 10, 27, 'And Jesus looking upon them saith, With men it is impossible, but not with God: for with God all things are possible.'],
  ['ROM', 3, 23, 'For all have sinned, and come short of the glory of God;'],
  ['ROM', 6, 23, 'For the wages of sin is death; but the gift of God is eternal life through Jesus Christ our Lord.'],
  ['JHN', 11, 35, 'Jesus wept.'],
  ['PSA', 14, 1, 'The fool hath said in his heart, There is no God. They are corrupt, they have done abominable works, there is none that doeth good.'],
  ['PSA', 53, 1, 'The fool hath said in his heart, There is no God. Corrupt are they, and have done abominable iniquity: there is none that doeth good.']
]
const candidates = FIXTURE.map(([book, chapter, verseStart, text]) => ({ ref: { book, chapter, verseStart }, text }))

describe('recognising quoted verses', () => {
  it('builds an index query from the telling words', () => {
    const q = quoteQuery(plainWords('and we know that all things work together for good'))!
    expect(q).toContain('"together"')
    expect(q).not.toContain('"that"')
    expect(quoteQuery(plainWords('and so we know that'))).toBeNull()
  })

  it('compares a quote with a verse, ignoring words around it', () => {
    const m = compareQuote(plainWords('as Paul says and we know that all things work together for good to them that love God amen'), FIXTURE[0][3])
    expect(m.matched).toBeGreaterThanOrEqual(15)
    expect(m.ratio).toBeGreaterThan(0.9)
  })

  it('finds the verse quoted', () => {
    const hit = bestQuote(plainWords('remember church we know that all things work together for good to them that love God'), candidates)
    expect(hit && formatReference(hit.ref)).toBe('Romans 8:28')
    expect(hit!.score).toBe(0.75)
  })

  it('copes with modern wording of an old translation', () => {
    const hit = bestQuote(plainWords('For God so loved the world that he gave his one and only Son that whoever believes in him shall not perish'), candidates)
    expect(hit && formatReference(hit.ref)).toBe('John 3:16')
  })

  it('picks the closer of two similar verses, but does not guess between two that say the same', () => {
    const hit = bestQuote(plainWords('with men this is impossible but with God all things are possible'), candidates)
    expect(hit && formatReference(hit.ref)).toBe('Matthew 19:26')
    expect(bestQuote(plainWords('as the psalm says the fool hath said in his heart there is no God'), candidates)).toBeNull()
  })

  it('needs enough of the verse', () => {
    expect(bestQuote(plainWords('Jesus wept'), candidates)).toBeNull()
    expect(bestQuote(plainWords('the world is a good place and God loves all of us'), candidates)).toBeNull()
    expect(bestQuote(plainWords('I think you should trust your heart and know your own mind today'), candidates)).toBeNull()
  })
})

describe('heard speech to suggestion cards (with a small Bible)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-listen-'))
  const bibleDir = path.join(dir, 'bibles')
  fs.mkdirSync(bibleDir)
  const books = new Map<string, { chapter: number; verse: number; text: string }[]>()
  for (const [b, c, v, t] of FIXTURE) books.set(b, [...(books.get(b) ?? []), { chapter: c, verse: v, text: t }])
  // Fill John 3 so "verse 18" exists.
  for (let v = 1; v <= 36; v++) if (v !== 16 && v !== 17) books.get('JHN')!.push({ chapter: 3, verse: v, text: `John three verse ${v}.` })
  writeBibleFile(path.join(bibleDir, 'test.zbible'), {
    meta: { name: 'Test Bible', abbreviation: 'TST', language: 'en' },
    books: [...books].map(([code, verses]) => ({ code, name: '', verses }))
  } as never)
  const store = new BibleStore(null, bibleDir)
  const id = store.list()[0].id
  const ask = (text: string, before = '', last: ParsedRef | null = null) =>
    heardSuggestions(store, { before, text, bibleId: id, last, sensitivity: 'normal' })

  it('makes a card for a reference said', () => {
    const [c] = ask('turn with me to John three sixteen')
    expect(c.label).toBe('John 3:16')
    expect(c.how).toBe('said')
    expect(c.preview.startsWith('For God so loved the world')).toBe(true)
    expect(c.heard).toBe('john three sixteen')
  })

  it('reads a reference split between two pieces of speech, once', () => {
    expect(ask('sixteen', 'turn to John three').map((c) => c.label)).toEqual(['John 3:16'])
    // Already offered in the earlier piece: not again.
    expect(ask('for God so', 'turn to John 3:16')).toEqual([])
  })

  it('makes a card for a verse quoted', () => {
    const [c] = ask('to them that love God', 'and we know that all things work together for good')
    expect(c.label).toBe('Romans 8:28')
    expect(c.how).toBe('quote')
  })

  it('follows on from the last card', () => {
    const [c] = ask('and verse eighteen says', '', { book: 'JHN', chapter: 3, verseStart: 16 })
    expect(c.label).toBe('John 3:18')
    expect(c.how).toBe('relative')
  })

  it('skips passages the Bible does not have', () => {
    expect(ask('Genesis 1:1')).toEqual([])
  })

  it('ignores plain talk', () => {
    expect(ask('good morning everyone it is lovely to see you all here today')).toEqual([])
  })

  it('closes', () => store.closeAll())
})

// ---------------------------------------------------------------- cards

function card(ref: ParsedRef, extra: Partial<Suggestion> = {}): Suggestion {
  return { id: refKey(ref), key: refKey(ref), bibleId: 'kjv', ref, label: refKey(ref), preview: '', score: 0.9, how: 'said', heard: '', at: 0, seen: 0, ...extra }
}

describe('suggestion cards', () => {
  const j316 = { book: 'JHN', chapter: 3, verseStart: 16 }
  const j3 = { book: 'JHN', chapter: 3 }
  const r828 = { book: 'ROM', chapter: 8, verseStart: 28 }

  it('puts the newest first and never shows the same passage twice', () => {
    let list = mergeSuggestions([], [card(j316)], 1000)
    list = mergeSuggestions(list, [card(r828)], 2000)
    list = mergeSuggestions(list, [card(j316)], 3000)
    expect(list.map((s) => s.key)).toEqual([refKey(r828), refKey(j316)])
    // Heard again: kept alive, not moved.
    expect(list[1].seen).toBe(3000)
    expect(list[1].at).toBe(1000)
  })

  it('replaces a chapter with its verse heard right after', () => {
    let list = mergeSuggestions([], [card(j3)], 1000)
    list = mergeSuggestions(list, [card(j316)], 5000)
    expect(list.map((s) => s.key)).toEqual([refKey(j316)])
    // and the chapter again a moment later adds nothing.
    list = mergeSuggestions(list, [card(j3)], 8000)
    expect(list.map((s) => s.key)).toEqual([refKey(j316)])
  })

  it('does not add a quote of a verse already offered', () => {
    const range = { book: 'JHN', chapter: 3, verseStart: 16, verseEnd: 18 }
    let list = mergeSuggestions([], [card(range)], 1000)
    list = mergeSuggestions(list, [card({ book: 'JHN', chapter: 3, verseStart: 17 }, { how: 'quote', score: 0.6 })], 2000)
    expect(list).toHaveLength(1)
  })

  it('lets old cards go, keeping used ones longer, and keeps a few at most', () => {
    let list = mergeSuggestions([], [card(j316), card(r828, { used: true })], 0)
    expect(pruneSuggestions(list, KEEP_MS + 1).map((s) => s.key)).toEqual([refKey(r828)])
    list = []
    for (let c = 1; c <= 12; c++) list = mergeSuggestions(list, [card({ book: 'PSA', chapter: c })], c)
    expect(list).toHaveLength(LIST_MAX)
    expect(list[0].ref.chapter).toBe(12)
  })
})

// ---------------------------------------------------------------- sound

describe('sound pieces', () => {
  it('downsamples to 16 kHz', () => {
    const input = new Float32Array(48000).fill(0.5)
    const out = downsample(input, 48000)
    expect(out.length).toBe(16000)
    expect(out[100]).toBeCloseTo(0.5)
    expect(downsample(new Float32Array(44100), 44100).length).toBe(16000)
    expect(() => downsample(new Float32Array(10), 8000)).toThrow()
  })

  it('cuts overlapping pieces', () => {
    const c = new Chunker(5, 1, 10) // 10 samples a second: pieces of 50, overlap 10
    const ramp = Float32Array.from({ length: 130 }, (_, i) => i)
    const pieces = c.push(ramp.subarray(0, 60))
    expect(pieces).toHaveLength(1)
    expect(pieces[0][0]).toBe(0)
    expect(pieces[0][49]).toBe(49)
    const more = c.push(ramp.subarray(60))
    // Each piece starts with the last second of the one before.
    expect(more.map((p) => p[0])).toEqual([40, 80])
    expect(more[1][49]).toBe(129)
  })

  it('measures loudness and quiet', () => {
    expect(rms(new Float32Array(100).fill(0.5))).toBeCloseTo(0.5)
    expect(meterLevel(0)).toBe(0)
    expect(meterLevel(1)).toBe(1)
    expect(meterLevel(0.001)).toBe(0)
    expect(meterLevel(0.1)).toBeCloseTo(2 / 3)
    const quiet = new Float32Array(16000).fill(0.001)
    expect(isQuiet(quiet)).toBe(true)
    const words = quiet.slice()
    words.fill(0.2, 4000, 6000)
    expect(isQuiet(words)).toBe(false)
  })

  it('skips pieces rather than falling behind', () => {
    const p = new Pacer<number>(60_000, 2)
    expect(p.offer(1, 0)).toBe(1)
    expect(p.offer(2, 100)).toBeNull()
    // A newer piece replaces the waiting one.
    expect(p.offer(3, 200)).toBeNull()
    expect(p.behind(300)).toBe(false)
    expect(p.done()).toBe(3)
    expect(p.offer(4, 400)).toBeNull()
    expect(p.offer(5, 500)).toBeNull()
    expect(p.behind(600)).toBe(true)
    expect(p.behind(70_000)).toBe(false)
    expect(p.done()).toBe(5)
    expect(p.done()).toBeNull()
    expect(p.offer(6, 80_000)).toBe(6)
  })

  it('cleans what the model writes for silence or music', () => {
    expect(cleanTranscript(' [BLANK_AUDIO] ')).toBe('')
    expect(cleanTranscript('(music playing)')).toBe('')
    expect(cleanTranscript('Thank you.')).toBe('')
    expect(cleanTranscript('♪ Amazing grace ♪ John 3:16')).toBe('Amazing grace John 3:16')
  })

  it('drops words heard twice where pieces overlap', () => {
    expect(freshWords(['so', 'turn', 'to', 'John'], 'to John three sixteen')).toEqual(['three', 'sixteen'])
    expect(freshWords(['so', 'turn', 'to', 'John.'], 'john, three sixteen')).toEqual(['three', 'sixteen'])
    expect(freshWords(['hello'], 'world again')).toEqual(['world', 'again'])
    expect(freshWords([], 'first words')).toEqual(['first', 'words'])
  })
})

// ---------------------------------------------------------------- the pack

describe('listening pack', () => {
  it('finds the runtime that comes with Zamar', () => {
    const packs = new ListenPacks(os.tmpdir(), [path.join(os.tmpdir(), 'no-such-dir'), path.join(__dirname, '../node_modules/onnxruntime-web/dist')])
    expect(path.basename(packs.runtimeFile()!)).toBe('ort-wasm-simd-threaded.asyncify.wasm')
    expect(new ListenPacks(os.tmpdir(), []).runtimeFile()).toBeNull()
  })

  it('says the size before downloading', () => {
    expect(packMb('base.en')).toBe(MODELS['base.en'].mb)
    expect(packMb('tiny.en')).toBeLessThan(packMb('base.en'))
  })

  it('downloads once, counts as there only when whole, and loads offline', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-pack-'))
    const runtimeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-rt-'))
    fs.writeFileSync(path.join(runtimeDir, 'ort-wasm-simd-threaded.asyncify-AbC123.wasm'), 'wasm!')
    const packs = new ListenPacks(root, [runtimeDir])
    const asked: string[] = []
    const fakeFetch = async (url: string) => {
      asked.push(url)
      const body = new TextEncoder().encode('x'.repeat(1000) + url)
      return new Response(body, { status: 200, headers: { 'content-length': String(body.byteLength) } })
    }
    const progress: [number, number][] = []
    await packs.download('tiny.en', fakeFetch, (d, t) => progress.push([d, t]))
    expect(asked).toHaveLength(MODEL_FILES.length)
    expect(asked).toContain('https://huggingface.co/Xenova/whisper-tiny.en/resolve/main/onnx/encoder_model_quantized.onnx')
    expect(packs.installed()).toEqual(['tiny.en'])
    const last = progress[progress.length - 1]
    expect(last[0]).toBe(last[1])
    const loaded = await packs.load('tiny.en')
    expect(Object.keys(loaded.files).sort()).toEqual([...MODEL_FILES].sort())
    expect(new TextDecoder().decode(loaded.runtime)).toBe('wasm!')

    // Already there: nothing fetched.
    asked.length = 0
    await packs.download('tiny.en', fakeFetch, () => {})
    expect(asked).toHaveLength(0)

    // A download cut off half way is not counted, and leaves no half file.
    const broken = async (url: string) =>
      url.includes('decoder') ? new Response('short', { status: 200, headers: { 'content-length': '999' } }) : fakeFetch(url)
    await expect(packs.download('base', broken, () => {})).rejects.toThrow(/cut off/)
    expect(packs.installed()).not.toContain('base')
    expect(fs.readdirSync(path.join(packs.modelDir('base'), 'onnx')).some((f) => f.endsWith('.part'))).toBe(false)
    // Trying again only fetches what is missing.
    asked.length = 0
    await packs.download('base', fakeFetch, () => {})
    expect(asked).toHaveLength(1)
    expect(packs.installed()).toContain('base')

    const failing = async () => new Response('nope', { status: 404 })
    await expect(packs.download('base.en', failing, () => {})).rejects.toThrow(/404/)

    packs.remove('tiny.en')
    packs.remove('base')
    expect(packs.installed()).toEqual([])
    await expect(packs.load('base')).rejects.toThrow()
  })

  it('has its words in both voices', () => {
    for (const [k, w] of Object.entries(LISTEN_WORDS)) {
      expect(w.pro, k).toBeTruthy()
      expect(w.simple, k).toBeTruthy()
    }
  })
})
