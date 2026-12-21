import { afterEach, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { HELP_TOPICS, searchHelp } from '../src/shared/help'
import { blankLanguageFile, checkLanguageFile, isRightToLeft } from '../src/shared/languages'
import { LanguageStore, onlineLanguages } from '../src/main/languages'
import { readLanguageList } from '../src/shared/languages'
import { setTranslation, word, WORDS, type Translate, type UiMode } from '../src/shared/words'

const t = (mode: UiMode): Translate => (k, v) => word(mode, k, v)
afterEach(() => setTranslation(null))

describe('help', () => {
  it('has a title and a body for every page, in both wordings', () => {
    const ids = new Set(HELP_TOPICS.map((x) => x.id))
    expect(ids.size).toBe(HELP_TOPICS.length)
    for (const topic of HELP_TOPICS) {
      expect(topic.title).toBe(`help.${topic.id}.title`)
      expect(topic.body).toBe(`help.${topic.id}.body`)
      for (const mode of ['simple', 'pro'] as const) expect(word(mode, topic.body).split('\n').length, topic.id).toBeGreaterThanOrEqual(2)
    }
    // No help page is left without a place in the list.
    const bodies = Object.keys(WORDS).filter((k) => /^help\.\w+\.body$/.test(k))
    expect(bodies.length).toBe(HELP_TOPICS.length)
  })

  it('finds pages by what people type, in simple and pro words', () => {
    const first = (mode: UiMode, q: string) => searchHelp(HELP_TOPICS, t(mode), q)[0]?.id
    expect(first('simple', 'phone')).toBe('phone')
    expect(first('pro', 'remote')).toBe('phone')
    expect(first('simple', 'blank screen')).toBe('screen')
    expect(first('pro', 'black')).toBe('screen')
    expect(first('simple', 'LOGO')).toBe('logo')
    expect(first('simple', 'projector')).toBe('bigscreen')
    expect(first('pro', 'backup')).toBe('safe')
    expect(first('simple', 'shortcut')).toBe('keys')
    expect(first('simple', 'google')).toBe('finder')
    expect(searchHelp(HELP_TOPICS, t('simple'), 'zzzz')).toEqual([])
    expect(searchHelp(HELP_TOPICS, t('simple'), '  ')).toHaveLength(HELP_TOPICS.length)
  })
})

describe('languages', () => {
  const spanish = () => {
    const file = JSON.parse(blankLanguageFile())
    file.code = 'es'
    file.name = 'Español'
    file.words['header.black'] = { pro: 'Negro', simple: 'Pantalla en blanco' }
    file.words['import.newSongs'] = { pro: '{n} canciones nuevas', simple: '{count} canciones nuevas' }
    file.words['not.a.word'] = { pro: 'x', simple: 'y' }
    file.words['__proto__'] = { pro: 'x', simple: 'y' }
    return file
  }

  it('the blank file is not a language until someone fills in its name', () => {
    expect(() => checkLanguageFile(blankLanguageFile())).toThrow('not-language')
    expect(() => checkLanguageFile('hello')).toThrow('not-language')
    expect(() => checkLanguageFile('{"words":{}}')).toThrow('not-language')
  })

  it('keeps good translations and drops ones that would break a screen', () => {
    const check = checkLanguageFile(JSON.stringify(spanish()))
    expect(check.info).toMatchObject({ code: 'es', name: 'Español', done: 3, total: Object.keys(WORDS).length * 2 })
    expect(check.pack.words['header.black']).toEqual({ pro: 'Negro', simple: 'Pantalla en blanco' })
    // The simple text renamed a {blank}, so only the pro text is kept.
    expect(check.pack.words['import.newSongs']).toEqual({ pro: '{n} canciones nuevas' })
    expect(check.problems).toHaveLength(1)
    expect(Object.keys(check.pack.words)).toHaveLength(2)
  })

  it('shows translated words and falls back to English', () => {
    setTranslation(checkLanguageFile(JSON.stringify(spanish())).pack.words)
    expect(word('simple', 'header.black')).toBe('Pantalla en blanco')
    expect(word('pro', 'import.newSongs', { n: 3 })).toBe('3 canciones nuevas')
    expect(word('simple', 'import.newSongs', { n: 3 })).toBe(WORDS['import.newSongs'].simple.replace('{n}', '3'))
    expect(word('simple', 'header.clear')).toBe('Hide words')
    setTranslation(null)
    expect(word('simple', 'header.black')).toBe('Blank screen')
  })

  it('stores language files in the library folder', () => {
    const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-lang-')), 'languages')
    const store = new LanguageStore(dir)
    expect(store.list()).toEqual([])
    expect(store.load('es')).toBeNull()
    store.add(JSON.stringify(spanish()))
    fs.writeFileSync(path.join(dir, 'junk.json'), 'not json')
    expect(store.list().map((l) => l.code)).toEqual(['es'])
    expect(store.load('ES')?.name).toBe('Español')
    expect(store.load('../es')?.name).toBe('Español')
    store.remove('es')
    expect(store.list()).toEqual([])
  })

  it('downloads a language from the collection and checks it like any other file', async () => {
    const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-lang-')), 'languages')
    const store = new LanguageStore(dir)
    const asked: string[] = []
    const files: Record<string, string> = {
      'index.json': JSON.stringify({ zamarLanguages: 1, languages: [{ code: 'es', name: 'Español', done: 3, total: 900 }, { code: '../x', name: 'Bad' }, { name: 'No code' }] }),
      'es.json': JSON.stringify(spanish()),
      'fr.json': JSON.stringify(spanish()),
      'de.json': '<html>not found</html>'
    }
    const fetcher = async (url: string) => {
      asked.push(url)
      const name = url.split('/').pop()!
      if (name === 'xx.json') throw new Error('network down')
      return name in files ? new Response(files[name]) : new Response('', { status: 404 })
    }
    expect(await onlineLanguages(fetcher, 'https://example.test/l/')).toEqual([{ code: 'es', name: 'Español', done: 3, total: 900 }])
    const check = await store.download(fetcher, 'ES', 'https://example.test/l/')
    expect(check.info.name).toBe('Español')
    expect(asked.at(-1)).toBe('https://example.test/l/es.json')
    expect(store.list().map((l) => l.code)).toEqual(['es'])
    // A file whose inside says another language, a page that is not a language, a missing one, no internet.
    await expect(store.download(fetcher, 'fr', 'https://example.test/l/')).rejects.toThrow('not-language')
    await expect(store.download(fetcher, 'de', 'https://example.test/l/')).rejects.toThrow('not-language')
    await expect(store.download(fetcher, 'it', 'https://example.test/l/')).rejects.toThrow('not-found')
    await expect(store.download(fetcher, 'xx', 'https://example.test/l/')).rejects.toThrow('offline')
    await expect(store.download(fetcher, '../../etc', 'https://example.test/l/')).rejects.toThrow('not-language')
    expect(store.list().map((l) => l.code)).toEqual(['es'])
    expect(readLanguageList('nonsense')).toEqual([])
    // The list shipped in the repository is one Zamar can read.
    const shipped = fs.readFileSync(path.join(__dirname, '../languages/index.json'), 'utf8')
    expect(readLanguageList(shipped)).toHaveLength(JSON.parse(shipped).languages.length)
  })

  it('knows which languages read right to left', () => {
    expect(isRightToLeft('ar')).toBe(true)
    expect(isRightToLeft('he-IL')).toBe(true)
    expect(isRightToLeft('es')).toBe(false)
    expect(isRightToLeft('art')).toBe(false)
  })
})
