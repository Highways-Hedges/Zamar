// The Urdu Nastaliq font that comes with Zamar, and the "try a font in your
// own alphabet" preview in the font picker. Pure data and functions.

/** The family name of the built-in Nastaliq font (see src/renderer/common/scriptFonts.css). */
export const NASTALIQ_FAMILY = 'Noto Nastaliq Urdu Variable'

/**
 * The slide font to save when a church picks the built-in Nastaliq font:
 * Urdu (and other Arabic-script) letters use Nastaliq, everything else the usual Inter.
 */
export const NASTALIQ_FONT = `"${NASTALIQ_FAMILY}", "Inter Variable", Inter, "Segoe UI", "Helvetica Neue", Arial, sans-serif`

/** The built-in Inter font, as the look saves it. */
export const INTER_FONT = '"Inter Variable", Inter, "Segoe UI", "Helvetica Neue", Arial, sans-serif'

/**
 * True when the font list starts with a Nastaliq font (the built-in one or one
 * on the computer, such as Jameel Noori Nastaleeq). Nastaliq slopes down along
 * each word, so its lines need much more room than other writing.
 */
export function usesNastaliq(fontFamily: string | undefined): boolean {
  if (!fontFamily) return false
  return /nastal[ie]+q/i.test(fontFamily)
}

/** Put on a slide (or the singers' screen) that uses a Nastaliq font; the CSS gives right-to-left lines taller lines. */
export const NASTALIQ_CLASS = 'zamar-nastaliq'

export interface ScriptSample {
  id: string
  /** The alphabet's name in English, as the person at the computer reads it. */
  name: string
  /** A few words to look at: the start of Psalm 23. */
  sample: string
  /** Letters a font must have to count as "has this alphabet". */
  probe: string
  rtl?: boolean
}

/** Alphabets Zamar can preview. Latin first, then Urdu (the reason this exists), then the rest by name. */
export const SCRIPT_SAMPLES: ScriptSample[] = [
  { id: 'latin', name: 'English (Latin)', sample: 'The Lord is my shepherd; I shall not want.', probe: 'Aaz' },
  { id: 'urdu', name: 'Urdu (اردو)', sample: 'خُداوند میرا چوپان ہے۔ مُجھے کمی نہ ہو گی۔', probe: 'ےٹڑہکیں', rtl: true },
  { id: 'amharic', name: 'Amharic (አማርኛ)', sample: 'እግዚአብሔር እረኛዬ ነው፤ የሚያሳጣኝም የለም።', probe: 'እግዚ' },
  { id: 'arabic', name: 'Arabic (العربية)', sample: 'الرَّبُّ رَاعِيَّ فَلَا يُعْوِزُنِي شَيْءٌ.', probe: 'ابجد', rtl: true },
  { id: 'bengali', name: 'Bengali (বাংলা)', sample: 'সদাপ্রভু আমার পালক, আমার অভাব হইবে না।', probe: 'অকব' },
  { id: 'burmese', name: 'Burmese (မြန်မာ)', sample: 'ထာဝရဘုရားသည် ငါ၏သိုးထိန်းဖြစ်တော်မူ၏။', probe: 'ကခဂ' },
  { id: 'gujarati', name: 'Gujarati (ગુજરાતી)', sample: 'યહોવા મારો પાળક છે; મને ખોટ પડશે નહિ.', probe: 'અકગ' },
  { id: 'hebrew', name: 'Hebrew (עברית)', sample: 'יְהוָה רֹעִי לֹא אֶחְסָר׃', probe: 'אבג', rtl: true },
  { id: 'hindi', name: 'Hindi (हिन्दी)', sample: 'यहोवा मेरा चरवाहा है, मुझे कुछ घटी न होगी।', probe: 'अकग' },
  { id: 'kannada', name: 'Kannada (ಕನ್ನಡ)', sample: 'ಯೆಹೋವನು ನನ್ನ ಕುರುಬನು; ನನಗೆ ಕೊರತೆಯಿಲ್ಲ.', probe: 'ಅಕಗ' },
  { id: 'malayalam', name: 'Malayalam (മലയാളം)', sample: 'യഹോവ എന്റെ ഇടയനാകുന്നു; എനിക്കു മുട്ടുണ്ടാകയില്ല.', probe: 'അകഗ' },
  { id: 'odia', name: 'Odia (ଓଡ଼ିଆ)', sample: 'ସଦାପ୍ରଭୁ ମୋହର ପାଳକ; ମୋହର ଅଭାବ ହେବ ନାହିଁ।', probe: 'ଅକଗ' },
  { id: 'persian', name: 'Persian (فارسی)', sample: 'خداوند شبان من است؛ محتاج به هیچ چیز نخواهم بود.', probe: 'پچژگی', rtl: true },
  { id: 'punjabi', name: 'Punjabi (ਪੰਜਾਬੀ)', sample: 'ਯਹੋਵਾਹ ਮੇਰਾ ਅਯਾਲੀ ਹੈ, ਮੈਨੂੰ ਥੁੜ ਨਹੀਂ ਹੋਵੇਗੀ।', probe: 'ਅਕਗ' },
  { id: 'sinhala', name: 'Sinhala (සිංහල)', sample: 'ස්වාමීන්වහන්සේ මාගේ එඬේරාය; මට හිඟයක් නොවන්නේය.', probe: 'අකග' },
  { id: 'tamil', name: 'Tamil (தமிழ்)', sample: 'கர்த்தர் என் மேய்ப்பராயிருக்கிறார்; நான் தாழ்ச்சியடையேன்.', probe: 'அகச' },
  { id: 'telugu', name: 'Telugu (తెలుగు)', sample: 'యెహోవా నా కాపరి, నాకు లేమి కలుగదు.', probe: 'అకగ' },
  { id: 'thai', name: 'Thai (ไทย)', sample: 'พระเยโฮวาห์ทรงเป็นผู้เลี้ยงดูข้าพเจ้า ข้าพเจ้าจะไม่ขัดสน', probe: 'กขค' }
]

export function scriptSample(id: string): ScriptSample {
  return SCRIPT_SAMPLES.find((s) => s.id === id) ?? SCRIPT_SAMPLES[0]
}

/** The alphabets a font has, given a test for one letter (by code point). */
export function scriptsCovered(has: (codePoint: number) => boolean): string[] {
  return SCRIPT_SAMPLES.filter((s) => [...s.probe].every((ch) => has(ch.codePointAt(0)!))).map((s) => s.id)
}

/** One font the picker can offer. */
export interface PickerFont {
  /** The name shown, e.g. "Noto Nastaliq Urdu". */
  name: string
  /** The font list saved in the look when it is chosen. */
  css: string
  /** Comes with Zamar, so it also works on the next computer. */
  builtIn: boolean
  /** Ids of the alphabets it has (see SCRIPT_SAMPLES). */
  scripts: string[]
}

/** The fonts that come with Zamar and can be chosen as the slide font. */
export const BUILT_IN_FONTS: PickerFont[] = [
  { name: 'Inter', css: INTER_FONT, builtIn: true, scripts: ['latin'] },
  { name: 'Noto Nastaliq Urdu', css: NASTALIQ_FONT, builtIn: true, scripts: ['urdu', 'arabic', 'persian'] }
]

/** A font on this computer, as the look saves it: Inter fills in whatever it lacks. */
export function systemFontCss(family: string): string {
  return `"${family.replace(/["\\]/g, '')}", "Inter Variable", Inter, sans-serif`
}

/**
 * The picker's list for one alphabet: built-in fonts first, then the computer's
 * fonts by name, each once. With onlyWithLetters, fonts that lack the alphabet are left out.
 */
export function pickerFonts(system: { family: string; scripts: string[] }[], scriptId: string, onlyWithLetters: boolean): PickerFont[] {
  const seen = new Set(BUILT_IN_FONTS.map((f) => f.name.toLowerCase()))
  const rest: PickerFont[] = []
  for (const f of system) {
    const key = f.family.trim().toLowerCase()
    if (!key || seen.has(key)) continue
    seen.add(key)
    rest.push({ name: f.family.trim(), css: systemFontCss(f.family.trim()), builtIn: false, scripts: f.scripts })
  }
  rest.sort((a, b) => a.name.localeCompare(b.name))
  const all = [...BUILT_IN_FONTS, ...rest]
  return onlyWithLetters ? all.filter((f) => f.scripts.includes(scriptId)) : all
}

/** The first font named in a saved font list, for telling which picker row is in use. */
export function firstFamily(css: string): string {
  const m = /^\s*(?:"([^"]+)"|'([^']+)'|([^,]+))/.exec(css || '')
  return (m?.[1] ?? m?.[2] ?? m?.[3] ?? '').trim().toLowerCase()
}

export function sameFont(a: string, b: string): boolean {
  return firstFamily(a) === firstFamily(b)
}
