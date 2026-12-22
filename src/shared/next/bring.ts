// Piece A, "Bringing things in": service lists from OpenLP, FreeShow and ProPresenter; Bible passages and backgrounds from EasyWorship and ProPresenter; more SWORD verse numberings.
// This piece's words and help pages. Only this piece edits this file.
// Each word needs pro and simple versions (see tests/words.test.ts).
import type { HelpTopic } from '../help'

const word = <T extends Record<string, { pro: string; simple: string }>>(w: T): T => w

/** One line of a service list that is about to be brought in from another program. */
export interface BroughtLine {
  kind: 'song' | 'bible' | 'media' | 'text' | 'slides'
  title: string
  /**
   * How a Bible passage comes in: from the same Bible in Zamar ('same'), as
   * typed slides with the other program's own words because Zamar has no such
   * Bible ('typed'), or from another Bible in Zamar ('other').
   */
  passage?: 'same' | 'typed' | 'other'
  /** The Zamar Bible a passage will use, by its short name. */
  bible?: string
  /** Media: picture, video or sound. */
  media?: 'image' | 'video' | 'audio'
  /** A slide show file (PowerPoint): how many slides, when known. */
  slides?: number
}

/** The service list an import will make, shown before anything is saved. */
export interface BroughtService {
  name: string
  items: number
  skipped: string[]
  /** Every item in order. Missing for lists from before this was added. */
  lines?: BroughtLine[]
}

export const BRING_WORDS = word({
  'bring.appsHint': {
    pro: 'OpenLP, FreeShow, EasyWorship 6 and 7, ProPresenter 4 to 7: songs and whole service lists',
    simple: 'Songs and whole service lists from OpenLP, FreeShow, EasyWorship and ProPresenter'
  },
  'bring.appsHelp': {
    pro: 'Service lists: OpenLP service file (.osz), FreeShow project (.project), ProPresenter 7 playlist (.proPlaylist), ProPresenter 6 playlist (.pro6plx), EasyWorship schedule (.ewsx). Several at once is fine. Songs only: OpenLP songs.sqlite, EasyWorship Songs.db with SongWords.db, ProPresenter .pro, .pro6 or .proBundle, FreeShow .show.',
    simple: 'Choose the service file you saved from the other program. Its songs, verses and pictures come along.'
  },
  'bring.listTitle': {
    pro: 'Becomes the service order “{name}” ({n} items)',
    simple: 'You get a list for the service called “{name}” ({n} parts)'
  },
  'bring.kind.song': { pro: 'Song', simple: 'Song' },
  'bring.kind.bible': { pro: 'Bible passage', simple: 'Bible verses' },
  'bring.kind.image': { pro: 'Picture', simple: 'Picture' },
  'bring.kind.video': { pro: 'Video', simple: 'Video' },
  'bring.kind.audio': { pro: 'Sound', simple: 'Sound' },
  'bring.kind.text': { pro: 'Text slides', simple: 'Typed words' },
  'bring.passage.same': { pro: 'From {bible} in Zamar', simple: 'Uses {bible} in Zamar' },
  'bring.passage.typed': {
    pro: 'Zamar has no such Bible: comes in as text slides, with the words exactly as they were',
    simple: 'Zamar does not have this Bible. The words come in just as they were.'
  },
  'bring.passage.other': {
    pro: 'No such Bible in Zamar and no words in the file: uses {bible}',
    simple: 'Zamar does not have this Bible, so it uses {bible}'
  },
  'bring.songUnticked': { pro: 'Unticked below: left out of the service order', simple: 'Not ticked below, so it is left out of the list' },
  'bring.skipped': {
    pro: 'Cannot come along: {names}',
    simple: 'These parts cannot come along: {names}'
  },
  'bring.skippedWhy': {
    pro: 'Web pages, and PowerPoint files, pictures or videos that were not saved inside the file. Add them in Zamar afterwards.',
    simple: 'They are web pages, or slide shows and pictures that are not inside the file. Add them yourself afterwards.'
  },
  'bring.backgrounds': {
    pro: '{n} background pictures and videos from the file are added to Media.',
    simple: '{n} background pictures and videos from the file are added to your pictures.'
  },
  'bring.listOnly': {
    pro: 'This service has no songs to bring in. Its other items still become a service order.',
    simple: 'There are no songs in this file. The other parts still become a list.'
  },
  'bring.commitList': { pro: 'Bring in the service order', simple: 'Bring in the list' },
  'bring.made': {
    pro: 'The service order “{name}” is ready, with every item in order.',
    simple: 'Your list “{name}” is ready, with every part in order.'
  },
  'bring.mediaAdded': {
    pro: '{n} pictures and videos were added to Media.',
    simple: '{n} pictures and videos were added to your pictures.'
  },
  'help.bring2.title': { pro: 'Service lists from other programs', simple: 'Bring a whole service from another program' },
  'help.bring2.body': {
    pro: 'Under “Bring in files”, “Other worship programs” opens a whole service: an OpenLP service file (.osz), a FreeShow project (.project), a ProPresenter 7 playlist (.proPlaylist) or an EasyWorship schedule (.ewsx). Zamar shows every item before anything is saved, then makes a service order with the songs, Bible passages, pictures, videos and typed slides in order. One click on Undo takes all of it away again.\nA Bible passage uses the same Bible in Zamar when you have it. When you do not, it comes in as text slides with the words exactly as the other program had them.\nPictures and videos only come along when they were saved inside the file: in OpenLP turn on “Include media” when saving, in ProPresenter export the playlist with its media. Background pictures and videos in ProPresenter and EasyWorship files are added to Media.\nSWORD Bible modules now load with KJV, NRSV, Catholic, Luther, German, Vulgate, Synodal and other verse numberings. Books outside the 66 (Tobit, Sirach and others) are left out.',
    simple: 'Open “Bring in files” and choose “Other worship programs”.\nPick the service file you saved from OpenLP, FreeShow, ProPresenter or EasyWorship.\nZamar shows you each part first. Then it makes a list with the songs, verses and pictures in order.\nIf Zamar has the same Bible, the verses use it. If not, the words come in just as they were.\nPictures and videos only come along when they were saved inside the file.\nChanged your mind? Press Undo and it is all taken away again.'
  }
})

export const BRING_HELP: HelpTopic[] = [
  { id: 'bring2', title: 'help.bring2.title', body: 'help.bring2.body', also: 'openlp osz freeshow project propresenter proplaylist playlist easyworship ewsx schedule service list order import sword nrsv catholic luther versification numbering background' }
]
