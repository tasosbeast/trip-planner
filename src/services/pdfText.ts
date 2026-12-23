const MAX_PAGES = 10

type Piece = { str: string; transform: number[]; width: number; height: number }

/** The text of a PDF, line by line as printed. Everything happens in this browser: the file is not sent anywhere. */
export async function pdfText(file: File): Promise<string> {
  const [{ getDocument, GlobalWorkerOptions }, { default: workerUrl }] = await Promise.all([
    import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ])
  GlobalWorkerOptions.workerSrc = workerUrl
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  try {
    const pdf = await task.promise
    const pages: string[] = []
    for (let n = 1; n <= Math.min(pdf.numPages, MAX_PAGES); n++) {
      const content = await (await pdf.getPage(n)).getTextContent()
      pages.push(toLines(content.items.filter((item): item is typeof item & Piece => 'str' in item)))
    }
    return pages.join('\n').normalize('NFC')
  } finally {
    await task.destroy()
  }
}

/** Pieces arrive in drawing order, so rows of a table are put back together by height on the page. */
export function toLines(pieces: Piece[]): string {
  const rows: { y: number; pieces: Piece[] }[] = []
  for (const piece of pieces) {
    if (!piece.str.trim()) continue
    const y = piece.transform[5] ?? 0
    const row = rows.find((r) => Math.abs(r.y - y) <= Math.max(2, piece.height * 0.4))
    if (row) row.pieces.push(piece)
    else rows.push({ y, pieces: [piece] })
  }
  const x = (piece: Piece) => piece.transform[4] ?? 0
  return rows
    .sort((a, b) => b.y - a.y)
    .map((row) => row.pieces.sort((a, b) => x(a) - x(b)).reduce((text, piece, i, all) => {
      const before = all[i - 1]
      // Some tickets place every letter by itself.
      const touching = before && x(piece) - (x(before) + before.width) < Math.max(1, piece.height * 0.15)
      return text + (i === 0 || touching ? '' : ' ') + piece.str
    }, ''))
    .join('\n')
}
