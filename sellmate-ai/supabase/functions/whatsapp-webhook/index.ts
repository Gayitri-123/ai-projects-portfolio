const encoder = new TextEncoder()

function safeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false
  let difference = 0
  for (let index = 0; index < left.length; index++) difference |= left.charCodeAt(index) ^ right.charCodeAt(index)
  return difference === 0
}

Deno.serve(async (request: Request) => {
  if (request.method === 'GET') {
    const url = new URL(request.url)
    const token = Deno.env.get('WHATSAPP_VERIFY_TOKEN')
    const received = url.searchParams.get('hub.verify_token') || ''
    if (token && url.searchParams.get('hub.mode') === 'subscribe' && safeEqual(received, token)) {
      return new Response(url.searchParams.get('hub.challenge') || '', { status: 200 })
    }
    return new Response('Forbidden', { status: 403 })
  }
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const secret = Deno.env.get('META_APP_SECRET')
  const signature = request.headers.get('x-hub-signature-256') || ''
  if (!secret || !/^sha256=[a-f0-9]{64}$/.test(signature)) return new Response('Forbidden', { status: 403 })
  const rawBody = await request.arrayBuffer()
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, rawBody))
  const expected = 'sha256=' + Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('')
  if (!safeEqual(signature, expected)) return new Response('Forbidden', { status: 403 })
  return new Response('Message processing is not configured', { status: 503 })
})