// Words for the v1 leftovers, area "editor". Spread into WORDS in words.ts.
// Each entry needs pro and simple versions (see tests/words.test.ts).
export const V1B_EDITOR_WORDS = {
  // ---- song editor: undo and redo
  'editor.undo': { pro: '↶ Undo', simple: '↶ Undo' },
  'editor.redo': { pro: '↷ Redo', simple: '↷ Redo' },
  'editor.undoHint': { pro: 'Undo ({key}+Z)', simple: 'Take back the last change ({key}+Z)' },
  'editor.redoHint': { pro: 'Redo ({key}+Shift+Z)', simple: 'Put the change back ({key}+Shift+Z)' },
  // ---- right-to-left words (Settings, Pro)
  'settings.rtl': { pro: 'Right-to-left', simple: 'Right-to-left writing' },
  'settings.rtlAuto': { pro: 'Auto (per line)', simple: 'Find out by itself' },
  'settings.rtlOn': { pro: 'Always', simple: 'Always' },
  'settings.rtlOff': { pro: 'Never', simple: 'Never' },
  'settings.rtlHint': {
    pro: 'Arabic, Hebrew, Urdu and Persian lines read right to left. Auto detects each line.',
    simple: 'Arabic, Hebrew, Urdu and Persian read from right to left. Zamar finds these lines by itself.'
  },
  // ---- Bible in two or three translations
  'bible.third': { pro: 'Third translation', simple: 'Third Bible' },
  'bible.layout': { pro: 'Translations layout', simple: 'Show the Bibles' },
  'bible.layoutUnder': { pro: 'Stacked', simple: 'Under each other' },
  'bible.layoutSide': { pro: 'Side by side (columns)', simple: 'Side by side' }
} satisfies Record<string, { pro: string; simple: string }>
