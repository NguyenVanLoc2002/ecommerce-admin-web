import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { toast } from '@/shared/stores/uiStore';
import type { PaginatedResponse } from '@/shared/types/api.types';
import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';

interface ListWriteFeedbackOptions {
  resource: string;
  queryKey: QueryKey;
  displayedPage?: PaginatedResponse<{ id: string }>;
  isError: boolean;
  page?: number;
  status?: string;
  setPage: (page: number) => void;
}

export function useListWriteFeedback(options: ListWriteFeedbackOptions) {
  const queryClient = useQueryClient();
  const { key: locationKey } = useLocation();
  const currentLocation = useRef(locationKey);
  const listHeading = useRef<HTMLDivElement>(null);
  const [focusAfterRefresh, setFocusAfterRefresh] = useState<string>();
  const {
    resource,
    queryKey,
    displayedPage,
    isError,
    page: requestedPage = 0,
    status,
    setPage,
  } = options;

  useLayoutEffect(() => {
    currentLocation.current = locationKey;
  }, [locationKey]);

  useEffect(() => {
    if (!focusAfterRefresh) return;
    const rowIsStillRendered =
      !isError && displayedPage?.items.some(({ id }) => id === focusAfterRefresh);
    if (rowIsStillRendered) return;
    if (document.activeElement === document.body) listHeading.current?.focus();
    setFocusAfterRefresh(undefined);
  }, [displayedPage, focusAfterRefresh, isError]);

  function isCurrentView() {
    return currentLocation.current === locationKey && Boolean(listHeading.current);
  }

  function onListRefreshed(id: string) {
    if (!isCurrentView()) return;
    const refreshed = queryClient.getQueryState<PaginatedResponse<{ id: string }>>(queryKey);
    if (refreshed?.status === 'error') {
      setFocusAfterRefresh(id);
      return;
    }
    const page = refreshed?.data;
    if (!page) return;
    if (!page.items.some((item) => item.id === id)) setFocusAfterRefresh(id);

    const lastPage = Math.max(0, page.totalPages - 1);
    if (page.items.length === 0 && requestedPage > lastPage) setPage(lastPage);
  }

  function onSaved(
    record: { id: string; status: string; sortOrder?: number | null },
    showOrder = false,
  ) {
    const order = showOrder ? ` Sort order: ${record.sortOrder ?? 'Not set'}.` : '';
    const saved = `${resource} status: ${formatEnumLabel(record.status)}.${order}`;
    if (!isCurrentView()) {
      toast.success(saved);
      return;
    }

    const refreshed = queryClient.getQueryState(queryKey);
    if (refreshed?.status === 'error') {
      toast.info(`${saved} The list could not be refreshed. Use Retry to load the latest data.`);
    } else {
      const leftFilter = status && record.status !== status;
      toast.success(
        leftFilter
          ? `${saved} The ${resource.toLowerCase()} no longer matches the current filter.`
          : saved,
      );
    }
    onListRefreshed(record.id);
  }

  return { listHeading, onSaved, onListRefreshed };
}
