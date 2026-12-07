import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { findAlbumByTitle, findArtistByName, mergeArtists, normalizeName } from '../src/lib/catalog'
import type { Album, Artist, Song } from '../src/types'

const artist = (id: string, name: string): Artist => ({
  id,
  name,
  nameKey: normalizeName(name),
  createdAt: 1,
})

const album = (id: string, artistId: string, title: string): Album => ({
  id,
  artistId,
  title,
  titleKey: normalizeName(title),
  createdAt: 1,
})

const song = (id: string, artistId: string, albumId?: string): Song => ({
  id,
  title: id,
  artist: '',
  album: '',
  artistId,
  albumId,
  durationSec: 0,
  sources: [],
  createdAt: 1,
})

describe('normalizeName', () => {
  it('merapikan huruf, spasi, dan diakritik', () => {
    assert.equal(normalizeName('  Beyoncé   Knowles '), 'beyonce knowles')
    assert.equal(normalizeName('AIMER'), 'aimer')
    assert.equal(normalizeName('Aimer'), 'aimer')
    assert.equal(normalizeName('   '), '')
  })
})

describe('find helpers', () => {
  const artists = [artist('a1', 'Aimer')]
  const albums = [album('al1', 'a1', 'Sleepless Nights')]

  it('mencocokkan nama tanpa peduli kapital dan diakritik', () => {
    assert.equal(findArtistByName(artists, ' AIMER ')?.id, 'a1')
    assert.equal(findArtistByName(artists, 'Aimér')?.id, 'a1')
    assert.equal(findArtistByName(artists, 'Other'), undefined)
  })

  it('album dicocokkan per artis', () => {
    assert.equal(findAlbumByTitle(albums, 'a1', 'sleepless nights')?.id, 'al1')
    assert.equal(findAlbumByTitle(albums, 'a2', 'Sleepless Nights'), undefined)
  })
})

describe('mergeArtists', () => {
  const source = artist('a1', 'Aimer Official YouTube Channel')
  const target = artist('a2', 'Aimer')
  const other = artist('a3', 'Gesang')
  const artists = [source, target, other]

  const albums = [
    album('solo', 'a1', 'Solo'),
    album('shared-source', 'a1', 'Shared'),
    album('shared-target', 'a2', 'Shared'),
    album('other', 'a3', 'Other'),
  ]

  const songs = [
    song('s1', 'a1', 'solo'),
    song('s2', 'a1', 'shared-source'),
    song('s3', 'a2', 'shared-target'),
    song('s4', 'a3', 'other'),
  ]

  it('memindahkan lagu dan album, menggabungkan album dengan judul sama', () => {
    const result = mergeArtists('a1', 'a2', artists, albums, songs)
    assert.ok(result)

    assert.deepEqual(
      result.artists.map((item) => item.id),
      ['a2', 'a3'],
    )
    assert.deepEqual(result.deletedArtistIds, ['a1'])
    assert.deepEqual(result.deletedAlbumIds, ['shared-source'])

    const moved = result.albums.find((item) => item.id === 'solo')
    assert.equal(moved?.artistId, 'a2')

    const s1 = result.songs.find((item) => item.id === 's1')
    assert.equal(s1?.artistId, 'a2')
    assert.equal(s1?.artist, 'Aimer')
    assert.equal(s1?.albumId, 'solo')

    const s2 = result.songs.find((item) => item.id === 's2')
    assert.equal(s2?.albumId, 'shared-target')
    assert.equal(s2?.album, 'Shared')

    const s4 = result.songs.find((item) => item.id === 's4')
    assert.equal(s4?.artistId, 'a3')

    assert.deepEqual(result.updatedSongs.map((item) => item.id).sort(), ['s1', 's2'])
  })

  it('menolak merge ke diri sendiri atau artis yang tidak ada', () => {
    assert.equal(mergeArtists('a1', 'a1', artists, albums, songs), null)
    assert.equal(mergeArtists('a1', 'missing', artists, albums, songs), null)
    assert.equal(mergeArtists('missing', 'a2', artists, albums, songs), null)
  })
})
