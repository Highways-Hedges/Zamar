// Bible verses found by listening to the preacher: words, help pages and shared shapes.
// Kept in its own file so the other "later" features never clash with it.
//
// How it works: the operator window hears the microphone, a Web Worker turns speech into
// text with Whisper (transformers.js, on this computer), the main process spots
// references (listen-spot.ts) and quoted verses (listen-quote.ts) in the text and the
// cards (listen-list.ts) offer them. Nothing goes on the big screen unless the operator
// presses Show. The speech model is a one-time download kept in the library folder.

import type { Word } from '../words'
import type { HelpTopic } from '../help'
import type { ParsedRef } from '../reference'
import type { Sensitivity } from './listen-spot'

const same = (text: string): Word => ({ pro: text, simple: text })

// ---------------------------------------------------------------- the listening pack

/**
 * The WebAssembly runtime that runs the model comes with Zamar itself (it is part of
 * @huggingface/transformers, about 4 MB in the installer once compressed), so its version
 * always matches. Only the speech model is downloaded.
 */
export const RUNTIME_PREFIX = 'ort-wasm-simd-threaded.asyncify'

export type ListenModelId = 'tiny.en' | 'base.en' | 'base'

export interface ListenModel {
  id: ListenModelId
  /** Where it comes from on huggingface.co. */
  repo: string
  /** Only understands English (smaller and better at English). */
  english: boolean
  /** Download size in MB, roughly (the speech model only). */
  mb: number
}

export const MODELS: Record<ListenModelId, ListenModel> = {
  'tiny.en': { id: 'tiny.en', repo: 'Xenova/whisper-tiny.en', english: true, mb: 43 },
  'base.en': { id: 'base.en', repo: 'Xenova/whisper-base.en', english: true, mb: 79 },
  base: { id: 'base', repo: 'Xenova/whisper-base', english: false, mb: 79 }
}

/** The files transformers.js reads for a Whisper model run on the CPU with 8-bit weights. */
export const MODEL_FILES = [
  'config.json',
  'generation_config.json',
  'preprocessor_config.json',
  'tokenizer.json',
  'tokenizer_config.json',
  'onnx/encoder_model_quantized.onnx',
  'onnx/decoder_model_merged_quantized.onnx'
]

export function modelFileUrl(m: ListenModel, file: string): string {
  return `https://huggingface.co/${m.repo}/resolve/main/${file}`
}

/** Download size in MB, roughly. */
export function packMb(id: ListenModelId): number {
  return MODELS[id].mb
}

// ---------------------------------------------------------------- settings and status

export interface ListenSettings {
  /** The microphone or line in ('' is the computer's default). */
  deviceId: string
  model: ListenModelId
  /** For the many-language model: the language spoken ('' lets it guess). */
  language: string
  sensitivity: Sensitivity
  /** Show the words heard under the cards (Pro). */
  showTranscript: boolean
}

export const DEFAULT_LISTEN: ListenSettings = {
  deviceId: '',
  // Good with numbers and names on an ordinary laptop; tiny.en is there for slow computers.
  model: 'base.en',
  language: 'en',
  sensitivity: 'normal',
  showTranscript: false
}

export interface ListenDownload {
  model: ListenModelId
  done: number
  total: number
  /** Set when it stopped without finishing. */
  error?: string
  finished?: boolean
}

export interface ListenStatus {
  settings: ListenSettings
  /** Which models are downloaded. */
  installed: ListenModelId[]
  download: ListenDownload | null
  /** Started with ZAMAR_LISTEN_TEST=1: the test hook for feeding words is on. */
  test: boolean
}

/** What the operator window sends after each piece of speech. */
export interface HeardInput {
  /** The words before this piece (a little context), and the new words. */
  before: string
  text: string
  bibleId: string
  last: ParsedRef | null
  sensitivity: Sensitivity
}

export interface HeardSuggestion {
  bibleId: string
  ref: ParsedRef
  label: string
  preview: string
  score: number
  how: 'said' | 'quote' | 'relative'
  heard: string
}

export const LANGUAGES: [string, string][] = [
  ['en', 'English'],
  ['es', 'Español'],
  ['fr', 'Français'],
  ['pt', 'Português'],
  ['de', 'Deutsch'],
  ['nl', 'Nederlands'],
  ['it', 'Italiano'],
  ['sw', 'Kiswahili'],
  ['ko', '한국어'],
  ['zh', '中文'],
  ['ru', 'Русский'],
  ['uk', 'Українська'],
  ['pl', 'Polski'],
  ['ro', 'Română'],
  ['id', 'Bahasa Indonesia'],
  ['tl', 'Tagalog'],
  ['hi', 'हिन्दी'],
  ['ar', 'العربية'],
  ['', 'Guess']
]

// ---------------------------------------------------------------- words

export const LISTEN_WORDS = {
  'listen.button': { pro: 'Listen', simple: 'Listen for Bible verses' },
  'listen.buttonOn': { pro: 'Listening', simple: 'Listening for verses' },
  'listen.buttonHint': { pro: 'Suggest verses the preacher mentions', simple: 'Suggests verses. You choose what to show.' },
  'listen.stop': { pro: 'Stop listening', simple: 'Stop listening' },
  'listen.level': same('Sound level'),
  'listen.title': { pro: 'Heard verses', simple: 'Verses the preacher said' },
  'listen.empty': {
    pro: 'Listening. References and quoted verses appear here; nothing goes on screen until you press Show.',
    simple: 'Listening. Verses the preacher mentions show up here. Nothing goes on the big screen until you press Show.'
  },
  'listen.show': { pro: 'Show', simple: 'Show on screen' },
  'listen.add': same('Add to list'),
  'listen.added': same('Added'),
  'listen.dismiss': same('Remove'),
  'listen.clearAll': { pro: 'Clear all', simple: 'Remove all' },
  'listen.soundsLike': same('Sounds like {ref}'),
  'listen.follows': same('{ref} (next)'),
  'listen.heard': same('Heard: “{words}”'),
  'listen.loading': same('Getting ready to listen…'),
  'listen.needPack': {
    pro: 'The listening pack is not downloaded yet. It is a one-time download; after that it works without internet.',
    simple: 'First get the listening pack. It needs internet once, then works without it.'
  },
  'listen.getPack': same('Get the listening pack ({size} MB)'),
  'listen.downloading': same('Downloading the listening pack… {pct}%'),
  'listen.cancel': same('Stop download'),
  'listen.packReady': { pro: 'Listening pack ready. Works offline.', simple: 'Listening pack ready. No internet needed now.' },
  'listen.packFailed': {
    pro: 'The download did not finish ({error}). Check the internet connection and try again.',
    simple: 'The download did not finish. Check the internet and try again.'
  },
  'listen.noMic': {
    pro: 'No microphone or sound input found. Plug one in (or connect the sound desk) and try again.',
    simple: 'No microphone found. Plug one in, or connect the sound desk, then try again.'
  },
  'listen.micDenied': {
    pro: 'Zamar is not allowed to use the microphone. Allow it in the computer’s privacy settings, then try again.',
    simple: 'Zamar may not use the microphone. Allow it in the computer’s privacy settings, then try again.'
  },
  'listen.failed': {
    pro: 'Listening stopped: {error}',
    simple: 'Listening stopped because of a problem. Try again, or restart Zamar.'
  },
  'listen.behind': {
    pro: 'This computer cannot keep up, so some speech is skipped. The smaller listening pack (Settings) is faster.',
    simple: 'This computer is a bit slow, so some words are missed.'
  },
  'listen.quiet': {
    pro: 'No sound for a while. Check the microphone or input in Settings.',
    simple: 'Zamar hears nothing. Check that the microphone is plugged in and turned up.'
  },
  'listen.privacy': {
    pro: 'Speech is turned into text on this computer. Sound is never saved or sent anywhere.',
    simple: 'Everything happens on this computer. Sound is never saved or sent anywhere.'
  },
  'listen.settings.title': { pro: 'Listening for Bible verses', simple: 'Listen for Bible verses' },
  'listen.settings.intro': {
    pro: 'Zamar listens to the preacher and suggests the verses mentioned or quoted. It only suggests: you choose what is shown.',
    simple: 'Zamar listens to the preacher and suggests the verses mentioned. You still choose what is shown.'
  },
  'listen.pro.mic': same('Microphone or sound input'),
  'listen.pro.micDefault': same('The computer’s default'),
  'listen.pro.micRefresh': same('Look again'),
  'listen.pro.model': same('Listening pack'),
  'listen.pro.model.tiny.en': same('Small and fast, English (about {size} MB)'),
  'listen.pro.model.base.en': same('Better, English (about {size} MB) – recommended'),
  'listen.pro.model.base': same('Many languages (about {size} MB)'),
  'listen.pro.installed': same('downloaded'),
  'listen.pro.remove': same('Delete this pack'),
  'listen.pro.language': same('Language spoken'),
  'listen.pro.languageHint': same('Book names are understood in English and in the language of the Bible you have chosen.'),
  'listen.pro.sensitivity': same('How eager to suggest'),
  'listen.pro.sensitivity.careful': same('Only clear references (John 3:16)'),
  'listen.pro.sensitivity.normal': same('Normal'),
  'listen.pro.sensitivity.eager': same('Also likely ones (John 3, quotes)'),
  'listen.pro.showTranscript': same('Show the words heard (live transcript)'),
  'listen.pro.transcript': same('Heard just now'),
  'help.listen.title': same('Bible verses by listening'),
  'help.listen.body': {
    pro:
      'Press Listen in the top bar. Zamar listens to the preacher through a microphone (or the sound desk’s line in) and shows cards for the Bible references said, like “John three sixteen”, and for verses quoted without a reference (“Sounds like…”). Press Show to put one on the big screen, or Add to list. Nothing is shown by itself.\n' +
      'The first time, press “Get the listening pack”: a one-time download of the speech model (about 45 to 80 MB). After that it works with no internet. Speech is turned into text on this computer; sound is never saved or sent anywhere.\n' +
      'In Settings (Pro) choose the microphone, the pack (small and fast, better, or many languages), how eager it is to suggest, and whether to see the words heard. On a slow computer some speech is skipped rather than slowing Zamar down: the small pack helps.',
    simple:
      'Press “Listen for Bible verses” at the top. Zamar listens to the preacher and shows a card for each verse mentioned.\n' +
      'Press Show on screen to show a verse, or Add to list. Nothing is shown unless you press it.\n' +
      'The first time, press “Get the listening pack”. It needs internet once. After that it works without internet.\n' +
      'You need a microphone, or a cable from the sound desk. Sound is never saved or sent anywhere.'
  }
} satisfies Record<string, Word>

export const LISTEN_HELP: HelpTopic[] = [
  {
    id: 'listen',
    title: 'help.listen.title',
    body: 'help.listen.body',
    also: 'listen listening microphone mic speech sermon preacher voice transcribe transcript whisper automatic suggest verse reference offline sound desk'
  }
]
