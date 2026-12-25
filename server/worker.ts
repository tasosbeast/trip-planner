import { mapLink } from './mapLink'

/** Cloudflare sends only /api/ here. Everything else is a file: see wrangler.jsonc. */
export default {
  fetch: (request: Request) =>
    new URL(request.url).pathname === '/api/map-link' ? mapLink(request) : new Response('Not found', { status: 404 }),
}
