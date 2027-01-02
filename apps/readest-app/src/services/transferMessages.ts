import type { TransferItem } from '@/store/transferStore';
import type { TranslationFunc } from '@/hooks/useTranslation';

export const getTransferMessages = (
  transfer: TransferItem,
  _: TranslationFunc,
): { success: string; failure: string } => ({
  success: _('Downloaded: {{title}}', { title: transfer.bookTitle }),
  failure: _('Failed to download: {{title}}', { title: transfer.bookTitle }),
});
