// Recording and streaming from inside Zamar: words, help pages and shared shapes.
// Kept in its own file so the other "later" features never clash with it.
// The shapes and the logic live in record-logic.ts.

import type { Word } from '../words'
import type { HelpTopic } from '../help'

const same = (text: string): Word => ({ pro: text, simple: text })

export const RECORD_WORDS = {
  // ---- top bar
  'record.button': same('Record'),
  'record.buttonHint': { pro: 'Record the service to a video file', simple: 'Saves a video of the service' },
  'record.recording': { pro: 'REC {time}', simple: 'Recording {time}' },
  'record.starting': { pro: 'Starting…', simple: 'Getting ready…' },
  'record.stopping': { pro: 'Saving…', simple: 'Saving the video…' },
  'record.askStop': same('Stop recording?'),
  'record.askStopHint': { pro: 'The video is saved in {folder}.', simple: 'The video is saved in {folder}.' },
  'record.keepGoing': same('Keep recording'),
  'record.stopNow': same('Stop recording'),
  'record.saved': { pro: 'Saved {file}', simple: 'Video saved: {file}' },
  'record.showFile': { pro: 'Show in folder', simple: 'Show me the video' },
  'record.live.button': { pro: 'Go live', simple: 'Go online' },
  'record.live.hint': { pro: 'Stream to {service}', simple: 'Shows the service on {service}' },
  'record.live.on': { pro: 'LIVE {time}', simple: 'Online {time}' },
  'record.live.starting': same('Connecting…'),
  'record.live.reconnecting': { pro: 'Reconnecting…', simple: 'Connecting again…' },
  'record.live.askStop': { pro: 'End the stream?', simple: 'Stop showing the service online?' },
  'record.live.askStopHint': { pro: 'Viewers on {service} will see the stream end.', simple: 'People watching on {service} will see it end.' },
  'record.live.keep': { pro: 'Keep streaming', simple: 'Keep going' },
  'record.live.stopNow': { pro: 'End stream', simple: 'Stop showing online' },
  'record.live.advice': { pro: 'Still trying. Check the internet connection and the stream key.', simple: 'Still trying. Check the internet and the stream key.' },
  'record.service.youtube': same('YouTube'),
  'record.service.facebook': same('Facebook'),
  'record.service.custom': { pro: 'your server', simple: 'your server' },

  // ---- what went wrong
  'record.problem.noSpace': { pro: 'Not enough free disk space to record.', simple: 'This computer is too full to record. Free up some space first.' },
  'record.problem.diskLow': { pro: 'Disk space low: about {min} min of recording left.', simple: 'The computer is nearly full: about {min} minutes of video left.' },
  'record.problem.diskFull': { pro: 'Recording stopped: the disk is nearly full. The video so far is saved.', simple: 'Recording stopped because the computer is full. The video so far is saved.' },
  'record.problem.folder': { pro: 'Cannot save in the recordings folder. Choose another in Settings.', simple: 'Zamar cannot save in the chosen folder. Choose another in Settings.' },
  'record.problem.camera': { pro: 'No camera found. Plug it in, or record the slides instead.', simple: 'No camera found. Plug it in, or record the slides instead.' },
  'record.problem.sound': { pro: 'The audio input could not be opened. Choose another in Settings, or none.', simple: 'The sound could not be opened. Choose another in Settings, or no sound.' },
  'record.problem.picture': { pro: 'Could not capture the slides. Try again.', simple: 'Zamar could not film the slides. Try again.' },
  'record.problem.format': { pro: 'This computer cannot encode video.', simple: 'This computer cannot make videos.' },
  'record.problem.timeout': { pro: 'Recording did not start. Try again.', simple: 'Recording did not start. Try again.' },
  'record.problem.failed': { pro: 'Recording stopped unexpectedly. The video so far is saved.', simple: 'Recording stopped by itself. The video so far is saved.' },
  'record.problem.crashed': { pro: 'The recorder stopped several times. The videos so far are saved.', simple: 'Recording kept stopping, so Zamar gave up. The videos so far are saved.' },
  'record.problem.restarted': { pro: 'The recorder restarted into a new file. Nothing before it was lost.', simple: 'Recording had a hiccup and carried on in a new file. Nothing was lost.' },
  'record.problem.write': { pro: 'Could not write the video file. The video so far is saved.', simple: 'Zamar could not keep saving the video. The video so far is saved.' },
  'record.problem.cameraFallback': { pro: 'The chosen camera was not found, so the default camera is used.', simple: 'The chosen camera was not found, so the usual camera is used.' },
  'record.problem.soundFallback': { pro: 'The chosen audio input was not found, so the default input is used.', simple: 'The chosen sound was not found, so the usual microphone is used.' },
  'record.problem.noKey': { pro: 'Add a stream key in Settings first.', simple: 'Paste your stream key in Settings first.' },
  'record.problem.noTool': { pro: 'Download the streaming tool in Settings first.', simple: 'Get the streaming tool in Settings first.' },
  'record.problem.badKey': same('That stream key does not look right.'),
  'record.problem.badUrl': { pro: 'The server URL must start with rtmp:// or rtmps://.', simple: 'The server address is not right.' },
  'record.problem.other': { pro: 'Something went wrong: {why}', simple: 'Something went wrong: {why}' },

  // ---- settings
  'record.title': { pro: 'Recording and streaming', simple: 'Record the service' },
  'record.intro': {
    pro: 'Record to a video file and stream to YouTube or Facebook without OBS. The projector is not affected.',
    simple: 'Zamar can save a video of the service and show it on YouTube or Facebook. The big screen is not affected.'
  },
  'record.what': { pro: 'Source', simple: 'What to record' },
  'record.slides': { pro: 'Slides', simple: 'The slides' },
  'record.slidesHint': { pro: 'Exactly what the projector shows', simple: 'Exactly what the big screen shows' },
  'record.camera': { pro: 'Camera with lower-third text', simple: 'Camera with words' },
  'record.cameraHint': { pro: 'A webcam or capture card, with the current text along the bottom', simple: 'A camera picture, with the words along the bottom' },
  'record.whichCamera': { pro: 'Camera', simple: 'Which camera' },
  'record.noCameras': { pro: 'No camera found', simple: 'No camera found. Plug one in.' },
  'record.cameraPicture': { pro: 'Camera check', simple: 'Camera picture' },
  'record.sound': { pro: 'Audio input', simple: 'Sound from' },
  'record.soundNone': { pro: 'No audio', simple: 'No sound' },
  'record.soundDefault': { pro: 'System default input', simple: "The computer's usual microphone" },
  'record.soundHint': {
    pro: 'For the best sound, feed a mix from the desk into a USB audio interface.',
    simple: 'For the best sound, connect the sound desk to the computer.'
  },
  'record.level': { pro: 'Level', simple: 'Loudness' },
  'record.quality': { pro: 'Resolution', simple: 'Picture size' },
  'record.q720': { pro: '720p (recommended)', simple: 'Standard (best for most computers)' },
  'record.q1080': { pro: '1080p', simple: 'Sharp (needs a fast computer)' },
  'record.folder': { pro: 'Save recordings to', simple: 'Save videos to' },
  'record.change': same('Change…'),
  'record.open': same('Open folder'),
  'record.free': { pro: '{size} free (about {hours} h of recording)', simple: '{size} free, enough for about {hours} hours' },
  'record.online': { pro: 'Streaming', simple: 'Show it online' },
  'record.onlineIntro': {
    pro: 'Stream to YouTube or Facebook with the stream key from their streaming page. Recording and streaming can run together.',
    simple: 'Copy the stream key from YouTube Studio or Facebook, and paste it here.'
  },
  'record.where': { pro: 'Platform', simple: 'Where' },
  'record.pro.custom': { pro: 'Custom RTMP server', simple: 'Custom RTMP server' },
  'record.pro.url': { pro: 'Server URL', simple: 'Server URL' },
  'record.pro.urlHint': { pro: 'The rtmp:// or rtmps:// address from your streaming provider', simple: 'The rtmp:// or rtmps:// address from your streaming provider' },
  'record.key': same('Stream key'),
  'record.keyPaste': same('Paste the stream key'),
  'record.keySave': { pro: 'Save key', simple: 'Save' },
  'record.keySaved': { pro: 'Key saved: {masked}', simple: 'Saved: {masked}' },
  'record.keyChange': same('Change key'),
  'record.keyRemove': same('Remove'),
  'record.keyPrivate': { pro: 'The key stays on this computer and is never shown in full.', simple: 'The key stays on this computer. Keep it private.' },
  'record.tool': { pro: 'Streaming tool (ffmpeg)', simple: 'Streaming tool' },
  'record.toolNeeded': { pro: 'Streaming needs ffmpeg ({size}), downloaded once from GitHub.', simple: 'Showing online needs a free tool ({size}). It is downloaded once.' },
  'record.toolGet': same('Get the streaming tool'),
  'record.toolGetting': same('Downloading… {n}%'),
  'record.toolReady': { pro: 'Streaming tool ready', simple: 'The streaming tool is ready' },
  'record.toolFailed': same('The download did not work. Check the internet and try again.'),
  'record.toolWrong': same('The download was damaged, so it was thrown away. Try again.'),
  'record.toolNone': same('There is no streaming tool for this kind of computer yet.'),
  'record.locked': {
    pro: 'Sunday lock is on: recording and streaming can start and stop, but the set-up cannot change.',
    simple: 'The lock is on: you can start and stop recording, but not change these settings.'
  },

  // ---- help
  'help.record.title': { pro: 'Recording and streaming', simple: 'Recording the service and showing it online' },
  'help.record.body': {
    pro:
      'Zamar can record the service and stream it to YouTube or Facebook without OBS or a second computer.\n\n' +
      'Set it up in Settings → Recording and streaming:\n' +
      '• Source: "Slides" records exactly what the projector shows. "Camera with lower-third text" records a webcam or capture card full frame with the current song or verse along the bottom.\n' +
      '• Audio input: a microphone, or better a mix from the sound desk through a USB audio interface. Watch the level meter while the band plays.\n' +
      '• Resolution: 720p suits most laptops; 1080p needs a fast computer.\n' +
      '• Recordings are saved as MP4 (or WebM where MP4 is not possible) in Videos/Zamar Recordings unless you choose another folder. Each piece is written as it arrives, so a crash keeps everything up to that moment.\n\n' +
      'Press Record in the top bar. The button turns red and shows the time and size. Press it again to stop; Zamar asks once.\n\n' +
      'Streaming: download the streaming tool (ffmpeg, about 25 MB) once, choose YouTube, Facebook or a custom RTMP server, and paste the stream key from YouTube Studio or Facebook Live Producer. Then press Go live. If the internet drops, Zamar reconnects by itself and shows Reconnecting…. The key stays on this computer and is never shown in full.\n\n' +
      'The Sunday lock lets you start and stop recording and streaming, but not change the set-up. Recording never changes what the projector shows, and works with no second screen.',
    simple:
      'Zamar can save a video of the service, and show it on YouTube or Facebook.\n\n' +
      'Set it up once in Settings → Record the service.\n' +
      '• What to record. "The slides" saves exactly what the big screen shows. "Camera with words" uses a camera, with the words along the bottom.\n' +
      '• Sound from: a microphone, or the sound desk connected to the computer. Watch the loudness bar while people sing.\n' +
      '• Picture size: Standard suits most computers.\n' +
      '• Videos are saved in your Videos folder, in Zamar Recordings.\n\n' +
      'Press Record at the top. It turns red and shows the time. Press it again to stop. Zamar asks once to be sure.\n\n' +
      'To show the service online, get the streaming tool once in Settings. Choose YouTube or Facebook. Paste your stream key. Then press Go online.\n\n' +
      'If the internet drops, Zamar connects again by itself. The big screen is never affected.'
  }
} satisfies Record<string, Word>

export const RECORD_HELP: HelpTopic[] = [
  {
    id: 'record',
    title: 'help.record.title',
    body: 'help.record.body',
    also: 'record recording video save mp4 webm stream streaming livestream youtube facebook rtmp obs camera webcam capture card microphone mic sound desk audio online broadcast go live ffmpeg key'
  }
]
