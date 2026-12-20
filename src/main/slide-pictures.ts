// Turn each slide of a presentation into a picture, using the best program on
// this computer: PowerPoint, then Keynote (Mac), then LibreOffice, and finally
// Zamar's own drawing of the slide when none of them is installed.

import { BrowserWindow } from 'electron'
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import type { PictureTool } from '../shared/types'
import type { Deck } from './importers/pptx'
import { deckHtml } from './importers/deck-html'

export type { PictureTool }

/** Width of the pictures Zamar makes. Height follows the slide shape. */
export const PICTURE_WIDTH = 1920

const isWin = process.platform === 'win32'
const isMac = process.platform === 'darwin'

function run(file: string, args: string[], opts: { timeout?: number; env?: NodeJS.ProcessEnv } = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(file, args, { timeout: opts.timeout ?? 300000, windowsHide: true, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, ...opts.env } }, (err, stdout, stderr) => {
      if (err) reject(new Error((stderr || err.message).toString().trim().slice(0, 500)))
      else resolve(stdout.toString())
    })
  })
}

// ---------------------------------------------------------------- what is installed

function libreOfficePath(): string | null {
  const candidates = isWin
    ? [
        path.join(process.env.ProgramFiles ?? 'C:\\Program Files', 'LibreOffice', 'program', 'soffice.exe'),
        path.join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'LibreOffice', 'program', 'soffice.exe')
      ]
    : isMac
      ? ['/Applications/LibreOffice.app/Contents/MacOS/soffice', path.join(os.homedir(), 'Applications/LibreOffice.app/Contents/MacOS/soffice')]
      : ['/usr/bin/soffice', '/usr/local/bin/soffice', '/usr/bin/libreoffice', '/snap/bin/libreoffice', '/opt/libreoffice/program/soffice']
  return candidates.find((c) => fs.existsSync(c)) ?? null
}

async function hasWindowsPowerPoint(): Promise<boolean> {
  try {
    await run('reg', ['query', 'HKCR\\PowerPoint.Application\\CLSID'], { timeout: 10000 })
    return true
  } catch {
    return false
  }
}

const MAC_POWERPOINT = '/Applications/Microsoft PowerPoint.app'
const MAC_KEYNOTE = '/Applications/Keynote.app'

/** The ways this computer can make pictures of a file's slides, best first. */
export async function pictureTools(ext: string): Promise<PictureTool[]> {
  const e = ext.toLowerCase()
  const tools: PictureTool[] = []
  if (e === 'pdf') return ['pdf']
  if (e === 'key') return isMac && fs.existsSync(MAC_KEYNOTE) ? ['keynote'] : []
  if (process.env.ZAMAR_NO_OFFICE !== '1') {
    if (isWin && (await hasWindowsPowerPoint())) tools.push('powerpoint')
    if (isMac && fs.existsSync(MAC_POWERPOINT)) tools.push('powerpoint')
    if (isMac && fs.existsSync(MAC_KEYNOTE)) tools.push('keynote')
    if (libreOfficePath()) tools.push('libreoffice')
  }
  if (e === 'pptx') tools.push('zamar')
  return tools
}

// ---------------------------------------------------------------- work folders

function workDir(): string {
  const d = path.join(os.tmpdir(), 'zamar-convert', randomUUID())
  fs.mkdirSync(d, { recursive: true })
  return d
}

/**
 * Mac Office and Keynote are sandboxed: they can always read and write inside
 * their own container, so files are copied there to avoid "grant access" prompts.
 */
function sandboxDir(bundleId: string): string {
  const container = path.join(os.homedir(), 'Library', 'Containers', bundleId, 'Data')
  if (fs.existsSync(container)) {
    const d = path.join(container, 'ZamarConvert', randomUUID())
    fs.mkdirSync(d, { recursive: true })
    return d
  }
  return workDir()
}

function cleanup(dir: string): void {
  try {
    fs.rmSync(dir, { recursive: true, force: true })
  } catch {
    // leave it for the system to clear
  }
}

const appleString = (s: string) => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'

function powershell(script: string, env: NodeJS.ProcessEnv): Promise<string> {
  const encoded = Buffer.from(script, 'utf16le').toString('base64')
  return run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], { env })
}

// ---------------------------------------------------------------- PowerPoint on Windows

const WIN_EXPORT = `
$ErrorActionPreference = 'Stop'
$app = New-Object -ComObject PowerPoint.Application
$p = $app.Presentations.Open($env:ZAMAR_SRC, -1, 0, 0)
try {
  $w = [int]$env:ZAMAR_WIDTH
  $h = [int][Math]::Round($w * $p.PageSetup.SlideHeight / $p.PageSetup.SlideWidth)
  $i = 0
  foreach ($s in $p.Slides) {
    if ($s.SlideShowTransition.Hidden -ne 0) { continue }
    $i++
    $s.Export((Join-Path $env:ZAMAR_OUT ('slide{0:D4}.png' -f $i)), 'PNG', $w, $h)
  }
} finally {
  $p.Close()
  if ($app.Presentations.Count -eq 0) { $app.Quit() }
}
`

const WIN_SAVE_PPTX = `
$ErrorActionPreference = 'Stop'
$app = New-Object -ComObject PowerPoint.Application
$p = $app.Presentations.Open($env:ZAMAR_SRC, -1, 0, 0)
try { $p.SaveAs($env:ZAMAR_DEST, 24) } finally {
  $p.Close()
  if ($app.Presentations.Count -eq 0) { $app.Quit() }
}
`

// ---------------------------------------------------------------- PDF and pictures

export interface SlidePictures {
  pngs: Buffer[]
}

type Progress = (done: number, total: number) => void

function readPngs(dir: string): Buffer[] {
  return fs
    .readdirSync(dir)
    .filter((f) => /\.png$/i.test(f))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((f) => fs.readFileSync(path.join(dir, f)))
}

let convertWin: BrowserWindow | null = null
let loadConvertPage: ((win: BrowserWindow) => void) | null = null

export function setConvertPageLoader(fn: (win: BrowserWindow) => void): void {
  loadConvertPage = fn
}

async function converter(): Promise<BrowserWindow> {
  if (convertWin && !convertWin.isDestroyed()) return convertWin
  const win = new BrowserWindow({ show: false, width: 400, height: 300, webPreferences: { sandbox: true, contextIsolation: true, backgroundThrottling: false } })
  convertWin = win
  win.on('closed', () => {
    if (convertWin === win) convertWin = null
  })
  await new Promise<void>((resolve, reject) => {
    win.webContents.once('did-finish-load', () => resolve())
    win.webContents.once('did-fail-load', (_e, _c, desc) => reject(new Error(desc)))
    loadConvertPage!(win)
  })
  // Wait for the page's script to set itself up.
  for (let i = 0; i < 100; i++) {
    if (await win.webContents.executeJavaScript('!!window.zamarPdf')) break
    await new Promise((r) => setTimeout(r, 50))
  }
  return win
}

/** Draw every page of a PDF as a picture. */
export async function pdfPictures(pdf: Uint8Array, onProgress?: Progress): Promise<Buffer[]> {
  const win = await converter()
  const b64 = Buffer.from(pdf).toString('base64')
  const pages = (await win.webContents.executeJavaScript(`window.zamarPdf.open(${JSON.stringify(b64)})`)) as number
  const out: Buffer[] = []
  for (let n = 1; n <= pages; n++) {
    const r = (await win.webContents.executeJavaScript(`window.zamarPdf.page(${n}, ${PICTURE_WIDTH})`)) as { url: string }
    out.push(Buffer.from(r.url.replace(/^data:image\/png;base64,/, ''), 'base64'))
    onProgress?.(n, pages)
  }
  await win.webContents.executeJavaScript('window.zamarPdf.close()')
  return out
}

export function closeConverter(): void {
  if (convertWin && !convertWin.isDestroyed()) convertWin.destroy()
  convertWin = null
}

/**
 * Zamar's own drawing: every slide laid out as a web page, printed to PDF by a
 * hidden window, then drawn as pictures like any other PDF.
 */
export async function drawDeck(deck: Deck, onProgress?: Progress): Promise<Buffer[]> {
  const dir = workDir()
  const saved = new Map<string, string | null>()
  const pictureUrl = (zipPath: string): string | null => {
    if (saved.has(zipPath)) return saved.get(zipPath)!
    const data = deck.files[zipPath]
    // Chromium cannot show Windows metafiles; those pictures are left out.
    if (!data || /\.(emf|wmf|tiff?)$/i.test(zipPath)) {
      saved.set(zipPath, null)
      return null
    }
    const file = path.join(dir, `m${saved.size}${path.extname(zipPath).toLowerCase()}`)
    fs.writeFileSync(file, data)
    const url = pathToFileURL(file).toString()
    saved.set(zipPath, url)
    return url
  }
  const win = new BrowserWindow({ show: false, width: 800, height: 600, webPreferences: { javascript: false, sandbox: true } })
  try {
    const slides = deck.slides.filter((s) => !s.hidden)
    const file = path.join(dir, 'slides.html')
    const widthPx = 1280
    const heightPx = Math.round((deck.height / deck.width) * widthPx)
    fs.writeFileSync(file, deckHtml(deck, slides, widthPx, pictureUrl))
    await win.loadFile(file)
    // 96 CSS pixels to the inch.
    const pdf = await win.webContents.printToPDF({
      printBackground: true,
      pageSize: { width: widthPx / 96, height: heightPx / 96 },
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      scale: 1
    })
    return await pdfPictures(new Uint8Array(pdf), onProgress)
  } finally {
    win.destroy()
    cleanup(dir)
  }
}

/** Make pictures of every shown slide with the chosen program. */
export async function slidePictures(src: string, tool: PictureTool, deck: Deck | null, onProgress?: Progress): Promise<Buffer[]> {
  if (tool === 'zamar') {
    if (!deck) throw new Error('Zamar can only draw .pptx files itself.')
    return drawDeck(deck, onProgress)
  }
  if (tool === 'pdf') return pdfPictures(new Uint8Array(fs.readFileSync(src)), onProgress)
  if (tool === 'powerpoint' && isWin) {
    const out = workDir()
    try {
      await powershell(WIN_EXPORT, { ZAMAR_SRC: src, ZAMAR_OUT: out, ZAMAR_WIDTH: String(PICTURE_WIDTH) })
      const pngs = readPngs(out)
      if (!pngs.length) throw new Error('PowerPoint made no pictures.')
      onProgress?.(pngs.length, pngs.length)
      return pngs
    } finally {
      cleanup(out)
    }
  }
  // Every other route saves a PDF first, then draws its pages.
  const pdf = await toPdf(src, tool)
  try {
    return await pdfPictures(new Uint8Array(fs.readFileSync(pdf.file)), onProgress)
  } finally {
    cleanup(pdf.dir)
  }
}

async function toPdf(src: string, tool: PictureTool): Promise<{ file: string; dir: string }> {
  const ext = path.extname(src)
  if (tool === 'libreoffice') {
    const soffice = libreOfficePath()
    if (!soffice) throw new Error('LibreOffice was not found.')
    const dir = workDir()
    const profile = pathToFileURL(path.join(os.tmpdir(), 'zamar-libreoffice-profile')).toString()
    await run(soffice, [`-env:UserInstallation=${profile}`, '--headless', '--norestore', '--convert-to', 'pdf', '--outdir', dir, src])
    const file = fs.readdirSync(dir).find((f) => /\.pdf$/i.test(f))
    if (!file) throw new Error('LibreOffice could not convert this file.')
    return { file: path.join(dir, file), dir }
  }
  if (tool === 'powerpoint' && isMac) {
    const dir = sandboxDir('com.microsoft.Powerpoint')
    const inFile = path.join(dir, 'in' + ext)
    const outFile = path.join(dir, 'out.pdf')
    fs.copyFileSync(src, inFile)
    await run('osascript', [
      '-e', 'tell application "Microsoft PowerPoint"',
      '-e', `open (POSIX file ${appleString(inFile)})`,
      '-e', 'set p to active presentation',
      '-e', `save p in ((POSIX file ${appleString(outFile)}) as string) as save as PDF`,
      '-e', 'close p saving no',
      '-e', 'end tell'
    ])
    if (!fs.existsSync(outFile)) throw new Error('PowerPoint did not save the slides.')
    return { file: outFile, dir }
  }
  if (tool === 'keynote' && isMac) {
    const dir = sandboxDir('com.apple.iWork.Keynote')
    const inFile = path.join(dir, 'in' + ext)
    const outFile = path.join(dir, 'out.pdf')
    fs.copyFileSync(src, inFile)
    await run('osascript', [
      '-e', 'tell application "Keynote"',
      '-e', `set d to open (POSIX file ${appleString(inFile)})`,
      '-e', `export d to (POSIX file ${appleString(outFile)}) as PDF`,
      '-e', 'close d saving no',
      '-e', 'end tell'
    ])
    if (!fs.existsSync(outFile)) throw new Error('Keynote did not save the slides.')
    return { file: outFile, dir }
  }
  throw new Error('This way of making pictures is not available on this computer.')
}

/** Turn an old .ppt or a Keynote file into .pptx so its words can be read. Returns null when no program can. */
export async function toPptx(src: string, tools: PictureTool[]): Promise<Buffer | null> {
  for (const tool of tools) {
    try {
      if (tool === 'powerpoint' && isWin) {
        const dir = workDir()
        const dest = path.join(dir, 'out.pptx')
        try {
          await powershell(WIN_SAVE_PPTX, { ZAMAR_SRC: src, ZAMAR_DEST: dest })
          return fs.readFileSync(dest)
        } finally {
          cleanup(dir)
        }
      }
      if (tool === 'libreoffice') {
        const soffice = libreOfficePath()
        if (!soffice) continue
        const dir = workDir()
        try {
          const profile = pathToFileURL(path.join(os.tmpdir(), 'zamar-libreoffice-profile')).toString()
          await run(soffice, [`-env:UserInstallation=${profile}`, '--headless', '--norestore', '--convert-to', 'pptx', '--outdir', dir, src])
          const f = fs.readdirSync(dir).find((x) => /\.pptx$/i.test(x))
          if (f) return fs.readFileSync(path.join(dir, f))
        } finally {
          cleanup(dir)
        }
      }
      if (tool === 'keynote' && isMac) {
        const dir = sandboxDir('com.apple.iWork.Keynote')
        try {
          const inFile = path.join(dir, 'in' + path.extname(src))
          const outFile = path.join(dir, 'out.pptx')
          fs.copyFileSync(src, inFile)
          await run('osascript', [
            '-e', 'tell application "Keynote"',
            '-e', `set d to open (POSIX file ${appleString(inFile)})`,
            '-e', `export d to (POSIX file ${appleString(outFile)}) as Microsoft PowerPoint`,
            '-e', 'close d saving no',
            '-e', 'end tell'
          ])
          if (fs.existsSync(outFile)) return fs.readFileSync(outFile)
        } finally {
          cleanup(dir)
        }
      }
    } catch (e) {
      console.error(`Could not convert with ${tool}`, e)
    }
  }
  return null
}
