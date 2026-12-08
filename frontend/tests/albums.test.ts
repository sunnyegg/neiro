import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { albumBackfill, groupAlbums, sortAlbums, sortSongs } from '../src/lib/albums'
import type { Playlist, Song } from '../src/types'

function song(id: string, createdAt: number, album = '', extra: Partial<Song> = {}): Song {
  return { id, title: id, artist: 'A', album, durationSec: 1, sources: [], createdAt, ...extra }
}

const songs = [
  song('old', 1, 'Alpha'),
  song('track2', 11, 'Beta'),
  song('track1', 10, 'Beta'),
  song('loose', 5),
]

describe('albums', () => {
  it('mengelompokkan per album, lagu sesuai urutan masuk', () => {
    const groups = sortAlbums(groupAlbums(songs), 'recent')
    assert.deepEqual(
      groups.map((group) => [group.title, group.songs.map((item) => item.id)]),
      [
        ['Beta', ['track1', 'track2']],
        ['Alpha', ['old']],
        ['No album', ['loose']],
      ],
    )
  })

  it('terbaru dulu tanpa membalik urutan album', () => {
    assert.deepEqual(
      sortSongs(songs, 'recent').map((item) => item.id),
      ['track1', 'track2', 'loose', 'old'],
    )
  })

  it('mengisi album kosong dari playlist album, tanpa menimpa', () => {
    const list = [song('a', 1), song('b', 2, 'Punya'), song('c', 3, '', { metaEditedAt: 9 })]
    const playlist = (name: string): Playlist => ({
      id: name,
      name,
      entries: list.map((item) => ({ entryId: item.id, songId: item.id })),
      createdAt: 0,
      updatedAt: 0,
    })
    assert.deepEqual(
      albumBackfill(list, [playlist('Campuran'), playlist('Album - NeX GEn')]).map((item) => [
        item.song.id,
        item.album,
      ]),
      [['a', 'NeX GEn']],
    )
  })
})
