import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { releaseChanges, updateLabel, type UpdateStatus } from '../src/lib/update'

const status: UpdateStatus = {
  current: '0.2.0',
  latest: '0.3.0',
  available: true,
  canInstall: true,
  state: 'idle',
  percent: 0,
}

describe('releaseChanges', () => {
  it('lists the changes of generated notes without authors and links', () => {
    const notes = [
      "## What's Changed",
      '* Update from inside the app by @sunnyegg in https://github.com/sunnyegg/neiro/pull/8',
      '* Play on the first press by @someone in https://github.com/sunnyegg/neiro/pull/9',
      '',
      '## New Contributors',
      '* @someone made their first contribution in https://github.com/sunnyegg/neiro/pull/9',
      '',
      '**Full Changelog**: https://github.com/sunnyegg/neiro/compare/v0.2.0...v0.3.0',
    ].join('\r\n')
    assert.deepEqual(releaseChanges(notes), [
      'Update from inside the app',
      'Play on the first press',
    ])
  })

  it('takes a hand-written list, and nothing from prose', () => {
    assert.deepEqual(releaseChanges('## Fixes\n- Lyrics stay\n- No more static'), [
      'Lyrics stay',
      'No more static',
    ])
    assert.deepEqual(releaseChanges('**Full Changelog**: https://example.com'), [])
  })
})

describe('updateLabel', () => {
  it('follows the install', () => {
    assert.equal(updateLabel(status), 'Update to v0.3.0')
    assert.equal(updateLabel({ ...status, state: 'downloading', percent: 45 }), 'Downloading 45%')
    assert.equal(updateLabel({ ...status, state: 'installed' }), 'Restart to update')
    assert.equal(updateLabel({ ...status, state: 'failed' }), 'Update to v0.3.0')
  })
})
