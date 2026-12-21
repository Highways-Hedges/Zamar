// Words for the version 2 "ndi" feature. Every key needs a pro and a simple
// version; tests/words.test.ts checks them like all other words.

import type { Word } from '../words'

const same = (text: string): Word => ({ pro: text, simple: text })

export const NDI_WORDS = {
  // ---- camera behind the words
  'ndi.camTitle': { pro: 'Live camera behind the words', simple: 'Camera behind the words' },
  'ndi.camHint': {
    pro: 'Show a camera (USB webcam, HDMI capture card, or an NDI source through NDI Webcam Input) as the projector background behind song and Bible words. Pictures and videos you put on screen still fill it.',
    simple: 'Show a camera picture behind the song and Bible words on the big screen. Pictures and videos still fill the screen when you show them.'
  },
  'ndi.camPick': same('Camera'),
  'ndi.camNone': same('No camera'),
  'ndi.camNamed': same('Camera {n}'),
  'ndi.camLook': { pro: 'Find cameras', simple: 'Look for cameras' },
  'ndi.camNoneFound': { pro: 'No cameras found. Plug one in, then press Find cameras.', simple: 'No camera found. Plug one in and press Look for cameras.' },
  'ndi.camDim': { pro: 'Darken the camera: {n}%', simple: 'Make the camera picture darker: {n}%' },
  'ndi.camShow': same('Show the camera now'),
  'ndi.camToggleHint': {
    pro: 'Also on/off from the Camera button under the live preview, in Simple and Pro.',
    simple: 'You can also turn it on and off with the Camera button under the copy of the big screen.'
  },
  'ndi.camButton': { pro: 'Camera behind words', simple: 'Camera behind the words' },
  'ndi.camButtonHint': { pro: 'Show {name} behind song and Bible words', simple: 'Shows {name} behind the words' },
  'ndi.camOn': same('On'),
  'ndi.camOff': same('Off'),
  'ndi.camOnNote': {
    pro: 'The camera is on the projector. This preview shows the normal background.',
    simple: 'The camera shows on the big screen. This small copy shows the normal background.'
  },
  'ndi.camFailed': {
    pro: 'The camera is not responding, so the projector shows the normal background. Zamar keeps trying.',
    simple: 'The camera is not working, so the big screen shows the normal background. Zamar keeps trying.'
  },
  'ndi.camNoScreen': {
    pro: 'The camera starts when the projector is on.',
    simple: 'The camera shows once the big screen is on.'
  },
  // ---- NDI out
  'ndi.title': { pro: 'NDI output', simple: 'Send the big screen over the network' },
  'ndi.hint': {
    pro: 'Send the projector to video switchers, vMix, OBS (with the NDI plugin) and other computers on the network. Both sources are off until you turn them on.',
    simple: 'Send the big screen to video equipment and other computers on the church network. Both are off until you turn them on.'
  },
  'ndi.found': { pro: 'NDI is installed ({version}).', simple: 'NDI is installed ({version}).' },
  'ndi.foundPlain': same('NDI is installed.'),
  'ndi.missing': {
    pro: 'NDI is not installed on this computer. Install the free NDI Tools (it includes the NDI Runtime), then press Look again.',
    simple: 'This needs the free NDI Tools on this computer. Install it, then press Look again.'
  },
  'ndi.failed': { pro: 'NDI is installed but could not start: {error}', simple: 'NDI is installed but could not start: {error}' },
  'ndi.get': same('Get NDI Tools (free)'),
  'ndi.recheck': same('Look again'),
  'ndi.slides': {
    pro: 'Send “Zamar – Slides”: the full projector picture, 1920×1080',
    simple: 'Send “Zamar – Slides”: the whole big screen picture'
  },
  'ndi.words': {
    pro: 'Send “Zamar – Words”: words only, with alpha, for keying over cameras',
    simple: 'Send “Zamar – Words”: only the words, see-through around them'
  },
  'ndi.wordsHint': {
    pro: 'Zamar – Words uses the livestream caption’s layout (lower third or full, band, logo). Zamar – Slides shows the normal background, not the live camera: your switcher has the camera already.',
    simple: 'Zamar – Words is laid out like the words for the livestream.'
  },
  'ndi.starting': same('Starting…'),
  'ndi.waiting': { pro: 'Ready, no receivers yet', simple: 'Ready, nothing is taking it yet' },
  'ndi.receivers1': { pro: 'Sending to 1 receiver', simple: 'Sending to 1 device' },
  'ndi.receivers': { pro: 'Sending to {n} receivers', simple: 'Sending to {n} devices' },
  'ndi.sending': same('Sending'),
  'ndi.trademark': same('NDI® is a registered trademark of Vizrt NDI AB.'),
  // ---- help
  'help.ndi.title': { pro: 'NDI output and live camera', simple: 'Camera behind the words, and sending to video equipment' },
  'help.ndi.body': {
    pro: 'Live camera behind the words: in Settings → Live camera behind the words, choose a camera (USB webcam, HDMI capture card). Turn it on and off with the Camera button under the live preview, in Simple and Pro. The camera replaces the background picture behind song and Bible words; pictures and videos you show still fill the screen. Darken the camera so the words stay readable. If the camera is unplugged, the normal background comes back at once and Zamar keeps trying. No sound is ever taken from the camera. The singers’ screen and livestream caption never show it.\nNDI output: install the free NDI Tools (ndi.video/tools), then in Settings → NDI output turn on “Zamar – Slides” (exactly what the projector shows, 1920×1080, 30 fps) and/or “Zamar – Words” (words with a transparent background, ready to key over cameras). They appear in vMix, OBS (DistroAV plugin), TriCaster, NDI Studio Monitor and other receivers on the same network. Zamar only draws and sends while a receiver is connected, so it costs nothing when no one is watching.\nNDI input: Zamar does not receive NDI by itself. To show an NDI camera behind the words, start NDI Webcam Input (part of NDI Tools), choose the NDI source there, then pick “NDI Webcam” as Zamar’s camera.\nNDI® is a registered trademark of Vizrt NDI AB.',
    simple: 'A camera can show behind the song and Bible words on the big screen. It is set up once in Settings, in Pro.\nThen use the Camera button under the copy of the big screen to turn it on and off.\nIf the camera stops working, the big screen goes back to the normal background by itself.\nZamar can also send the big screen to video equipment on the church network. That is set up in Pro too.'
  }
} satisfies Record<string, Word>
