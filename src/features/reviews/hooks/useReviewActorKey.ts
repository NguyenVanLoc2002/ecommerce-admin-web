import { useAuthStore } from '@/shared/stores/authStore';
import type { AuthUser } from '@/shared/types/auth.types';

export function getReviewActorKey(user: AuthUser | null): string | undefined {
  return user?.id == null ? user?.email : String(user.id);
}

export function useReviewActorKey(): string | undefined {
  return useAuthStore((store) => getReviewActorKey(store.user));
}
