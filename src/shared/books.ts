// The 66 books of the Protestant canon, with USFM codes, English names,
// chapter counts and common abbreviations. Imported Bibles map their own
// book names onto these codes, so references typed in other languages can
// be matched through the Bible's own book names as well.

export interface BookInfo {
  code: string
  num: number
  name: string
  chapters: number
  aliases: string[]
}

const RAW: [string, string, number, string[]][] = [
  ['GEN', 'Genesis', 50, ['gen', 'ge', 'gn']],
  ['EXO', 'Exodus', 40, ['exo', 'ex', 'exod']],
  ['LEV', 'Leviticus', 27, ['lev', 'le', 'lv']],
  ['NUM', 'Numbers', 36, ['num', 'nu', 'nm', 'nb']],
  ['DEU', 'Deuteronomy', 34, ['deut', 'deu', 'de', 'dt']],
  ['JOS', 'Joshua', 24, ['josh', 'jos', 'jsh']],
  ['JDG', 'Judges', 21, ['judg', 'jdg', 'jg', 'jdgs']],
  ['RUT', 'Ruth', 4, ['ruth', 'rth', 'ru']],
  ['1SA', '1 Samuel', 31, ['1sam', '1sa', '1sm', '1s']],
  ['2SA', '2 Samuel', 24, ['2sam', '2sa', '2sm', '2s']],
  ['1KI', '1 Kings', 22, ['1kgs', '1ki', '1kin', '1k']],
  ['2KI', '2 Kings', 25, ['2kgs', '2ki', '2kin', '2k']],
  ['1CH', '1 Chronicles', 29, ['1chr', '1ch', '1chron']],
  ['2CH', '2 Chronicles', 36, ['2chr', '2ch', '2chron']],
  ['EZR', 'Ezra', 10, ['ezra', 'ezr', 'ez']],
  ['NEH', 'Nehemiah', 13, ['neh', 'ne']],
  ['EST', 'Esther', 10, ['esth', 'est', 'es']],
  ['JOB', 'Job', 42, ['job', 'jb']],
  ['PSA', 'Psalms', 150, ['ps', 'psa', 'psalm', 'pss', 'psm', 'pslm']],
  ['PRO', 'Proverbs', 31, ['prov', 'pro', 'prv', 'pr']],
  ['ECC', 'Ecclesiastes', 12, ['eccl', 'ecc', 'eccles', 'qoh']],
  ['SNG', 'Song of Solomon', 8, ['song', 'sos', 'sng', 'songofsongs', 'canticles', 'ss']],
  ['ISA', 'Isaiah', 66, ['isa', 'is']],
  ['JER', 'Jeremiah', 52, ['jer', 'je', 'jr']],
  ['LAM', 'Lamentations', 5, ['lam', 'la']],
  ['EZK', 'Ezekiel', 48, ['ezek', 'ezk', 'eze']],
  ['DAN', 'Daniel', 12, ['dan', 'da', 'dn']],
  ['HOS', 'Hosea', 14, ['hos', 'ho']],
  ['JOL', 'Joel', 3, ['joel', 'jl', 'jol']],
  ['AMO', 'Amos', 9, ['amos', 'am', 'amo']],
  ['OBA', 'Obadiah', 1, ['obad', 'ob', 'oba']],
  ['JON', 'Jonah', 4, ['jonah', 'jnh', 'jon']],
  ['MIC', 'Micah', 7, ['mic', 'mc']],
  ['NAM', 'Nahum', 3, ['nah', 'na', 'nam']],
  ['HAB', 'Habakkuk', 3, ['hab', 'hb']],
  ['ZEP', 'Zephaniah', 3, ['zeph', 'zep', 'zp']],
  ['HAG', 'Haggai', 2, ['hag', 'hg']],
  ['ZEC', 'Zechariah', 14, ['zech', 'zec', 'zc']],
  ['MAL', 'Malachi', 4, ['mal', 'ml']],
  ['MAT', 'Matthew', 28, ['matt', 'mat', 'mt']],
  ['MRK', 'Mark', 16, ['mark', 'mrk', 'mk', 'mr']],
  ['LUK', 'Luke', 24, ['luke', 'luk', 'lk']],
  ['JHN', 'John', 21, ['john', 'jhn', 'jn', 'joh']],
  ['ACT', 'Acts', 28, ['acts', 'act', 'ac']],
  ['ROM', 'Romans', 16, ['rom', 'ro', 'rm']],
  ['1CO', '1 Corinthians', 16, ['1cor', '1co']],
  ['2CO', '2 Corinthians', 13, ['2cor', '2co']],
  ['GAL', 'Galatians', 6, ['gal', 'ga']],
  ['EPH', 'Ephesians', 6, ['eph', 'ephes']],
  ['PHP', 'Philippians', 4, ['phil', 'php', 'pp']],
  ['COL', 'Colossians', 4, ['col', 'co']],
  ['1TH', '1 Thessalonians', 5, ['1thess', '1th', '1thes']],
  ['2TH', '2 Thessalonians', 3, ['2thess', '2th', '2thes']],
  ['1TI', '1 Timothy', 6, ['1tim', '1ti', '1tm']],
  ['2TI', '2 Timothy', 4, ['2tim', '2ti', '2tm']],
  ['TIT', 'Titus', 3, ['titus', 'tit', 'ti']],
  ['PHM', 'Philemon', 1, ['philem', 'phm', 'phlm']],
  ['HEB', 'Hebrews', 13, ['heb']],
  ['JAS', 'James', 5, ['jas', 'jm', 'jam']],
  ['1PE', '1 Peter', 5, ['1pet', '1pe', '1pt', '1p']],
  ['2PE', '2 Peter', 3, ['2pet', '2pe', '2pt', '2p']],
  ['1JN', '1 John', 5, ['1john', '1jn', '1jhn', '1jo']],
  ['2JN', '2 John', 1, ['2john', '2jn', '2jhn', '2jo']],
  ['3JN', '3 John', 1, ['3john', '3jn', '3jhn', '3jo']],
  ['JUD', 'Jude', 1, ['jude', 'jud', 'jd']],
  ['REV', 'Revelation', 22, ['rev', 're', 'rv', 'revelations', 'apocalypse']]
]

export const BOOKS: BookInfo[] = RAW.map(([code, name, chapters, aliases], i) => ({
  code,
  num: i + 1,
  name,
  chapters,
  aliases
}))

export const BOOK_BY_CODE: Record<string, BookInfo> = Object.fromEntries(BOOKS.map((b) => [b.code, b]))

/** Lower-case, strip accents, spaces and dots; turn leading roman numerals or words into digits. */
export function normalizeBookName(s: string): string {
  let t = s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
  t = t.replace(/^(iii|third|3rd)\b\.?\s*/, '3').replace(/^(ii|second|2nd)\b\.?\s*/, '2').replace(/^(i|first|1st)\b\.?\s*/, '1')
  return t.replace(/[\s.\-_']/g, '')
}

/** OSIS and other common book ids mapped to USFM codes. */
const OSIS_TO_USFM: Record<string, string> = {
  Gen: 'GEN', Exod: 'EXO', Lev: 'LEV', Num: 'NUM', Deut: 'DEU', Josh: 'JOS', Judg: 'JDG', Ruth: 'RUT',
  '1Sam': '1SA', '2Sam': '2SA', '1Kgs': '1KI', '2Kgs': '2KI', '1Chr': '1CH', '2Chr': '2CH', Ezra: 'EZR',
  Neh: 'NEH', Esth: 'EST', Job: 'JOB', Ps: 'PSA', Prov: 'PRO', Eccl: 'ECC', Song: 'SNG', Isa: 'ISA',
  Jer: 'JER', Lam: 'LAM', Ezek: 'EZK', Dan: 'DAN', Hos: 'HOS', Joel: 'JOL', Amos: 'AMO', Obad: 'OBA',
  Jonah: 'JON', Mic: 'MIC', Nah: 'NAM', Hab: 'HAB', Zeph: 'ZEP', Hag: 'HAG', Zech: 'ZEC', Mal: 'MAL',
  Matt: 'MAT', Mark: 'MRK', Luke: 'LUK', John: 'JHN', Acts: 'ACT', Rom: 'ROM', '1Cor': '1CO', '2Cor': '2CO',
  Gal: 'GAL', Eph: 'EPH', Phil: 'PHP', Col: 'COL', '1Thess': '1TH', '2Thess': '2TH', '1Tim': '1TI',
  '2Tim': '2TI', Titus: 'TIT', Phlm: 'PHM', Heb: 'HEB', Jas: 'JAS', '1Pet': '1PE', '2Pet': '2PE',
  '1John': '1JN', '2John': '2JN', '3John': '3JN', Jude: 'JUD', Rev: 'REV'
}

export function osisToCode(osis: string): string | undefined {
  return OSIS_TO_USFM[osis]
}

/** Find a book code from any name, abbreviation, OSIS id or USFM code. */
export function lookupBookCode(name: string): string | undefined {
  const upper = name.trim().toUpperCase()
  if (BOOK_BY_CODE[upper]) return upper
  const osis = OSIS_TO_USFM[name.trim()]
  if (osis) return osis
  const n = normalizeBookName(name)
  for (const b of BOOKS) {
    if (normalizeBookName(b.name) === n || b.aliases.includes(n)) return b.code
  }
  return undefined
}
