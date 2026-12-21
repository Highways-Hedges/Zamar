// Words for the version 2 "sync" feature (share with other church computers
// through a shared folder). Every key needs a pro and a simple version;
// tests/words.test.ts checks them like all other words.

import type { Word } from '../words'

const same = (text: string): Word => ({ pro: text, simple: text })

export const SYNC_WORDS = {
  'share.title': same('Share with other computers'),
  'share.intro': {
    pro: 'Point every Zamar computer at the same shared folder (Dropbox, OneDrive, Google Drive, iCloud Drive or a network share such as \\\\office\\zamar). Songs, services and the media they use are synced; the newest change wins and older song words stay in the song’s history. Bibles, themes and settings stay on each computer.',
    simple: 'Choose the same shared folder on each Zamar computer, for example a Dropbox or OneDrive folder. Songs and lists then appear on all of them.'
  },
  'share.choose': same('Choose shared folder…'),
  'share.change': same('Change folder…'),
  'share.off': same('Stop sharing'),
  'share.now': same('Share now'),
  'share.pickTitle': same('Choose the shared folder for Zamar'),
  'share.folder': same('Folder: {folder}'),
  'share.stOff': same('Not sharing.'),
  'share.stWorking': same('Sharing…'),
  'share.stOk': same('Last shared {when}.'),
  'share.stNever': same('Not shared yet.'),
  'share.counts': same('In the folder: songs {songs} · lists {services} · pictures and videos {media}.'),
  'share.received': same('{n} changes came from other computers.'),
  'share.missing': {
    pro: 'The folder cannot be reached (drive unplugged, network down or cloud app not running). Sharing is paused and resumes by itself.',
    simple: 'The folder cannot be reached right now. Sharing waits and starts again by itself.'
  },
  'share.newer': {
    pro: 'A newer version of Zamar wrote this folder. Update Zamar on this computer to keep sharing.',
    simple: 'A newer Zamar uses this folder. Please update Zamar on this computer.'
  },
  'share.readonly': {
    pro: 'Zamar cannot write to this folder. Check its permissions or choose another one.',
    simple: 'Zamar cannot save into this folder. Choose another one.'
  },
  'share.waitingLive': {
    pro: 'A change to what is on the projector waits until it is off screen.',
    simple: 'A change to what is on the big screen waits until it is off the screen.'
  },
  'share.problems': same('{n} files could not be read yet (they may still be copying):'),
  'share.computer': same('This computer is called “{name}”.'),
  'share.simpleOn': {
    pro: 'Sharing with other computers: on. Last shared {when}.',
    simple: 'Sharing with your other Zamar computers is on. Last shared {when}.'
  },
  'share.justNow': same('just now'),
  'share.minutes': same('{n} min ago'),
  'share.notShared': same('Bibles, the look and settings are not shared; each computer keeps its own.'),
  // ---- help
  'help.share.title': same('Share with other computers'),
  'help.share.body': {
    pro: 'Settings → Share with other computers: choose a folder that every Zamar computer can reach: a Dropbox, OneDrive, Google Drive or iCloud Drive folder, or a network share. Zamar keeps its files in “Zamar Shared” inside it.\nSongs, services and the media and slide shows those services use are synced on start, every 2 minutes and a few seconds after a change. The newest change wins; the older words are kept in the song’s history. Deleting a song or a service is shared too.\nZamar never changes what is on the projector: such a change waits until it is off screen. If the folder is unreachable, sharing pauses and resumes by itself.\nBibles (licences), themes, logos and settings stay on each computer. Direct network sharing without a folder is not offered: a shared folder works through firewalls and with computers that are switched off.',
    simple: 'Prepare songs and the list in the office, and they appear on the computer in church.\nIn Pro, open Settings and choose “Share with other computers”. Pick the same shared folder on each computer, for example in Dropbox or OneDrive.\nZamar shares by itself every few minutes. It never changes what is on the big screen.\nBibles and the look stay on each computer.'
  }
} satisfies Record<string, Word>
