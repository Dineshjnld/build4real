// Node 22+, no site build, accounts, keys or external requests.
import assert from 'node:assert/strict'
import test from 'node:test'
import { Engine } from '../prototype/runtime/engine.js'
import { OtariConnect } from '../prototype/runtime/otari-connect.js'
import { providerForApiKey } from '../prototype/runtime/ui.js'
import { consumeAgentBudget, consumeRemoteBudget, DeadlineClock } from '../prototype/runtime/runner.js'

const base = 'https://caller.example'
const peer = 'https://partner.example'

function stub(t, name, value) {
  const original = Object.getOwnPropertyDescriptor(globalThis, name)
  Object.defineProperty(globalThis, name, { configurable: true, value })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, name, original)
    else delete globalThis[name]
  })
}

function storage() {
  const values = new Map()
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  }
}

for (const region of ['us', 'eu']) {
  test('Otari ' + region.toUpperCase() + ' uses the same region throughout sign-in', async t => {
    const host = region === 'eu' ? 'https://eu.api.otari.ai' : 'https://api.otari.ai'
    const prefix = region === 'eu' ? OtariConnect.EU_KEY_PREFIX : OtariConnect.KEY_PREFIX
    const router = host + '/api/v1'
    const sent = []
    const location = new URL(base + '/#agent')
    let destination
    location.assign = url => { destination = new URL(url) }
    stub(t, 'location', location)
    stub(t, 'sessionStorage', storage())
    stub(t, 'localStorage', storage())
    stub(t, 'history', { replaceState: (_, __, path) => { location.href = new URL(path, base) } })
    stub(t, 'fetch', async (url, options) => {
      sent.push([url, options.method])
      return Response.json({ access_token: prefix + 'fixture' })
    })
    assert.equal(providerForApiKey(prefix + 'fixture').router, router)
    await OtariConnect.start(region)
    assert.equal(destination.origin + destination.pathname, router + '/oauth/apps/authorize')
    const reply = { code: 'fixture', state: destination.searchParams.get('state'), iss: host }
    location.search = new URLSearchParams(reply)
    assert.equal((await OtariConnect.finish()).status, 'connected')
    assert.deepEqual(sent, [[router + '/oauth/apps/token', 'POST']])
    assert.equal(location.href, base + '/#agent')
    await OtariConnect.start(region)
    reply.state = destination.searchParams.get('state')
    reply.iss = region === 'eu' ? OtariConnect.ISSUER : OtariConnect.EU_ISSUER
    location.search = new URLSearchParams(reply)
    assert.equal((await OtariConnect.finish()).status, 'failed')
    assert.equal(sent.length, 1)
  })
}

test('typed and remembered links follow the requesting network policy', async t => {
  const reads = []
  stub(t, 'localStorage', storage())
  stub(t, 'fetch', async (url, options) => {
    reads.push([url, options.credentials, options.redirect])
    return Response.json({ networks: [{ name: 'example' }] })
  })
  const engine = new Engine({ originUrl: base })
  engine.top = { base, manifest: { deployment: { mode: 'static' }, allowed_peers: [peer] } }
  engine.onLinkRequired = () => peer + '/example'
  const resolve = manifest => {
    const network = {
      name: 'requester', config: {}, getLink: () => null, setLink() {},
      findFrontMan: () => 'navigator',
    }
    return engine._makeCtx({ base, network, manifest, llm: {} }).resolveLink('example')
  }
  const closed = { allowed_peers: [] }
  const open = { peer_policy: { mode: 'open' } }
  await assert.rejects(resolve(closed), /Policy/)
  assert.deepEqual(reads, [])
  assert.equal(await resolve(open), peer + '/example')
  assert.deepEqual(reads, [[peer + '/agent-manifest.json', 'omit', 'error']])
  assert.throws(() => engine._assertAllowedPeer(peer, closed), /Policy/)
  assert.equal(engine._storedLink(base, 'requester', 'example'), peer + '/example')
  await assert.rejects(resolve(closed), /Policy/)
  assert.equal(engine._storedLink(base, 'requester', 'example'), '')
  assert.equal(reads.length, 1)
  assert.equal(await engine.requestConsent({ peerOrigin: peer }), 'decline')
  engine.onConsent = () => undefined
  assert.equal(await engine.requestConsent({ peerOrigin: peer }), 'decline')
})

test('consent pauses elapsed time while call limits stay active', async t => {
  let now = 1_000
  t.mock.method(Date, 'now', () => now)
  const engine = new Engine({ originUrl: base })
  const budget = {
    deadline: now + 90_000, agentCalls: 0, maxAgentCalls: 2,
    remoteCalls: 0, maxRemoteCalls: 2, peerCalls: new Map(), maxCallsPerPeer: 1,
  }
  budget.clock = new DeadlineClock(budget)
  t.after(() => budget.clock.end())
  await engine.askVisitor(() => {
    now += 120_000
    assert.equal(consumeAgentBudget(budget), null)
    assert.equal(consumeRemoteBudget(budget, peer), null)
    assert.match(consumeRemoteBudget(budget, peer), /already consulted/)
  }, budget)
  assert.equal(budget.deadline, now + 90_000)
  now = budget.deadline
  assert.match(consumeAgentBudget(budget), /deadline/)
  assert.match(consumeRemoteBudget(budget, peer), /deadline/)
})
