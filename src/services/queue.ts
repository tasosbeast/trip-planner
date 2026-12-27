type Job = { signal: AbortSignal; run: () => Promise<void>; drop: (reason: unknown) => void }

const REST_MS = 60_000

/**
 * Asks a shared service one thing at a time, with a pause in between and a rest after it fails.
 * What someone is waiting for goes first.
 */
export function politeQueue(spacingMs: number, name: string) {
  const waiting: Job[] = []
  let busy = false
  let nextAt = 0
  let restUntil = 0

  async function work() {
    if (busy) return
    busy = true
    for (let job = waiting.shift(); job; job = waiting.shift()) {
      const resting = () => Date.now() < restUntil
      if (!job.signal.aborted && !resting()) await new Promise((done) => setTimeout(done, Math.max(0, nextAt - Date.now())))
      if (job.signal.aborted) job.drop(job.signal.reason)
      else if (resting()) job.drop(new Error(`${name} is not answering`))
      else {
        nextAt = Date.now() + spacingMs
        await job.run()
      }
    }
    busy = false
  }

  const add = <T>(ask: (signal: AbortSignal) => Promise<T>, signal: AbortSignal, urgent = false): Promise<T> =>
    new Promise((resolve, reject) => {
      const run = async () => {
        try {
          resolve(await ask(AbortSignal.any([signal, AbortSignal.timeout(10_000)])))
        } catch (error) {
          if (!signal.aborted) restUntil = Date.now() + REST_MS
          reject(error as Error)
        }
      }
      const job = { signal, run, drop: reject }
      if (urgent) waiting.unshift(job)
      else waiting.push(job)
      void work()
    })
  /** For someone who asks again themselves: the next question goes out, at the usual pace. */
  return Object.assign(add, { wake: () => { restUntil = 0 } })
}
