/** Where a short Google Maps link leads. A browser is not allowed to see it, so it is asked here. */
export async function mapLink(request: Request): Promise<Response> {
  const answer = (status: number, url: string | null) =>
    Response.json({ url }, { status, headers: { 'cache-control': status === 200 ? 'private, max-age=86400' : 'no-store' } })
  if (request.method !== 'GET') return answer(405, null)
  // Only the code of a Google link is taken, so nothing else can be opened through here.
  const path = new URL(request.url).searchParams.get('path') ?? ''
  const code = path.match(/^(maps\/)?([\w-]{5,60})$/)
  if (!code) return answer(400, null)
  try {
    const link = code[1] ? `https://goo.gl/maps/${code[2]}` : `https://maps.app.goo.gl/${code[2]}`
    const response = await fetch(link, { redirect: 'manual', signal: AbortSignal.timeout(8000) })
    if (response.status === 404) return answer(404, null)
    const target = URL.parse(response.headers.get('location') ?? '')
    const isMaps = target && /^((www|maps)\.)?google\.(com|[a-z]{2}|com?\.[a-z]{2})$/.test(target.hostname)
    return isMaps ? answer(200, target.href) : answer(502, null)
  } catch {
    return answer(502, null)
  }
}
