import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { isFrameless } from '../src/lib/windowChrome'

describe('isFrameless', () => {
  it('is true only when the desktop shell flags the window as frameless', () => {
    assert.equal(isFrameless({ _wails: { flags: { frameless: true } } }), true)
  })

  it('is false in a browser and when the system bar is kept', () => {
    assert.equal(isFrameless({}), false)
    assert.equal(isFrameless({ _wails: {} }), false)
    assert.equal(isFrameless({ _wails: { flags: { frameless: false } } }), false)
    assert.equal(isFrameless({ _wails: { flags: { frameless: 'yes' } } }), false)
  })
})
