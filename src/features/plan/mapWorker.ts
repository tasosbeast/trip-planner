import { setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'

/** For every map of the app, which each import this. */
setWorkerUrl(workerUrl)
