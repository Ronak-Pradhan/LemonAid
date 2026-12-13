// Offline fixtures only. Run with: node --test scripts/check-string-311.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import { browserRequest, verifyArticle } from './check-string-311.mjs'

function example(change = {}) {
  return { structuredContent: {
    statusCode: 200,
    finalUrl: browserRequest().url,
    steps: browserRequest().actions.map(({ type }, index) => ({ type, index, ok: true, durationMs: 10 })),
    body: [
      '#### Apartment Maintenance Complaint', 'Contact information and plumbing fixtures',
      '#### Public Area Maintenance Complaint', 'Other plumbing fixtures',
      '#### What Happens Next', 'HPD investigates.',
    ].join('\n'),
    ...change,
  } }
}

test('the only actions allowed are waits and two specific article expanders', () => {
  const { url, actions } = browserRequest()
  assert.equal(url, 'https://portal.311.nyc.gov/article/?kanumber=KA-01074')
  assert.deepEqual(actions.map(a => a.type), ['wait', 'click', 'wait', 'wait', 'click', 'wait'])
  assert.deepEqual(actions.filter(a => a.type === 'click').map(a => a.selector), [
    'button[data-target="#collapse20"][aria-controls="collapse20"]:not([type="submit"])',
    'button[data-target="#collapse50"][aria-controls="collapse50"]:not([type="submit"])',
  ])
})

test('only measurements and labels leave the check, including settling warnings', () => {
  const result = example({ headers: { cookie: 'private' } })
  result.structuredContent.steps[1].settleTimedOut = true
  const report = verifyArticle(result)
  assert.equal(report.verified.length, 3)
  assert.equal(report.steps[1].warning, 'settle timeout')
  assert.doesNotMatch(JSON.stringify(report), /private|HPD investigates/)
})

test('rejects quota errors, redirects, partial results and failed actions', () => {
  assert.throws(() => verifyArticle({ isError: true }), /expected NYC311/)
  for (const change of [{ statusCode: 429 }, { finalUrl: 'https://example.com' }, { partial: true }, { steps: [] }]) {
    assert.throws(() => verifyArticle(example(change)))
  }
  const result = example()
  result.structuredContent.steps[2].ok = false
  assert.throws(() => verifyArticle(result), /both guidance panels/)
})

test('a public-area plumbing mention cannot satisfy the apartment check', () => {
  const result = example()
  result.structuredContent.body = result.structuredContent.body.replace('and plumbing fixtures', '')
  assert.throws(() => verifyArticle(result), /verify apartment/)
})
