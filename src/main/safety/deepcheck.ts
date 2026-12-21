// The slower part of the check before the service: does every video and sound
// in today's list really play on this computer, and is every font the look
// uses really here? Both can only be answered by a window, so the questions
// are put to the main window as a small script (see mediaFontScript). This
// file has no Electron imports, so the parts around the script can be tested.

import type { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import type { ItemRef, Theme } from '../../shared/types'
import type { CheckLine } from '../../shared/safety'
import { mediaUrl, mimeOf } from '../../shared/media'
import type { WordKey } from '../../shared/words'
import type { BibleStore } from '../bibles'
import { buildItem } from '../items'
import { getMedia } from '../media'
import { serviceItems } from '../services'
import { BUNDLED_FONTS, slideFonts } from './servicefile'
import { familyNames } from '../v1b/fontfile'

export interface MediaTest {
  title: string
  file: string
  url: string
  mime: string
  kind: 'video' | 'audio'
  serviceItemId?: number
}

export type MediaResult = 'ok' | 'codec' | 'noPicture' | 'broken' | 'slow'

export interface FontResult {
  /** The CSS font list, e.g. '"Open Sans", Arial, sans-serif'. */
  css: string
  /** Which named families in it this computer can draw. */
  installed: Record<string, boolean>
}

/** How long one video may take to show its first picture before it counts as slow. */
export const MEDIA_TIMEOUT = 8000
/** Files that very often need converting before a computer can play them. */
const OLD_FORMATS = ['wmv', 'avi', 'flv', 'mpg', 'mpeg', 'vob', 'mkv', '3gp', 'asf', 'divx', 'mts', 'm2ts']

export interface DeepCheckContext {
  db: DatabaseSync
  bibles: BibleStore
  mediaDir: string
  theme: Theme
  backgroundTitle: string
}

/** The videos and sounds today's list (and the moving background) will play. Lost files are left to the other check. */
export function mediaToTest(ctx: DeepCheckContext, serviceId: number): MediaTest[] {
  const out: MediaTest[] = []
  const add = (title: string, file: string, kind: 'video' | 'audio', serviceItemId?: number) => {
    if (!fs.existsSync(path.join(ctx.mediaDir, file))) return
    if (out.some((m) => m.file === file && m.serviceItemId === serviceItemId)) return
    out.push({ title, file, url: mediaUrl(file), mime: mimeOf(file), kind, serviceItemId })
  }
  for (const it of serviceItems(ctx.db, serviceId)) {
    const ref = it.ref as ItemRef
    if (ref.kind !== 'media') continue
    const m = getMedia(ctx.db, ref.mediaId)
    if (m && (m.kind === 'video' || m.kind === 'audio')) add(it.title, m.file, m.kind, it.id)
  }
  if (ctx.theme.backgroundVideo) add(ctx.backgroundTitle, ctx.theme.backgroundVideo, 'video')
  return out
}

/** The font lists the look and today's list use. */
export function fontsToTest(ctx: DeepCheckContext, serviceId: number): string[] {
  const lists = [ctx.theme.fontFamily]
  for (const it of serviceItems(ctx.db, serviceId)) {
    if (it.ref.kind === 'bible') continue
    try {
      slideFonts(buildItem(ctx.db, ctx.bibles, it.ref, ctx.theme)?.slides, lists)
    } catch {
      // nothing to add
    }
  }
  return [...new Set(lists.filter((l) => typeof l === 'string' && l.trim()))]
}

/**
 * The script the main window runs. It loads each file into a hidden video or
 * audio player and waits for the first picture, and measures text to see
 * which fonts exist. Resolves with { media: MediaResult[], fonts: FontResult[] }.
 */
export function mediaFontScript(media: MediaTest[], fonts: string[], timeout = MEDIA_TIMEOUT): string {
  const names = Object.fromEntries(fonts.map((css) => [css, familyNames(css)]))
  return `(async () => {
  const media = ${JSON.stringify(media.map((m) => ({ url: m.url, mime: m.mime, kind: m.kind })))};
  const fonts = ${JSON.stringify(names)};
  const bundled = ${JSON.stringify(BUNDLED_FONTS)};
  const timeout = ${Number(timeout)};
  const testOne = (m) => new Promise((resolve) => {
    const el = document.createElement(m.kind === 'audio' ? 'audio' : 'video');
    el.muted = true;
    el.preload = 'auto';
    let done = false;
    const finish = (r) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { el.removeAttribute('src'); el.load(); } catch (e) {}
      resolve(r);
    };
    const timer = setTimeout(() => finish('slow'), timeout);
    el.addEventListener('loadeddata', () => finish(m.kind === 'video' && !el.videoWidth ? 'noPicture' : 'ok'));
    el.addEventListener('error', () => {
      const code = el.error ? el.error.code : 0;
      finish(code === 3 || code === 4 ? 'codec' : 'broken');
    });
    el.src = m.url;
  });
  const results = new Array(media.length);
  let next = 0;
  const worker = async () => { while (next < media.length) { const i = next++; results[i] = await testOne(media[i]); } };
  await Promise.all([worker(), worker(), worker()]);

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const sample = 'mmmmmmmmmmlli WWWQ@#1 \\u00e9\\u00f1 \\u0905\\u0b85';
  const width = (font) => { ctx.font = '72px ' + font; return ctx.measureText(sample).width; };
  const has = async (name) => {
    if (bundled.includes(name.toLowerCase())) return true;
    const q = '"' + name.replace(/["\\\\]/g, '') + '"';
    try { await document.fonts.load('72px ' + q); } catch (e) {}
    return ['monospace', 'serif', 'sans-serif'].some((g) => width(q + ', ' + g) !== width(g));
  };
  try { await document.fonts.ready; } catch (e) {}
  const fontResults = [];
  for (const [css, list] of Object.entries(fonts)) {
    const installed = {};
    for (const name of list) installed[name] = await has(name);
    fontResults.push({ css, installed });
  }
  return { media: results, fonts: fontResults };
})()`
}

const ext = (file: string) => path.extname(file).slice(1).toLowerCase()

/** Lines for the check from what the window found. */
export function deepCheckLines(media: MediaTest[], results: MediaResult[], fonts: FontResult[], t: (key: WordKey) => string): CheckLine[] {
  const out: CheckLine[] = []
  let good = 0
  media.forEach((m, i) => {
    let r = results[i] ?? 'slow'
    // An old format that fails to open is almost always a codec problem, not a damaged file.
    if (r === 'broken' && OLD_FORMATS.includes(ext(m.file))) r = 'codec'
    const about = { serviceItemId: m.serviceItemId, ...(m.serviceItemId != null ? { fix: 'item' as const } : {}) }
    const vars = { title: m.title, ext: '.' + ext(m.file).toUpperCase() }
    if (r === 'ok') good++
    else if (r === 'codec') out.push({ level: 'problem', key: 'check.videoCodec', vars, ...about })
    else if (r === 'noPicture') out.push({ level: 'problem', key: 'check.videoNoPicture', vars, ...about })
    else if (r === 'broken') out.push({ level: 'problem', key: 'check.videoBroken', vars, ...about })
    else out.push({ level: 'warn', key: 'check.videoSlow', vars, ...about })
  })
  if (media.length && good === media.length) out.push({ level: 'ok', key: 'check.mediaOk', vars: { n: good } })

  let named = 0
  let missing = 0
  for (const f of fonts) {
    const names = Object.keys(f.installed)
    if (!names.length) continue
    named++
    const first = names[0]
    if (f.installed[first]) continue
    missing++
    const fallback = names.find((n) => f.installed[n])
    out.push({ level: 'warn', key: 'check.fontMissing', vars: { font: first, fallback: fallback ? `“${fallback}”` : t('check.fontFallback') }, fix: 'screen' })
  }
  if (named && !missing) out.push({ level: 'ok', key: 'check.fontsOk' })
  return out
}

/** Put the extra lines in with the rest: after today's list and the look, before the computer. */
export function mergeLines(lines: CheckLine[], extra: CheckLine[]): CheckLine[] {
  if (!extra.length) return lines
  const at = lines.findIndex((l) => l.key === 'check.battery' || l.key === 'check.power')
  const out = [...lines]
  out.splice(at < 0 ? out.length : at, 0, ...extra)
  return out
}
