// User permissions and several campuses: words, help pages and shared shapes.
// Kept in its own file so the other "later" features never clash with it.
// The rules themselves are in roles-rules.ts.

import type { Word } from '../words'
import type { HelpTopic } from '../help'

const same = (text: string): Word => ({ pro: text, simple: text })

export const ROLES_WORDS = {
  // ---- "Who is running today?" (simple words in both modes)
  'roles.signin.title': same('Who is running today?'),
  'roles.signin.hint': same('Tap your name, then type your PIN.'),
  'roles.signin.pinFor': same('PIN for {name}'),
  'roles.signin.go': same('Sign in'),
  'roles.signin.wrong': same('That PIN is not right. Please try again.'),
  'roles.signin.wait': same('Too many tries. Wait {n} seconds, then try again.'),
  'roles.signin.forgot': same('Forgot the Admin PIN?'),
  'roles.signin.screenSafe': { pro: 'The projector keeps showing what it showed.', simple: 'The big screen keeps showing what it showed.' },
  'roles.signin.nobody': same('Nobody can sign in at this computer yet. Ask your Admin.'),
  // ---- forgot the Admin PIN
  'roles.recover.title': same('Set a new Admin PIN'),
  'roles.recover.hint': same('Type the recovery code that was written down when people and PINs were turned on.'),
  'roles.recover.code': same('Recovery code'),
  'roles.recover.who': same('Which Admin'),
  'roles.recover.newPin': same('New PIN (4 to 8 numbers)'),
  'roles.recover.go': same('Set new PIN'),
  'roles.recover.wrong': same('That code is not right.'),
  'roles.recover.newCode': same('That code is now used up. Write down this new one and keep it safe:'),
  // ---- header
  'roles.head.signedIn': same('{name} · {role}'),
  'roles.head.switch': same('Switch person'),
  'roles.head.switchHint': same('Let someone else sign in. The big screen stays as it is.'),
  'roles.role.admin': same('Admin'),
  'roles.role.planner': same('Planner'),
  'roles.role.operator': { pro: 'Operator', simple: 'Runs the screen' },
  // ---- when something is not allowed
  'roles.refused.signin': same('Please sign in first.'),
  'roles.refused.planner': same('Only a Planner or an Admin can do this.'),
  'roles.refused.admin': same('Only an Admin can do this.'),
  'roles.settings.notAdmin': same('Only an Admin can change the settings that are greyed out.'),
  'roles.onSimple': { pro: 'People and permissions are on.', simple: 'People and PINs are turned on. Switch to Pro to change them.' },
  // ---- set-up: Pro only
  'roles.pro.title': same('People and permissions'),
  'roles.pro.intro': same(
    'Give each volunteer a name, a PIN and a role. When this is on, Zamar asks "Who is running today?" and only allows what that person\'s role may do.'
  ),
  'roles.pro.off': same('Off: anyone at this computer can change everything.'),
  'roles.pro.onNow': same('On. Zamar asks who is running when it starts.'),
  'roles.pro.turnOn': same('Turn on…'),
  'roles.pro.turnOff': same('Turn off'),
  'roles.pro.firstAdmin': same('First, add yourself. The first person is always an Admin.'),
  'roles.pro.name': same('Name'),
  'roles.pro.pin': same('PIN (4–8 digits)'),
  'roles.pro.pinKeep': same('New PIN (empty keeps the old one)'),
  'roles.pro.role': same('Role'),
  'roles.pro.roleAdmin': same('Admin: everything, including settings, people and campuses.'),
  'roles.pro.rolePlanner': same('Planner: prepares services: songs, media, service lists, Bibles and looks.'),
  'roles.pro.roleOperator': same('Operator: runs the service: shows items and verses, black, logo, countdown, fixes a typo on screen.'),
  'roles.pro.people': same('People'),
  'roles.pro.add': same('Add person'),
  'roles.pro.save': same('Save'),
  'roles.pro.edit': same('Edit'),
  'roles.pro.remove': same('Remove'),
  'roles.pro.you': same('(you)'),
  'roles.pro.campusesFor': same('May sign in at'),
  'roles.pro.allCampuses': same('All campuses'),
  'roles.pro.codeTitle': same('Write down this recovery code'),
  'roles.pro.codeBody': same('If the Admin PIN is ever forgotten, this code sets a new one. Keep it somewhere safe: Zamar will not show it again.'),
  'roles.pro.codeDone': same('I wrote it down'),
  'roles.pro.newCode': same('New recovery code'),
  'roles.pro.log': same('What changed'),
  'roles.pro.logHint': same('Who changed what, and when. The last 1,000 changes are kept.'),
  'roles.pro.logEmpty': same('Nothing has changed yet.'),
  'roles.pro.logWhen': same('When'),
  'roles.pro.logWho': same('Who'),
  'roles.pro.logWhat': same('What'),
  'roles.pro.campuses': same('Campuses'),
  'roles.pro.campusesIntro': same('Optional. Each campus has its own logo, look, default Bible and service lists. Songs, media and Bibles are shared.'),
  'roles.pro.thisComputer': same('This computer is for'),
  'roles.pro.campusName': same('Campus name'),
  'roles.pro.addCampus': same('Add campus'),
  'roles.pro.bible': same('Default Bible'),
  'roles.pro.bibleKeep': same("This computer's choice"),
  'roles.pro.lookHint': same('The look and logo set in Settings belong to the campus this computer is for.'),
  'roles.pro.firstCampus': same('Keeps the service lists made before campuses'),
  'roles.pro.err.needName': same('Please type a name.'),
  'roles.pro.err.badPin': same('A PIN is 4 to 8 digits.'),
  'roles.pro.err.sameName': same('Someone already has that name.'),
  'roles.pro.err.needAdmin': same('There must always be at least one Admin.'),
  'roles.pro.err.notYourself': same("You can't remove yourself while you are signed in."),
  'roles.pro.err.firstCampus': same('Remove the other campuses before the first one.'),
  'roles.pro.err.noCampus': same('That campus was removed.'),
  // ---- help
  'help.roles.title': same('People, PINs and campuses'),
  'help.roles.body': {
    pro: 'Settings → People and permissions (Pro). Turn it on and add yourself as the first Admin; write down the recovery code it shows. Add each volunteer with a name, a 4–8 digit PIN and a role. Admin: everything, including settings, people and campuses. Planner: prepares services (songs, media, service lists, Bibles, looks). Operator: runs the service (shows items, Bible lookup, black / clear / logo, countdown and messages, fixing a typo on screen) but cannot edit or delete songs, media, services or settings.\n\nWhen it is on, Zamar starts with "Who is running today?": tap your name and type your PIN. "Switch person" in the top bar lets the next person sign in. Signing in never changes the projector: it keeps showing what it showed. Forgot the Admin PIN? Use "Forgot the Admin PIN?" and the recovery code. Admins can see "What changed" (who did what, when; the last 1,000 changes).\n\nCampuses (optional): add one per campus. Each has its own logo, look, default Bible and service lists; songs, media and Bibles are shared. Pick "This computer is for" once on each computer, even when the library folder is shared. Service lists made before campuses belong to the first campus. People can be limited to some campuses (Admins can sign in anywhere).',
    simple:
      'When people and PINs are turned on, Zamar starts by asking "Who is running today?". Tap your name and type your PIN.\n\nEach person has a role. An Admin can change everything. A Planner gets the songs and lists ready. Someone who runs the screen can show songs and verses, blank the screen, show the logo and fix a typo.\n\nTo let the next person take over, press "Switch person" at the top. The big screen keeps showing what it showed.\n\nForgot the Admin PIN? Press "Forgot the Admin PIN?" and type the recovery code that was written down.\n\nSetting this up is in Settings, in Pro.'
  }
} satisfies Record<string, Word>

export const ROLES_HELP: HelpTopic[] = [
  {
    id: 'roles',
    title: 'help.roles.title',
    body: 'help.roles.body',
    also: 'permissions users people sign in login log in pin password role admin planner operator volunteer switch person campus campuses site multi recovery forgot audit log what changed who',
    proOnly: true
  }
]
