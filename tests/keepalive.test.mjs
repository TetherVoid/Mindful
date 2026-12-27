// /api/keepalive against a local stub — no project, no network.
//
// What this pins down: without the right CRON_SECRET the function touches
// nothing, and with it the function makes exactly one anonymous call to keepalive_ping() (the anon
// key, never a user token or the service key) and returns nothing it read.
//
// Run: node --test 'tests/*.test.mjs'   (npm run verify runs it too)

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'

const SECRET = 'stub-cron-secret-0123456789'
const stub = { status: 200 }
const seen = []

const server = http.createServer((req, res) => {
  seen.push({ method: req.method, url: req.url, auth: req.headers.authorization, apikey: req.headers.apikey })
  res.writeHead(stub.status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify([{ id: 'should-never-be-returned' }]))
})

let handler

before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  for (const name of ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY']) delete process.env[name]
  process.env.SUPABASE_URL = `http://127.0.0.1:${server.address().port}`
  process.env.SUPABASE_ANON_KEY = 'stub-anon-key'
  process.env.CRON_SECRET = SECRET
  ;({ default: handler } = await import('../api/keepalive.js'))
})

after(() => server.close())

function reset(overrides = {}) {
  Object.assign(stub, { status: 200 }, overrides)
  seen.length = 0
}

function call({ method = 'GET', token } = {}) {
  const req = { method, headers: token ? { authorization: `Bearer ${token}` } : {} }
  const res = {
    statusCode: 0,
    headers: {},
    payload: undefined,
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value
    },
    status(code) {
      this.statusCode = code
      return this
    },
    json(value) {
      this.payload = value
      return this
    },
  }
  return handler(req, res).then(() => res)
}

test('refuses anything but GET', async () => {
  reset()
  const res = await call({ method: 'POST', token: SECRET })
  assert.equal(res.statusCode, 405)
  assert.equal(seen.length, 0)
})

test('without the secret it answers 401 and reads nothing', async () => {
  reset()
  assert.equal((await call()).statusCode, 401)
  assert.equal((await call({ token: 'wrong' })).statusCode, 401)
  assert.equal((await call({ token: `${SECRET}x` })).statusCode, 401)
  assert.equal(seen.length, 0)
})

test('with no CRON_SECRET configured it refuses everyone', async () => {
  reset()
  delete process.env.CRON_SECRET
  try {
    assert.equal((await call({ token: SECRET })).statusCode, 401)
    assert.equal((await call({ token: '' })).statusCode, 401)
  } finally {
    process.env.CRON_SECRET = SECRET
  }
  assert.equal(seen.length, 0)
})

test('with the secret it makes one anonymous keepalive_ping() call and returns none of it', async () => {
  reset()
  const res = await call({ token: SECRET })
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.payload, { ok: true })
  assert.equal(res.headers['cache-control'], 'no-store, private')
  assert.equal(seen.length, 1)
  assert.equal(seen[0].method, 'POST')
  assert.equal(seen[0].url, '/rest/v1/rpc/keepalive_ping')
  assert.equal(seen[0].apikey, 'stub-anon-key')
  assert.equal(seen[0].auth, 'Bearer stub-anon-key')
})

test('an upstream failure is reported, not hidden', async () => {
  reset({ status: 500 })
  const res = await call({ token: SECRET })
  assert.equal(res.statusCode, 502)
  assert.deepEqual(res.payload, { ok: false })
})
