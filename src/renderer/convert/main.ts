/// <reference types="vite/client" />
// A hidden page that turns PDF pages into pictures with pdf.js. The main
// process drives it with executeJavaScript, one page at a time.

import { getDocument, GlobalWorkerOptions, type PDFDocumentLoadingTask, type PDFDocumentProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = workerUrl

let task: PDFDocumentLoadingTask | null = null
let doc: PDFDocumentProxy | null = null

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

const api = {
  /** Open a PDF; returns the number of pages. */
  async open(b64: string): Promise<number> {
    if (task) await task.destroy()
    task = getDocument({ data: fromBase64(b64) })
    doc = await task.promise
    return doc.numPages
  },
  /** Draw page n (from 1) at the given width; returns a PNG data URL and its size. */
  async page(n: number, width: number): Promise<{ url: string; width: number; height: number }> {
    if (!doc) throw new Error('No PDF is open')
    const page = await doc.getPage(n)
    const base = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: width / base.width })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(viewport.width)
    canvas.height = Math.round(viewport.height)
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    await page.render({ canvas, canvasContext: ctx, viewport }).promise
    page.cleanup()
    return { url: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height }
  },
  async close(): Promise<void> {
    if (task) await task.destroy()
    task = null
    doc = null
  }
}

;(window as unknown as { zamarPdf: typeof api }).zamarPdf = api
document.title = 'ready'
