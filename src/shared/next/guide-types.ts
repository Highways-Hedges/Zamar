// What the translation editor's screen and the main process say to each other.
import type { Word } from '../words'
import type { LanguageChanges, TextProblem } from './guide-translate'

export interface TranslationOpen {
  code: string
  name: string
  words: Record<string, Partial<Word>>
  changes: LanguageChanges
  /** Zamar is showing this language now. */
  inUse: boolean
}

export type TranslationSaved =
  | { problem: TextProblem | 'missing' }
  | { problem: null; text: string; mine: boolean; changed: number; done: number; total: number }
