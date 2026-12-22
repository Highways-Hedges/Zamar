// Piece D, "Safety and files": Convert to MP4, Back up now, copy a backup to a USB stick, bring back one song, the pre-service check on a timer.
// This piece's words and help pages. Only this piece edits this file.
// Each word needs pro and simple versions (see tests/words.test.ts).
import type { HelpTopic } from '../help'

const word = <T extends Record<string, { pro: string; simple: string }>>(w: T): T => w
const same = (text: string) => ({ pro: text, simple: text })

export const KEEP_WORDS = word({
  // ---- convert to MP4
  'keep.convert.title': { pro: 'Old video formats', simple: 'Old videos' },
  'keep.convert.explain': {
    pro: 'Videos in old formats (.wmv, .avi, .mpg and similar) do not play in Zamar. Add one here and Zamar makes an MP4 copy that plays everywhere. The original file is not changed.',
    simple: 'Some old videos will not play. Add one here and Zamar makes a copy that plays everywhere. Your own file is not changed.'
  },
  'keep.convert.add': { pro: '+ Add an old video (WMV, AVI…) as MP4', simple: '+ Add an old video (WMV, AVI…)' },
  'keep.convert.addTitle': { pro: 'Choose videos to convert to MP4', simple: 'Choose the old videos' },
  'keep.convert.fileKind': same('Videos'),
  'keep.convert.added': { pro: 'Converted and added: {n}. Find them under Media.', simple: 'Added: {n}. Find them under Pictures.' },
  'keep.convert.addFailed': { pro: '“{name}” could not be converted. {detail}', simple: '“{name}” could not be added. {detail}' },
  'keep.convert.listTitle': { pro: 'Already in Zamar and still in an old format:', simple: 'Old videos already in Zamar:' },
  'keep.convert.row': same('{name} · {ext} · {size}'),
  'keep.convert.button': { pro: 'Convert to MP4', simple: 'Fix this video' },
  'keep.convert.needTool': {
    pro: 'Converting needs the video tool (ffmpeg): a one-time {size} download, the same tool streaming uses. After that it works offline.',
    simple: 'Zamar needs its video tool first ({size}). It is fetched once from the internet. After that no internet is needed.'
  },
  'keep.convert.getTool': { pro: 'Download the video tool', simple: 'Get the video tool' },
  'keep.convert.gettingTool': { pro: 'Downloading the video tool… {n}%', simple: 'Getting the video tool… {n}%' },
  'keep.convert.toolFailed': {
    pro: 'The video tool could not be downloaded. Check the internet connection and try again.',
    simple: 'The video tool could not be fetched. Check the internet and try again.'
  },
  'keep.convert.noBuild': same('There is no video tool for this kind of computer.'),
  'keep.convert.starting': { pro: 'Converting…', simple: 'Working…' },
  'keep.convert.working': { pro: 'Converting… {n}%', simple: 'Working… {n}%' },
  'keep.convert.cancel': same('Stop'),
  'keep.convert.done': { pro: 'Now an MP4. The original is kept.', simple: 'Done. It will play now.' },
  'keep.convert.failed': { pro: 'This video could not be converted. {detail}', simple: 'This video could not be fixed. {detail}' },
  'keep.convert.space': { pro: 'Not enough free disk space to convert this video.', simple: 'This computer is too full to fix this video.' },
  'keep.convert.busy': { pro: 'Another video is being converted. Wait for it to finish.', simple: 'Another video is being fixed. Wait for it to finish.' },
  'keep.convert.missing': { pro: 'The video file is missing.', simple: 'This video file is lost.' },
  'keep.convert.stopped': same('Stopped. Nothing was changed.'),

  // ---- back up now, USB stick
  'keep.backup.now': { pro: 'Back up now', simple: 'Make a safety copy now' },
  'keep.backup.done': { pro: 'Backup made at {time}.', simple: 'A safety copy was made at {time}.' },
  'keep.backup.kindManual': same('(made by hand)'),
  'keep.backup.kindUsb': same('(from a USB stick)'),
  'keep.usb.button': { pro: 'Copy backup to a USB stick…', simple: 'Copy to a USB stick…' },
  'keep.usb.explain': {
    pro: 'Makes a fresh backup in a dated folder inside “Zamar backups” on the stick, then reads every file back to be sure. Nothing already on the stick is changed.',
    simple: 'Puts a fresh copy of your songs on the stick and checks it. Nothing already on the stick is changed.'
  },
  'keep.usb.noDrives': same('No USB stick found. Plug one in and look again, or choose a folder.'),
  'keep.usb.look': same('Look again'),
  'keep.usb.choose': same('Choose a folder…'),
  'keep.usb.drive': same('{name} · {free} free'),
  'keep.usb.copyHere': same('Copy here'),
  'keep.usb.dataOnly': { pro: 'Songs, services and settings: {size}', simple: 'Songs, lists and settings: {size}' },
  'keep.usb.withMedia': { pro: 'Include pictures, videos and sound ({size})', simple: 'Also copy pictures, videos and sound ({size})' },
  'keep.usb.copying': same('Copying… {n}%'),
  'keep.usb.checking': { pro: 'Verifying the copy… {n}%', simple: 'Checking the copy… {n}%' },
  'keep.usb.done': {
    pro: 'Copied and verified: {files} files, {size}, in {folder}. Eject the stick before you pull it out.',
    simple: 'Copied and checked ({size}). It is in {folder}. Eject the stick before you pull it out.'
  },
  'keep.usb.space': same('There is not enough room on that stick.'),
  'keep.usb.notWritable': { pro: 'Zamar cannot write to that stick. It may be locked or read-only.', simple: 'Zamar cannot save to that stick. It may be locked.' },
  'keep.usb.failed': same('The copy did not arrive whole, so it was removed. Try again, or use another stick. {detail}'),
  'keep.usb.pickTitle': { pro: 'Choose where to copy the backup', simple: 'Choose where the safety copy goes' },
  'keep.usb.use': { pro: 'Use a backup from a USB stick…', simple: 'Use a copy from a USB stick…' },
  'keep.usb.useTitle': same('Choose the zamar.db file in the backup folder'),
  'keep.usb.fileKind': same('Zamar backup'),
  'keep.usb.used': { pro: 'Added to the list below. Pictures and videos added: {n}.', simple: 'It is now in the list below. Pictures and videos added: {n}.' },
  'keep.usb.broken': same('That file is not a Zamar backup, or it is damaged.'),
  'keep.usb.newer': same('That backup was made by a newer Zamar. Install the newest Zamar first.'),

  // ---- bring back one song
  'keep.song.button': { pro: 'Restore one song…', simple: 'Bring back one song…' },
  'keep.song.explain': {
    pro: 'Pick a backup, then a song. Only that song is restored; everything else stays as it is, and Zamar does not restart.',
    simple: 'Pick a day, then a song. Only that song comes back. Everything else stays as it is.'
  },
  'keep.song.pick': { pro: 'Backup', simple: 'Copy from' },
  'keep.song.find': same('Find a song'),
  'keep.song.none': { pro: 'Every song in this backup is the same as now. Try an older backup.', simple: 'Nothing is different in this copy. Try an older one.' },
  'keep.song.same': { pro: '{n} other songs are unchanged since this backup.', simple: '{n} other songs are the same as now.' },
  'keep.song.gone': { pro: 'deleted since', simple: 'deleted since then' },
  'keep.song.changed': { pro: 'changed since', simple: 'changed since then' },
  'keep.song.use': { pro: 'Restore', simple: 'Bring back' },
  'keep.song.added': same('“{title}” is back in your songs.'),
  'keep.song.replaced': {
    pro: '“{title}” has its earlier words again. The words it had until now are in the song’s history.',
    simple: '“{title}” has its earlier words again.'
  },
  'keep.song.failed': same('That song could not be brought back. Nothing was changed.'),

  // ---- the check on a timer
  'keep.auto.title': { pro: 'Automatic pre-service check', simple: 'Check by itself before the service' },
  'keep.auto.on': { pro: 'Run the pre-service check 30 minutes before each service', simple: 'Check everything 30 minutes before each service' },
  'keep.auto.hint': {
    pro: 'Only runs while Zamar is open and the computer is awake. It checks the service that is open at that moment.',
    simple: 'It only works while Zamar is open and the computer is awake. It checks the list that is open then.'
  },
  'keep.auto.day': same('Day'),
  'keep.auto.time': same('Starts at'),
  'keep.auto.add': { pro: 'Add a service time', simple: 'Add another time' },
  'keep.auto.remove': same('Remove'),
  'keep.auto.noTimes': same('Add a service time first.'),
  'keep.auto.next': same('Next check: {when}'),
  'keep.auto.ranTitle': { pro: 'Automatic check for the {time} service', simple: 'Zamar checked for the {time} service' },
  'keep.auto.ranOk': { pro: 'Checked for the {time} service: ready.', simple: 'Zamar checked for the {time} service. Everything is ready.' },
  'keep.auto.noList': {
    pro: 'The {time} service starts soon, but no service is open to check.',
    simple: 'The {time} service starts soon, but no list is open to check.'
  },
  'keep.auto.failed': {
    pro: 'The automatic check for the {time} service could not run. Open the pre-service check yourself.',
    simple: 'Zamar could not check for the {time} service. Press “Check before the service” yourself.'
  },
  'keep.auto.show': { pro: 'Show details', simple: 'Show me' },
  'keep.auto.more': { pro: 'For the other fixes, open the pre-service check.', simple: 'To fix the rest, press “Check before the service”.' },

  // ---- help
  'help.keep.title': { pro: 'Old videos, extra backups and the automatic check', simple: 'Old videos, safety copies and the check by itself' },
  'help.keep.body': {
    pro: 'Old videos (.wmv, .avi, .mpg and similar) do not play in Zamar. Use “Add an old video as MP4” under Media, or in Settings under “Old video formats”: Zamar converts it and adds the MP4. A video already in Zamar that this computer cannot play gets a “Convert to MP4” button in the pre-service check. Converting needs the video tool, a one-time download; the original file is never changed.\nSettings → “Back up now” makes a backup at once. “Copy backup to a USB stick” puts a fresh, verified backup in a dated folder on the stick, with pictures and videos if you tick the box. “Use a backup from a USB stick” brings one back into the list.\n“Restore one song” opens a backup and restores a single song that was deleted or changed. Nothing else is touched and Zamar does not restart.\nSettings → “Automatic pre-service check”: enter your service days and times once. Thirty minutes before each one, Zamar runs the check and shows the result. It only runs while Zamar is open.',
    simple: 'Some old videos will not play. Under Pictures, press “Add an old video”. Zamar makes a copy that plays. Your own file is not changed.\nIf a video already in Zamar will not play, the check before the service shows “Fix this video” beside it.\nIn Settings, “Make a safety copy now” saves your songs at once.\n“Copy to a USB stick” puts a checked copy on a stick, to keep somewhere safe.\n“Bring back one song” finds a song that was deleted or changed, and brings back only that song.\n“Check by itself before the service”: tell Zamar when your services start. It then checks everything 30 minutes before.'
  }
})

export const KEEP_HELP: HelpTopic[] = [
  {
    id: 'keep',
    title: 'help.keep.title',
    body: 'help.keep.body',
    also: 'convert mp4 wmv avi old video codec ffmpeg back up now usb stick flash drive pen drive thumb drive copy backup restore one song deleted song bring back automatic scheduled check timer 30 minutes service time'
  }
]
