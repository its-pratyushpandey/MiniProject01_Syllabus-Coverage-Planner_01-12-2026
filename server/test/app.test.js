import test from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../src/app.js'

test('CORS normalizes comma-separated frontend URLs to valid origins', async (t) => {
  const previousClientUrl = process.env.CLIENT_URL
  process.env.CLIENT_URL = 'https://study-demo.vercel.app/register, https://study-demo.vercel.app/'

  const server = await new Promise((resolve, reject) => {
    const appServer = createApp().listen(0, '127.0.0.1', () => resolve(appServer))
    appServer.on('error', reject)
  })
  t.after(async () => {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()))
    })
    if (previousClientUrl === undefined) delete process.env.CLIENT_URL
    else process.env.CLIENT_URL = previousClientUrl
  })

  const { port } = server.address()
  const baseUrl = `http://127.0.0.1:${port}`
  const allowedPreflight = await fetch(`${baseUrl}/api/ai/rescue`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://study-demo.vercel.app',
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type',
    },
  })
  assert.equal(allowedPreflight.status, 204)
  assert.equal(allowedPreflight.headers.get('access-control-allow-origin'), 'https://study-demo.vercel.app')

  const rejectedOrigin = await fetch(`${baseUrl}/api/ai/rescue`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://untrusted.example',
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type',
    },
  })
  assert.equal(rejectedOrigin.headers.get('access-control-allow-origin'), null)
})
