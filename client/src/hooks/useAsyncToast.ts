import { toast } from 'sonner';
import { ApiClientError } from '@/lib/api';

/**
 * One toast vocabulary for every mutation.
 * Success: what changed. Error: what happened, and that nothing changed.
 * Conflicts (409) get their own warning so the copy matches the ConflictDialog.
 */
export const toastSuccess = (title: string, description?: string) => toast.success(title, { description });

export const toastError = (error: unknown, fallback = 'Nothing was changed. Try again.') => {
  if (error instanceof ApiClientError && error.status === 409) {
    toast.warning('This request was just updated', {
      description: 'Someone else acted first. Nothing was changed.',
    });
    return;
  }
  toast.error('Could not complete that', {
    description: error instanceof ApiClientError ? error.message : fallback,
  });
};

export const toastWarning = (title: string, description?: string) => toast.warning(title, { description });
