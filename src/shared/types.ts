import type { VerseChunk, Verse } from './bible'
import type { ParsedRef } from './reference'
import type { UiMode } from './words'

export interface Song {
  id: number
  title: string
  author: string
  copyright: string
  ccli: string
  tags: string
  lyrics: string
  arrangement: string
  linesPerSlide: number
  updatedAt: string
}

export type SongInput = Omit<Song, 'id' | 'updatedAt'> & { id?: number }

export interface SongSummary {
  id: number
  title: string
  author: string
  firstLine: string
  /** The matching lyric line when the search hit the lyrics, not the title. */
  match?: string
}

export interface SongVersion {
  id: number
  songId: number
  savedAt: string
  title: string
  lyrics: string
}

export interface BibleInfo {
  id: string
  name: string
  abbreviation: string
  language: string
  copyright: string
  bundled: boolean
  books: { code: string; name: string; chapters: number }[]
}

export type SlideContent =
  | { kind: 'song'; text: string; footer?: string }
  | { kind: 'bible'; chunks: VerseChunk[]; reference: string; footer: string }

export interface Slide {
  label: string
  content: SlideContent
}

export interface SongItemRef {
  kind: 'song'
  songId: number
}

export interface BibleItemRef {
  kind: 'bible'
  bibleId: string
  ref: ParsedRef
}

export type ItemRef = SongItemRef | BibleItemRef

export interface PresentItem {
  ref: ItemRef
  title: string
  subtitle: string
  slides: Slide[]
}

export interface Theme {
  fontFamily: string
  /** Largest text size in pixels on a 1080-pixel-tall screen; text shrinks to fit. */
  maxFontSize: number
  color: string
  shadow: boolean
  background: string
  /** File name inside the library's media folder. */
  backgroundImage: string | null
  align: 'center' | 'left'
  bibleMaxChars: number
  showVerseNumbers: boolean
}

export const DEFAULT_THEME: Theme = {
  fontFamily: '"Inter Variable", Inter, "Segoe UI", "Helvetica Neue", Arial, sans-serif',
  maxFontSize: 84,
  color: '#FFFFFF',
  shadow: true,
  background: '#0B1A2E',
  backgroundImage: null,
  align: 'center',
  bibleMaxChars: 260,
  showVerseNumbers: true
}

/** The church logo and where it sits on slides. */
export interface LogoSettings {
  /** File name inside the library's media folder, or null when no logo was added. */
  file: string | null
  /** Show the small logo on slides. */
  show: boolean
  /** t/b = top/bottom, l/c/r = left/centre/right. */
  position: 'tl' | 'tc' | 'tr' | 'bl' | 'bc' | 'br'
  size: 's' | 'm' | 'l'
  /** 20 to 100. */
  opacity: number
  onSongs: boolean
  onBible: boolean
  /** Also when the words are hidden or nothing is showing. */
  onClear: boolean
}

export const DEFAULT_LOGO: LogoSettings = {
  file: null,
  show: true,
  position: 'br',
  size: 'm',
  opacity: 80,
  onSongs: true,
  onBible: true,
  onClear: true
}

/** What a slide needs to draw the logo. */
export interface LogoFrame {
  url: string
  settings: LogoSettings
}

export interface LiveState {
  item: PresentItem | null
  index: number
  black: boolean
  clear: boolean
  /** The big screen shows the church logo alone. */
  logo: boolean
  /** The service item this came from, so the service list can highlight it. */
  serviceItemId: number | null
}

export interface StageSize {
  width: number
  height: number
}

export interface ProjectorFrame {
  slide: SlideContent | null
  black: boolean
  clear: boolean
  theme: Theme
  backgroundUrl: string | null
  logo: LogoFrame | null
  /** Show the logo alone, full screen. */
  logoScreen: boolean
}

export interface DisplayInfo {
  id: number
  label: string
  width: number
  height: number
  primary: boolean
}

export interface DisplayStatus {
  displays: DisplayInfo[]
  /** The display chosen for the projector, if the user picked one. */
  chosenId: number | null
  /** The display the projector window is on right now, or null when it is closed. */
  activeId: number | null
  projectorOn: boolean
  stage: StageSize
}

export interface Service {
  id: number
  name: string
  date: string
}

export interface ServiceItem {
  id: number
  serviceId: number
  position: number
  ref: ItemRef
  title: string
}

export interface BibleLookupResult {
  kind: 'passage'
  bibleId: string
  ref: ParsedRef
  label: string
  verses: Verse[]
}

export interface BibleSearchResult {
  kind: 'search'
  bibleId: string
  hits: { ref: ParsedRef; label: string; text: string }[]
}

export type BibleQueryResult = BibleLookupResult | BibleSearchResult | { kind: 'none'; message: string }

export type ImportKind = 'songs' | 'bible'

export interface ImportPreviewSong {
  key: number
  title: string
  sections: string
  copyright: string
  status: 'new' | 'duplicate' | 'error'
  message?: string
  sourceFile: string
}

export interface ImportPreview {
  id: string
  kind: ImportKind
  files: string[]
  songs: ImportPreviewSong[]
  bible?: { name: string; abbreviation: string; language: string; copyright: string; books: number; verses: number; duplicateOf?: string }
  errors: string[]
}

export interface ImportBatch {
  id: number
  kind: ImportKind
  label: string
  count: number
  createdAt: string
  undone: boolean
}

export interface ZamarApi {
  songs: {
    search(q: string): Promise<SongSummary[]>
    get(id: number): Promise<Song | null>
    save(song: SongInput): Promise<Song>
    remove(id: number): Promise<void>
    history(id: number): Promise<SongVersion[]>
    restore(versionId: number): Promise<Song>
  }
  bibles: {
    list(): Promise<BibleInfo[]>
    query(bibleId: string, q: string): Promise<BibleQueryResult>
    remove(bibleId: string): Promise<void>
  }
  items: {
    build(ref: ItemRef): Promise<PresentItem | null>
  }
  services: {
    list(): Promise<Service[]>
    create(name: string): Promise<Service>
    rename(id: number, name: string): Promise<void>
    remove(id: number): Promise<void>
    items(serviceId: number): Promise<ServiceItem[]>
    add(serviceId: number, ref: ItemRef, title: string): Promise<ServiceItem[]>
    move(itemId: number, delta: number): Promise<ServiceItem[]>
    removeItem(itemId: number): Promise<ServiceItem[]>
  }
  live: {
    get(): Promise<LiveState>
    show(item: PresentItem, index: number, serviceItemId: number | null): Promise<void>
    go(index: number): Promise<void>
    step(delta: number): Promise<void>
    setBlack(on: boolean): Promise<void>
    setClear(on: boolean): Promise<void>
    setLogo(on: boolean): Promise<void>
    onChange(cb: (s: LiveState) => void): () => void
  }
  displays: {
    status(): Promise<DisplayStatus>
    choose(id: number): Promise<void>
    setProjector(on: boolean): Promise<void>
    onChange(cb: (s: DisplayStatus) => void): () => void
  }
  settings: {
    theme(): Promise<Theme>
    setTheme(t: Theme): Promise<Theme>
    pickBackground(): Promise<Theme>
    clearBackground(): Promise<Theme>
    onTheme(cb: (t: Theme) => void): () => void
    mediaUrl(file: string): string
    logo(): Promise<LogoSettings>
    setLogo(patch: Partial<LogoSettings>): Promise<LogoSettings>
    pickLogo(): Promise<LogoSettings>
    removeLogo(): Promise<LogoSettings>
    onLogo(cb: (l: LogoSettings) => void): () => void
    /** null until the person has answered the first-launch question. */
    mode(): Promise<UiMode | null>
    setMode(mode: UiMode): Promise<UiMode>
  }
  importer: {
    pick(kind: ImportKind): Promise<ImportPreview | null>
    pasteText(text: string): Promise<ImportPreview>
    commit(previewId: string, keys: number[]): Promise<ImportBatch>
    batches(): Promise<ImportBatch[]>
    undo(batchId: number): Promise<void>
  }
  app: {
    version(): Promise<string>
    libraryPath(): Promise<string>
    openLibrary(): Promise<void>
    recovered(): Promise<boolean>
  }
}

export interface ProjectorApi {
  onFrame(cb: (f: ProjectorFrame) => void): () => void
  ready(): void
}
