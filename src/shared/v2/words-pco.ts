// Words for the version 2 "pco" feature (bring in a plan from Planning Center).
// Every key needs a pro and a simple version; tests/words.test.ts checks them
// like all other words.

import type { Word } from '../words'

const same = (text: string): Word => ({ pro: text, simple: text })

export const PCO_WORDS = {
  // ---- Settings (Pro)
  'pco.title': same('Planning Center'),
  'pco.intro': {
    pro: 'Bring in service plans from Planning Center Services: songs (matched by CCLI number, then title), scripture readings and the running order.',
    simple: 'Bring in the plan for Sunday from Planning Center: its songs, Bible readings and order.'
  },
  'pco.appId': same('Application ID'),
  'pco.secret': same('Secret'),
  'pco.getToken': same('Make a token on the Planning Center website'),
  'pco.tokenSteps': {
    pro: 'Sign in, choose “Personal Access Tokens”, then “New Personal Access Token”. Copy the Application ID and Secret here. The token only reads; revoke it there at any time.',
    simple: 'Sign in, choose “Personal Access Tokens”, then make a new one. Copy both codes here.'
  },
  'pco.connect': same('Connect'),
  'pco.connecting': same('Checking…'),
  'pco.connected': same('Connected to {name}'),
  'pco.connectedNoName': same('Connected'),
  'pco.tokenHint': { pro: 'Token {id}', simple: 'Code {id}' },
  'pco.disconnect': same('Disconnect'),
  'pco.plainSecret': {
    pro: 'This computer cannot lock the secret away, so it is saved in plain text in the library database. Use a token you can revoke.',
    simple: 'This computer cannot lock the code away, so keep this computer safe.'
  },
  'pco.fixtures': same('Test data: no real Planning Center account is used.'),
  'pco.later': {
    pro: 'Find it under Import → From Planning Center.',
    simple: 'Find it under Bring in → From Planning Center.'
  },
  // ---- problems
  'pco.errAuth': same('Planning Center did not accept the Application ID and Secret. Check both were copied in full.'),
  'pco.errForbidden': same('This token cannot open Services. Ask your Planning Center administrator for access to Services.'),
  'pco.errRate': same('Planning Center is busy. Wait a minute and try again.'),
  'pco.errOffline': {
    pro: 'Cannot reach Planning Center. Check the internet connection (and any proxy).',
    simple: 'Cannot reach Planning Center. Check the internet connection.'
  },
  'pco.errServer': same('Planning Center is having trouble right now. Try again in a few minutes.'),
  'pco.errNotfound': same('That plan is no longer in Planning Center. Pick another one.'),
  'pco.errNotconnected': {
    pro: 'Connect Planning Center in Settings first.',
    simple: 'Planning Center is not set up on this computer yet.'
  },
  'pco.errBad': same('Planning Center sent something Zamar did not understand. Try again.'),
  // ---- Bring in
  'pco.card': same('From Planning Center'),
  'pco.cardHint': { pro: 'A service plan: songs and readings', simple: 'The plan for Sunday: songs and readings' },
  'pco.which': { pro: 'Service type', simple: 'Which service' },
  'pco.plans': { pro: 'Plan', simple: 'Which day' },
  'pco.noPlans': { pro: 'No upcoming plans for this service type.', simple: 'No plans coming up for this service.' },
  'pco.pastPlans': same('Nothing coming up, so these are the most recent plans.'),
  'pco.items': same('{n} items'),
  'pco.before': same('Brought in before'),
  'pco.loading': same('Asking Planning Center…'),
  'pco.willMake': { pro: 'Creates the service “{name}”.', simple: 'Makes the list “{name}”.' },
  'pco.willReplace': {
    pro: 'Updates the service “{name}” from last time: its items are replaced by the plan’s.',
    simple: 'Updates the list “{name}” you brought in before, so it matches the plan again.'
  },
  'pco.bibleUsed': { pro: 'Scripture uses {bible} (the translation chosen in the Bible panel).', simple: 'Bible readings use {bible}, the Bible you chose.' },
  'pco.colItem': { pro: 'Plan item', simple: 'In the plan' },
  'pco.colWhat': same('What Zamar will do'),
  'pco.rowAria': same('Use {title}'),
  'pco.actMatch': { pro: 'Uses library song “{title}”', simple: 'Uses your song “{title}”' },
  'pco.byCcli': same('same CCLI number'),
  'pco.byTitle': same('same title'),
  'pco.actNew': { pro: 'New song with lyrics from Planning Center ({sections})', simple: 'Adds this song with its words' },
  'pco.actNoWords': {
    pro: 'New song, but Planning Center has no lyrics: paste them before Sunday',
    simple: 'Adds the song name only: Planning Center has no words for it'
  },
  'pco.actBible': same('Bible: {refs}'),
  'pco.actText': { pro: 'Text slide with the item title and notes', simple: 'A slide with this title and its notes' },
  'pco.skipHeader': { pro: 'Skipped: section header', simple: 'Left out: a heading in the plan' },
  'pco.skipMedia': { pro: 'Skipped: media item (add the video or picture in Zamar)', simple: 'Left out: a video or picture (add it yourself)' },
  'pco.skipItem': { pro: 'Skipped: not a song, scripture or plain item', simple: 'Left out: not a song, Bible reading or note' },
  'pco.skipNobible': { pro: 'Skipped: no Bible translation installed', simple: 'Left out: there is no Bible on this computer' },
  'pco.skipEmpty': same('Left out: empty'),
  'pco.commit': { pro: 'Import {n} items', simple: 'Bring in {n} items' },
  'pco.commitUpdate': same('Update the list ({n} items)'),
  'pco.doneNew': { pro: 'Created “{name}” with {n} items', simple: 'Made the list “{name}” with {n} items' },
  'pco.doneUpdated': { pro: 'Updated “{name}” ({n} items)', simple: 'Updated the list “{name}” ({n} items)' },
  'pco.doneSongs': { pro: '{n} new songs were added to the library.', simple: '{n} new songs were added to your songs.' },
  'pco.needWords': {
    pro: 'No lyrics yet: {titles}. Open each song and paste the words before the service.',
    simple: 'These songs need their words: {titles}. Open each song and paste the words in before Sunday.'
  },
  'pco.showList': same('Show the list'),
  'pco.another': same('Pick another plan'),
  'pco.notSetUp': {
    pro: 'Planning Center is not connected yet. Open Settings → Planning Center and paste a personal access token.',
    simple: 'Planning Center is not set up on this computer yet.'
  },
  // ---- help
  'help.pco.title': { pro: 'Planning Center', simple: 'Bring in the plan from Planning Center' },
  'help.pco.body': {
    pro: 'Connect once in Settings → Planning Center with a Personal Access Token (Application ID and Secret, made at api.planningcenteronline.com/oauth/applications). The secret is encrypted by the operating system where possible.\nThen Import → From Planning Center: choose the service type and plan (the next one is picked), check what will happen to each item, and press Bring in. Zamar creates a service named after the plan.\nSongs are matched to your library by CCLI number, then by title (author breaks ties). Missing songs are created from the arrangement’s lyrics and sequence, with author, copyright and CCLI number. Songs without lyrics are added by name and marked so you can paste the words. Items whose title or notes contain a Bible reference become scripture in the translation chosen in the Bible panel. Headers and media are skipped.\nBringing the same plan in again updates its service instead of making a copy. Existing library songs are never changed.',
    simple: 'Someone sets this up once in Pro, in Settings.\nThen press Bring in and choose From Planning Center. Pick the service and the day. Zamar shows what it will do with each item. Press Bring in.\nSongs you already have are used. New songs come in with their words. Bible readings use the Bible you chose.\nDoing it again later updates the same list, so the plan and Zamar match.'
  }
} satisfies Record<string, Word>
