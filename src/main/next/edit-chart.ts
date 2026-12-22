// Printed chord charts: the song editor sends the song as it is on screen and
// the choices made; the chart page (src/shared/next/more-chart.ts) is built
// here again from that, loaded into a hidden window with scripts off, and
// printed or saved as a PDF.

import { app, BrowserWindow, dialog, shell } from 'electron'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { cleanCapo, cleanSteps } from '../../shared/chords'
import { CHART_LABEL_KEYS, chartFileName, chartHtml, cleanChartOptions, type ChartLabels, type ChartSong } from '../../shared/next/more-chart'
import type { Translate, WordKey } from '../../shared/words'

export type ChartResult = { ok: true; file?: string } | { ok: false; reason: 'cancelled' | 'failed'; detail?: string }

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')

/** Never trust what a window sends: keep only what a chart needs, at sensible sizes. */
export function cleanChartSong(raw: unknown): ChartSong {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    title: str(r.title, 300),
    author: str(r.author, 300),
    copyright: str(r.copyright, 500),
    ccli: str(r.ccli, 40),
    lyrics: str(r.lyrics, 200_000),
    arrangement: str(r.arrangement, 500),
    key: str(r.key, 8),
    transpose: cleanSteps(Number(r.transpose) || 0),
    capo: cleanCapo(r.capo)
  }
}

export function chartLabels(t: Translate): ChartLabels {
  const out = {} as ChartLabels
  // The blanks ({key}, {n}) are filled in by the chart itself.
  for (const [k, word] of Object.entries(CHART_LABEL_KEYS)) out[k as keyof ChartLabels] = t(word as WordKey, { key: '{key}', n: '{n}' })
  return out
}

/** Paper most printers in this country hold: Letter in North America, A4 elsewhere. */
function paper(): 'Letter' | 'A4' {
  return /^(en-US|en-CA|es-MX|es-US|fr-CA|en-PH|es-CO|es-CL|es-VE)$/i.test(app.getLocale()) ? 'Letter' : 'A4'
}

async function withChart<T>(html: string, fn: (win: BrowserWindow) => Promise<T>): Promise<T> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zamar-chart-'))
  const win = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: { javascript: false, sandbox: true } })
  try {
    const file = path.join(dir, 'chart.html')
    fs.writeFileSync(file, html)
    await win.loadFile(file)
    return await fn(win)
  } finally {
    win.destroy()
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

export interface ChartParts {
  t: Translate
  window(): BrowserWindow | null
}

/** Save the chart as a PDF where the person chooses. */
export async function saveChartPdf(p: ChartParts, rawSong: unknown, rawOptions: unknown): Promise<ChartResult> {
  const song = cleanChartSong(rawSong)
  const options = cleanChartOptions(rawOptions)
  const win = p.window()
  const name = chartFileName(song, p.t('more.chart.fileWord'))
  const pick = win
    ? await dialog.showSaveDialog(win, { title: p.t('more.chart.saveTitle'), defaultPath: path.join(app.getPath('documents'), name), filters: [{ name: 'PDF', extensions: ['pdf'] }] })
    : null
  if (!pick || pick.canceled || !pick.filePath) return { ok: false, reason: 'cancelled' }
  try {
    const pdf = await withChart(chartHtml(song, options, chartLabels(p.t)), (w) => w.webContents.printToPDF({ printBackground: true, pageSize: paper(), preferCSSPageSize: false }))
    const file = /\.pdf$/i.test(pick.filePath) ? pick.filePath : `${pick.filePath}.pdf`
    fs.writeFileSync(file, pdf)
    // Open it, so the person sees it and can print from their usual PDF program. Not when a test is driving.
    if (!process.env.ZAMAR_LIBRARY) void shell.openPath(file)
    return { ok: true, file }
  } catch (e) {
    return { ok: false, reason: 'failed', detail: e instanceof Error ? e.message : String(e) }
  }
}

/** Print the chart with the computer's own print window. */
export async function printChart(p: ChartParts, rawSong: unknown, rawOptions: unknown): Promise<ChartResult> {
  const html = chartHtml(cleanChartSong(rawSong), cleanChartOptions(rawOptions), chartLabels(p.t))
  try {
    return await withChart(
      html,
      (w) =>
        new Promise<ChartResult>((resolve) => {
          w.webContents.print({ silent: false, printBackground: true, pageSize: paper() }, (ok, reason) => {
            if (ok) resolve({ ok: true })
            else resolve(/cancel/i.test(reason ?? '') ? { ok: false, reason: 'cancelled' } : { ok: false, reason: 'failed', detail: reason })
          })
        })
    )
  } catch (e) {
    return { ok: false, reason: 'failed', detail: e instanceof Error ? e.message : String(e) }
  }
}
