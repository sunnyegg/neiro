import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import {
  embedUrl,
  importTargetUrl,
  oembedUrl,
  parseVideoId,
  watchUrl,
  ytMusicUrl,
} from '../src/lib/youtube'

describe('parseVideoId', () => {
  it('menerima link watch biasa', () => {
    assert.equal(parseVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ')
    assert.equal(parseVideoId('youtube.com/watch?v=dQw4w9WgXcQ&t=30s'), 'dQw4w9WgXcQ')
  })

  it('menerima youtu.be, music, shorts, embed, dan plain ID', () => {
    assert.equal(parseVideoId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ')
    assert.equal(parseVideoId('https://music.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ')
    assert.equal(parseVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ')
    assert.equal(parseVideoId('https://www.youtube.com/embed/dQw4w9WgXcQ'), 'dQw4w9WgXcQ')
    assert.equal(parseVideoId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ')
  })

  it('menolak input bukan YouTube', () => {
    assert.equal(parseVideoId('https://vimeo.com/123456'), null)
    assert.equal(parseVideoId('https://youtube.com/watch?v=pendek'), null)
    assert.equal(parseVideoId(''), null)
    assert.equal(parseVideoId('bukan link'), null)
  })
})

describe('URL builder', () => {
  it('membuat URL watch, music, embed, dan oEmbed', () => {
    assert.equal(watchUrl('dQw4w9WgXcQ'), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')
    assert.equal(ytMusicUrl('dQw4w9WgXcQ'), 'https://music.youtube.com/watch?v=dQw4w9WgXcQ')
    assert.equal(
      embedUrl('dQw4w9WgXcQ'),
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0',
    )
    assert.ok(oembedUrl('dQw4w9WgXcQ').includes('oembed'))
  })
})

describe('importTargetUrl', () => {
  const single = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'

  it('mengubah ID polos dan link mix jadi satu video', () => {
    assert.equal(importTargetUrl('dQw4w9WgXcQ'), single)
    assert.equal(
      importTargetUrl('https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=RDAMVMdQw4w9WgXcQ'),
      single,
    )
  })

  it('membiarkan link playlist apa adanya', () => {
    const link = 'https://music.youtube.com/playlist?list=OLAK5uy_abc'
    assert.equal(importTargetUrl(` ${link} `), link)
  })
})
