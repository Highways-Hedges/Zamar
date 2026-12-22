import type { SystemApi } from './system'
import type { VerseChunk, Verse } from './bible'
import type { ParsedRef } from './reference'
import type { UiMode } from './words'
import type { RemoteApi } from './remote'
import type { LanguageApi, LookApi } from './languages'
import type { OverlayState, SafetyApi } from './safety'
import type { TransitionSettings } from './transitions/types'
import type { SpanFrame, SpanStatus } from './later/span-tiles'
import type { V2Api } from './v2/api'
import type { TestPatternId } from './v2/backrow'
import type { CameraFrame, CameraState } from './v2/ndi'
import type { SongUseApi } from './song-usage'
import type { TextItemRef, V1aApi } from './v1a'
import type { BroughtService } from './next/bring'
import type { ItemFx, OwnEffect } from './next/edit-fx'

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
  /** The same song in a second language, with the same part names ('' when none). */
  lyrics2: string
  /** The key the chords are written in, e.g. "G" or "Em" ('' = guess from the first chord). */
  key: string
  /** Half steps to move the chords up (+) or down (-) for this church's band. */
  transpose: number
  /** The fret the guitarist puts a capo on for this song (0 = none). */
  capo: number
}

/** Fields left out keep what the song already has (or are empty for a new song). */
export type SongInput = Omit<Song, 'id' | 'updatedAt' | 'lyrics2' | 'key' | 'transpose' | 'capo'> & {
  id?: number
  lyrics2?: string
  key?: string
  transpose?: number
  capo?: number
}

export interface SongSummary {
  id: number
  title: string
  author: string
  firstLine: string
  /** The matching lyric line when the search hit the lyrics, not the title. */
  match?: string
  /** When it was last shown in a service ("YYYY-MM-DD HH:MM"), if ever. */
  lastUsed?: string
  /** The song's tags, tidied (e.g. ["hymn", "christmas"]). */
  tags?: string[]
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
  | {
      kind: 'song'
      text: string
      footer?: string
      /** The slide's lines with the band's chords (already moved to the band's key). Never shown on the big screen. */
      chords?: string
      /** The same lines in the song's second language. */
      second?: string
      /** How the second language sits: under each line, or all together under the first. */
      secondLayout?: 'lines' | 'block'
      /** This slide's own word effect, in place of the one from Settings (src/shared/next/edit-fx.ts). */
      fx?: OwnEffect
    }
  | {
      kind: 'bible'
      chunks: VerseChunk[]
      reference: string
      footer: string
      /** The same verses from a second Bible, shown under the first. */
      parallel?: { chunks: VerseChunk[]; abbreviation: string }
      /** The same verses from a third Bible. */
      third?: { chunks: VerseChunk[]; abbreviation: string }
      /** Each Bible in its own column, side by side, instead of under each other. */
      columns?: boolean
      /** The first Bible's short name, shown at the top of its column. */
      abbreviation?: string
      /** This slide's own word effect, in place of the one from Settings. */
      fx?: OwnEffect
    }
  /** A full-screen picture. file is a name inside the library's media folder. */
  | { kind: 'image'; file: string; /** 0 to 80: how much to darken it. */ dim?: number; /** Small credit line, e.g. the photographer and licence. */ credit?: string }
  | { kind: 'video'; file: string; loop: boolean; sound: boolean; dim?: number; credit?: string }
  /** Sound only: the big screen keeps its background (and logo) while it plays. */
  | { kind: 'audio'; file: string; title: string }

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
  /** A second Bible to show the same verses from, under the first. */
  parallelBibleId?: string
  /** A third Bible to show the same verses from. */
  thirdBibleId?: string
  /** How two or three Bibles share the slide: under each other (the default) or side by side. */
  versionsLayout?: 'under' | 'side'
}

export interface MediaItemRef {
  kind: 'media'
  mediaId: number
}

/** A saved look (src/shared/v1a.ts) used for this one item instead of the usual look. */
export interface ItemLook {
  look?: string
  /** Own word effects for this one place in a service list (typed words, Bible passages). */
  fx?: ItemFx
}

export type ItemRef = (SongItemRef | BibleItemRef | MediaItemRef | PresentationItemRef | TextItemRef) & ItemLook

export type MediaKind = 'image' | 'video' | 'audio'

/** Where a picture came from. */
export type MediaSource = 'file' | 'free' | 'web' | 'ai'

/** One picture, video or sound file in the church's media collection. */
export interface MediaInfo {
  id: number
  /** File name inside the library's media folder. */
  file: string
  kind: MediaKind
  name: string
  source: MediaSource
  /** Licence name, e.g. "CC BY 4.0", "Pexels licence", or '' when unknown. */
  licence: string
  /** Credit line to show, e.g. "Photo: Jane Doe (CC BY 4.0)". */
  credit: string
  /** The page the picture came from, if any. */
  sourceUrl: string
  /** True for pictures from free-to-use libraries and AI; false for general websites. */
  freeToUse: boolean
  /** 0 to 80. */
  dim: number
  loop: boolean
  sound: boolean
  showCredit: boolean
  createdAt: string
}

export type MediaPatch = Partial<Pick<MediaInfo, 'name' | 'dim' | 'loop' | 'sound' | 'showCredit'>>

/** A picture found by the picture finder, not yet saved. */
export interface FoundPicture {
  /** Which library it came from. */
  provider: FreeProvider
  id: string
  title: string
  thumbUrl: string
  /** Full-size picture to download. */
  url: string
  pageUrl: string
  width: number
  height: number
  creator: string
  licence: string
  licenceUrl: string
  /** Unsplash: the photographer's page, for the credit Unsplash asks for. */
  creatorUrl?: string
  /** Unsplash: the address to tell Unsplash a picture was chosen (their API rules ask for this). */
  downloadLocation?: string
}

export type FreeProvider = 'openverse' | 'wikimedia' | 'pexels' | 'pixabay' | 'unsplash'

export type AiProvider = 'pollinations' | 'cloudflare'

export type AiStyle = 'photo' | 'painting' | 'watercolour' | 'simple' | 'none'

/** Keys the church pasted for picture services. Empty string = not set. */
export interface PictureKeys {
  pexels: string
  pixabay: string
  pollinations: string
  cloudflareAccount: string
  cloudflareToken: string
  /** Unsplash Access Key (not the secret key). */
  unsplash: string
}

export const EMPTY_KEYS: PictureKeys = { pexels: '', pixabay: '', pollinations: '', cloudflareAccount: '', cloudflareToken: '', unsplash: '' }

/** An AI picture that was made but not saved yet. */
export interface AiPicture {
  id: string
  /** data: URL to show it. */
  dataUrl: string
  provider: AiProvider
  prompt: string
}

export interface CropRect {
  x: number
  y: number
  width: number
  height: number
}

export interface PresentationItemRef {
  kind: 'presentation'
  presentationId: number
}

/** A slide show brought in from PowerPoint, Keynote or PDF: words in Zamar's style, or pictures of the slides. */
export type PresentationMode = 'words' | 'pictures'

export interface PresentationSlide {
  label: string
  /** Words mode: the slide's words. */
  text?: string
  /** Pictures mode: a file name inside the library's media folder. */
  file?: string
}

export interface Presentation {
  id: number
  title: string
  source: string
  mode: PresentationMode
  slides: PresentationSlide[]
  notes: string[]
  createdAt: string
}

export interface PresentationSummary {
  id: number
  title: string
  mode: PresentationMode
  slideCount: number
  /** The first picture, for a small preview. */
  thumb: string | null
  firstLine: string
}

/** How Zamar makes pictures of slides. */
export type PictureTool = 'powerpoint' | 'keynote' | 'libreoffice' | 'zamar' | 'pdf'

export interface PresentItem {
  ref: ItemRef
  title: string
  subtitle: string
  slides: Slide[]
  /** A song's key as the band plays it (after any key change), e.g. "A". */
  key?: string
  /** A song's capo fret for the guitarist, when it has chords and one is set. */
  capo?: number
  /** The saved look this item uses instead of the usual one. */
  theme?: Theme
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
  /** A looping video behind the words, inside the media folder. Wins over backgroundImage. */
  backgroundVideo: string | null
  /** 0 to 80: how much to darken the background picture or video so words stay readable. */
  backgroundDim: number
  /** 0 to 25: percent of the screen height at the bottom that words stay out of. */
  safeBottom?: number
  /** Darken a background picture by itself when the words would be hard to read on it. On unless false. */
  contrastGuard?: boolean
  /** 0 to 8: an outline round the words, in pixels on a 1080-line screen. */
  outline?: number
  outlineColor?: string
  /** Show the church logo in plain white, for dark backgrounds. */
  logoWhite?: boolean
  /** Right-to-left words (Arabic, Hebrew, Urdu, Persian): 'auto' finds out line by line. Default auto. */
  rtl?: 'auto' | 'on' | 'off'
  /** The look's accent colour, e.g. "#F2A33A": effects that recolour words use it. Left out = Zamar's gold. */
  accent?: string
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
  showVerseNumbers: true,
  backgroundVideo: null,
  backgroundDim: 0,
  safeBottom: 0,
  contrastGuard: true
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
  /** Full-screen pictures, such as PowerPoint slides. */
  onPictures: boolean
  /** Videos often carry their own branding, so this starts off. */
  onVideos: boolean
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
  onPictures: true,
  onVideos: false,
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
  /** A video or sound on screen is paused. */
  paused?: boolean
  /** Goes up by one each time the operator restarts a video or sound. */
  restart?: number
  /** Lines of the slide shown so far, when lines wait for a press of Next. Left out = all of them. */
  build?: number
  /** Rehearsing: this is the practice copy, the big screen keeps what it had. */
  rehearse?: boolean
  /** While rehearsing: what the big screen still shows. */
  onAir?: { title: string; label: string; hidden: 'black' | 'logo' | 'clear' | '' }
  /** The background picture or video is hidden; the words stay. */
  noBackground?: boolean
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
  paused: boolean
  restart: number
  /** Countdown and message drawn over the slide. */
  overlay?: OverlayState
  /** How slides change. */
  transitions?: TransitionSettings
  /** Lines shown so far, when lines wait for a press of Next. */
  build?: number
  /** Extra background darkening from the contrast guard, 0 to 80. */
  guardDim?: number
  /** Livestream only: how the caption is drawn. */
  stream?: StreamLook
  /** Joined screens only: this window's part of the wide picture (src/shared/later/span-tiles.ts). */
  span?: SpanFrame
  /** Version 2: a test pattern drawn over everything on the big screen while setting up. */
  testPattern?: TestPatternId | null
  /** Version 2: a live camera behind the words (big screen only). */
  camera?: CameraFrame | null
}

/** Can the words be read on the background? Worked out by the contrast guard. */
export interface ContrastReport {
  /** Contrast between the words and the background as it will be shown (1 to 21), or null when it cannot be measured (a video). */
  ratio: number | null
  /** 'ok', 'fixed' (Zamar darkened the picture to make it readable) or 'poor' (still hard to read). */
  state: 'ok' | 'fixed' | 'poor' | 'unknown'
  /** The darkening Zamar adds by itself, 0 to 80. */
  guardDim: number
}

/** The second screen that faces the singers and speakers. */
export interface StageSettings {
  on: boolean
  /** The display it is on, or null when none was chosen. */
  displayId: number | null
  showNext: boolean
  showClock: boolean
  /** 80 to 160: size of the words, in percent. */
  textSize: number
  /** Show the band's chords above the words, when a song has them. */
  showChords?: boolean
  /** Write chords as names (G, Am7) or as Nashville numbers (1, 2m7). Left out = names. */
  chordStyle?: 'letters' | 'numbers'
  /** For a song with a capo: write the chord shapes the guitarist plays instead of the sounding chords. */
  capoShapes?: boolean
  /** Bible slides with two or three versions: show all of them (the default) or only the first. */
  bibleVersions?: 'all' | 'first'
}

/** The other Bible versions of the slide on the big screen, for the singers' screen. */
export interface StageVersions {
  /** The first version's short name ('' when not known). */
  first: string
  others: { abbreviation: string; text: string }[]
  /** Side by side, as on the big screen, instead of under each other. */
  side: boolean
}

export const DEFAULT_STAGE: StageSettings = { on: false, displayId: null, showNext: true, showClock: true, textSize: 100, showChords: true }

export type StreamBackground = 'transparent' | 'green' | 'blue' | 'black'

/** How the words look on the livestream. */
export interface StreamLook {
  /** 'lower' = a caption in the bottom third; 'full' = the middle of the picture. */
  layout: 'lower' | 'full'
  /** What is behind the words. Transparent works in a browser source; a flat colour is for keying. */
  background: StreamBackground
  /** A dark band behind the words. */
  band: boolean
  logo: boolean
}

export interface StreamSettings extends StreamLook {
  /** Serve the caption page to streaming programs on this computer. */
  on: boolean
  port: number
  /** Also let other computers on the church network open it. */
  lan: boolean
  /** Also show it in a window, for capture cards and window capture. */
  window: boolean
  /** The display the window fills, or null for a plain window. */
  displayId: number | null
}

export const DEFAULT_STREAM: StreamSettings = { on: false, port: 4826, lan: false, window: false, displayId: null, layout: 'lower', background: 'transparent', band: false, logo: false }

export interface StreamStatus {
  settings: StreamSettings
  /** True when the page is being served right now. */
  running: boolean
  /** Why it is not running, e.g. the port is taken. */
  error: string
  /** The link to paste into the streaming program. */
  url: string
  /** The link for other computers, when that is allowed. */
  lanUrl: string
}

/** What the singers' screen shows. */
export interface StageFrame {
  settings: StageSettings
  title: string
  /** e.g. "Verse 1". */
  label: string
  /** The words on the big screen now ('' when none). */
  current: string
  nextLabel: string
  next: string
  /** Slide number and count, 1-based; 0 when nothing is showing. */
  index: number
  total: number
  /** 'black', 'logo', 'clear' or '' : what the room sees instead of the words. */
  hidden: 'black' | 'logo' | 'clear' | ''
  /** A picture, video or sound is showing: its name. */
  media: string
  /** Countdown, message and talk timer, so the people at the front see them too. */
  overlay?: OverlayState
  /** The current slide's lines with chords, when chords are turned on and the song has them. */
  chords?: string
  /** The next slide's lines with chords. */
  nextChords?: string
  /** The current slide in the song's second language. */
  second?: string
  /** The key the band plays in, e.g. "A" (shown when chords are). */
  key?: string
  /** The song's capo fret and the key whose shapes the guitarist then plays, e.g. 2 and "G". */
  capo?: number
  capoKey?: string
  /** The chords in this frame are Nashville numbers. */
  chordNumbers?: boolean
  /** A Bible slide's second and third versions, when it has them and the church wants them here. */
  versions?: StageVersions
  /** The look uses a Nastaliq font (Urdu): the singers' screen writes Urdu the same way. */
  nastaliq?: boolean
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
  /** Set while several screens are joined into one wide picture. */
  span?: SpanStatus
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

export type ImportKind = 'songs' | 'bible' | 'presentation'

/** What the person chose in the file picker: also songs from other worship programs. */
export type ImportPickKind = ImportKind | 'apps'

export interface ImportOptions {
  /** Presentations: bring in the words in Zamar's style. */
  words?: boolean
  /** Presentations: bring in each slide as a picture. */
  pictures?: boolean
  tool?: PictureTool
}

export interface ImportProgress {
  previewId: string
  done: number
  total: number
}

export interface ImportPreviewPresentation {
  title: string
  slides: number
  hidden: number
  /** What "use the words" will make: a song with parts, a slide show of words, or nothing (no words found or not readable). */
  words: { kind: 'song' | 'slides' | 'none'; title: string; parts: string; sample: string[] }
  /** Ways to make pictures on this computer, best first. Empty when none. */
  tools: PictureTool[]
  /** The choice made for this file (or the last file) before. */
  remembered: { words: boolean; pictures: boolean }
  /** Videos on the slides: how many come along, and the names of ones that cannot (linked, or a kind Zamar cannot play). */
  videos?: {
    count: number
    /** Linked videos: not inside the file. */
    missing: string[]
    /** Inside the file, but a kind Zamar cannot play or convert. */
    odd?: string[]
    /** Old-format videos (.wmv, .avi…) that are made into MP4s as the file comes in. */
    convert?: string[]
    /** Whether the video tool that converts them is on this computer yet. */
    toolReady?: boolean
  }
}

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
  presentation?: ImportPreviewPresentation
  /** A service list from another program (OpenLP, FreeShow, ProPresenter, EasyWorship): the service list that will be made. */
  service?: BroughtService
  /** Every service list that will be made, one per service file chosen (the first is `service`). */
  services?: BroughtService[]
  /** Background pictures and videos inside the files that will be added to the media collection. */
  backgrounds?: number
  errors: string[]
}

export interface ImportBatch {
  id: number
  kind: ImportKind
  label: string
  count: number
  createdAt: string
  undone: boolean
  /** Presentations: how the pictures were made, and anything the person should know. */
  tool?: PictureTool
  notes?: string[]
  /** A service list made by this import (from another program's service file). */
  serviceId?: number
  /** Every service list made, when several service files were brought in at once. */
  serviceIds?: number[]
  /** Pictures and videos this import added to the media collection. */
  mediaAdded?: number
}

/** The later features (src/shared/later and friends): each wraps this in its own typed calls. */
export interface LaterBridge {
  /** Channels start with listen:, record:, roles:, addons: or span:. */
  call<T = unknown>(channel: string, ...args: unknown[]): Promise<T>
  on<T = unknown>(channel: string, cb: (v: T) => void): () => void
}

export interface ZamarApi {
  later: LaterBridge
  /** The 15 new features (src/shared/next): channels start with bring2:, edit2:, stage2:, keep2: or guide2:. */
  next: LaterBridge
  songs: {
    search(q: string): Promise<SongSummary[]>
    get(id: number): Promise<Song | null>
    save(song: SongInput): Promise<Song>
    remove(id: number): Promise<void>
    history(id: number): Promise<SongVersion[]>
    restore(versionId: number): Promise<Song>
    /** Move the band's chords up or down; allowed during the Sunday lock. */
    moveKey(id: number, steps: number): Promise<Song | null>
  }
  /** Song history and the CCLI report (version 2). */
  songUse: SongUseApi & { onChanged(cb: () => void): () => void }
  bibles: {
    list(): Promise<BibleInfo[]>
    query(bibleId: string, q: string): Promise<BibleQueryResult>
    remove(bibleId: string): Promise<void>
  }
  items: {
    build(ref: ItemRef): Promise<PresentItem | null>
  }
  presentations: {
    search(q: string): Promise<PresentationSummary[]>
    rename(id: number, title: string): Promise<void>
    remove(id: number): Promise<void>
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
    /** Pause or play a video or sound that is on screen. */
    setPaused(paused: boolean): Promise<void>
    restartMedia(): Promise<void>
    onChange(cb: (s: LiveState) => void): () => void
  }
  displays: {
    status(): Promise<DisplayStatus>
    choose(id: number): Promise<void>
    setProjector(on: boolean): Promise<void>
    onChange(cb: (s: DisplayStatus) => void): () => void
  }
  transitions: {
    get(): Promise<TransitionSettings>
    set(t: TransitionSettings): Promise<TransitionSettings>
    onChange(cb: (t: TransitionSettings) => void): () => void
    /** True once this computer could not keep up and Zamar switched to plain fades. */
    slow(): Promise<boolean>
    onSlow(cb: (slow: boolean) => void): () => void
    /** Try the chosen effects again after a fallback. */
    retry(): Promise<void>
  }
  outputs: {
    stage(): Promise<StageSettings>
    setStage(patch: Partial<StageSettings>): Promise<StageSettings>
    stream(): Promise<StreamStatus>
    setStream(patch: Partial<StreamSettings>): Promise<StreamStatus>
    onStream(cb: (s: StreamStatus) => void): () => void
    copyStreamLink(lan: boolean): Promise<void>
    /** Is the background readable behind the words? */
    contrast(): Promise<ContrastReport>
    onContrast(cb: (c: ContrastReport) => void): () => void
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
  media: {
    list(q: string): Promise<MediaInfo[]>
    get(id: number): Promise<MediaInfo | null>
    /** Choose files from the computer. Returns what was added. */
    pick(): Promise<MediaInfo[]>
    update(id: number, patch: MediaPatch): Promise<MediaInfo | null>
    remove(id: number): Promise<void>
    /** Save a cropped copy that fits the screen shape; the item then uses it. */
    crop(id: number, rect: CropRect): Promise<MediaInfo | null>
    /** Use this picture or video behind every song and verse. */
    useAsBackground(id: number): Promise<Theme>
    /** A picture, video or sound was added from outside the main window (e.g. the web browser). */
    onAdded(cb: (m: MediaInfo) => void): () => void
  }
  finder: {
    keys(): Promise<PictureKeys>
    setKeys(patch: Partial<PictureKeys>): Promise<PictureKeys>
    search(provider: FreeProvider, q: string, page: number): Promise<FoundPicture[]>
    save(p: FoundPicture): Promise<MediaInfo>
    /** Open the built-in web browser on Google Images (or a search for q). */
    openBrowser(q: string): Promise<void>
    ai(provider: AiProvider, description: string, count: number, style: AiStyle): Promise<AiPicture[]>
    saveAi(id: string, name: string): Promise<MediaInfo>
    openLink(url: string): Promise<void>
  }
  importer: {
    pick(kind: ImportPickKind): Promise<ImportPreview | null>
    /** Files dropped on the window. */
    openPaths(paths: string[]): Promise<ImportPreview | null>
    /** The path of a dropped file. */
    pathForFile(file: File): string
    pasteText(text: string): Promise<ImportPreview>
    commit(previewId: string, keys: number[], options?: ImportOptions): Promise<ImportBatch>
    onProgress(cb: (p: ImportProgress) => void): () => void
    batches(): Promise<ImportBatch[]>
    undo(batchId: number): Promise<void>
  }
  /** The phone remote. */
  remote: RemoteApi
  /** The colours of the Zamar window itself. */
  look: LookApi
  language: LanguageApi
  /** Sunday safety: lock, check before the service, countdown, service file, lost files. */
  safety: SafetyApi
  /** Version 1 live-operation leftovers: typed slides, rehearse, tags, saved looks (src/shared/v1a.ts). */
  v1a: V1aApi
  app: {
    version(): Promise<string>
    libraryPath(): Promise<string>
    openLibrary(): Promise<void>
    recovered(): Promise<boolean>
  }
  /** Shortcuts, moving the folder, backups and the new-version note (src/shared/system.ts). */
  system: SystemApi
  /** Version 2 integrations (src/shared/v2). */
  v2: V2Api
}

export interface ProjectorApi {
  onFrame(cb: (f: ProjectorFrame) => void): () => void
  ready(): void
  /** This screen could not keep up with the chosen transitions. */
  slow(): void
  /** Version 2: whether the camera behind the words is showing. */
  camera?(state: CameraState): void
}

export interface StageApi {
  onFrame(cb: (f: StageFrame) => void): () => void
  ready(): void
}

/** The built-in web browser's toolbar. */
export interface BrowserState {
  url: string
  title: string
  canBack: boolean
  canForward: boolean
  loading: boolean
  /** A short note for the person, e.g. "Saved". */
  message: string
  messageKind: 'ok' | 'error' | ''
}

export interface BrowserToolbarApi {
  go(text: string): void
  back(): void
  forward(): void
  reload(): void
  usePicture(): void
  onState(cb: (s: BrowserState) => void): () => void
}
