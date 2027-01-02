import type { FileSystem, DeleteAction } from '@/types/system';
import type { Book } from '@/types/book';
import { getDir, getCoverFilename } from '@/utils/book';
import { resolveBookContentSource } from './bookContent';
import { getAbsOfflineDir } from '@/utils/audiobook';

/**
 * Remove only files stored locally by Readest. Remote cloud storage is no
 * longer part of the Android app.
 */
export async function deleteBook(
  fs: FileSystem,
  book: Book,
  deleteAction: DeleteAction,
): Promise<void> {
  const source = deleteAction === 'purge' ? null : await resolveBookContentSource(fs, book);
  if (source?.kind === 'managed' && (await fs.exists(source.path, source.base))) {
    await fs.removeFile(source.path, source.base);
  }

  if (deleteAction === 'purge') {
    const dir = getDir(book);
    if (await fs.exists(dir, 'Books')) {
      await fs.removeDir(dir, 'Books', true);
    }
    await fs.removeDir(`tts-cache/${book.hash}`, 'Cache', true).catch(() => {});
    await fs.removeDir(`book-cache/${book.hash}`, 'Cache', true).catch(() => {});
    await fs.removeDir(`cover-thumbnails/${book.hash}`, 'Cache', true).catch(() => {});
  }

  if (book.format === 'ABS' && deleteAction !== 'purge') {
    const offlineDir = getAbsOfflineDir(book.hash);
    if (await fs.exists(offlineDir, 'Books')) {
      await fs.removeDir(offlineDir, 'Books', true);
    }
  }

  book.absDownloadedAt = null;
  book.downloadedAt = null;
  if (deleteAction === 'purge') {
    book.coverDownloadedAt = null;
  }
  if (deleteAction === 'purge') {
    book.coverHash = null;
  }
}
