import type { PSM, Worker } from 'tesseract.js'
import { compareReadings, toRows, type PhotoHours } from '../lib/photoHours'

/** Letters are read best at about this size. Larger only takes longer. */
const LONG_SIDE = 1800
const MOST_ENLARGED = 3
/** A slow phone on a slow connection still makes it. */
const TOO_LONG_MS = 90_000

/** Grey, and large enough: a screenshot from a computer has very small letters. */
async function prepare(file: Blob): Promise<HTMLCanvasElement> {
  const image = await createImageBitmap(file)
  const scale = Math.min(MOST_ENLARGED, LONG_SIDE / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No canvas')
  context.imageSmoothingQuality = 'high'
  context.filter = 'grayscale(1)'
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  return canvas
}

/** Reads opening hours from a picture, in English and Greek. It is read in this browser and not sent anywhere. */
export async function hoursFromPhoto(file: Blob): Promise<PhotoHours | null> {
  const picture = await prepare(file)
  // About 9 MB, so only when somebody has a picture to read.
  const [{ default: tesseract }, worker, core] = await Promise.all([
    import('tesseract.js'),
    import('tesseract.js/dist/worker.min.js?url'),
    import('tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url'),
  ])
  // It reports some failures only here, and otherwise never answers.
  let giveUp: (reason: Error) => void = () => {}
  const failure = new Promise<never>((_, reject) => { giveUp = reject })
  const timer = setTimeout(() => giveUp(new Error('Reading took too long')), TOO_LONG_MS)
  const starting = tesseract.createWorker(['eng', 'ell'], tesseract.OEM.LSTM_ONLY, {
    workerPath: worker.default, corePath: core.default, langPath: `${location.origin}/photo-languages`,
    workerBlobURL: false, cacheMethod: 'none', errorHandler: (reason: unknown) => giveUp(new Error(String(reason))),
  })
  try {
    return await Promise.race([read(await Promise.race([starting, failure]), picture, [tesseract.PSM.SINGLE_BLOCK, tesseract.PSM.AUTO]), failure])
  } finally {
    clearTimeout(timer)
    void starting.then((reader) => reader.terminate())
  }
}

async function read(reader: Worker, picture: HTMLCanvasElement, modes: PSM[]): Promise<PhotoHours | null> {
  const readings: string[] = []
  for (const mode of modes) {
    await reader.setParameters({ tessedit_pageseg_mode: mode })
    const { data } = await reader.recognize(picture, {}, { blocks: true })
    readings.push(toRows((data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)))))
  }
  return compareReadings(readings[0] ?? '', readings[1] ?? '')
}
