import type { ImportPreviewRow } from '@/lib/importModel'
import { classifyRow } from '@/lib/importModel'

export * from './youtubeData'
import { channelToArtist, type PlaylistFetchResult } from './youtubeData'

/** Baris pratinjau dari hasil fetch playlist. */
export function rowsFromPlaylist(
  result: PlaylistFetchResult,
  existingKeys: Set<string>,
): ImportPreviewRow[] {
  return result.items.map((item) =>
    classifyRow(
      {
        title: item.title,
        artist: channelToArtist(item.channel),
        album: '',
        durationSec: item.durationSec,
        url: `https://www.youtube.com/watch?v=${item.videoId}`,
      },
      existingKeys,
    ),
  )
}
