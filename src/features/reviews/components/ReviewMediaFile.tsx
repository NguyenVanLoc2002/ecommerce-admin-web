import { useRef, useState } from 'react';
import { ImageOff, LoaderCircle, RotateCw } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import type { EntityId } from '@/shared/types/api.types';
import { isReviewForbidden, isReviewMissing } from '../hooks/reviewModerationOutcome';
import { useReviewMedia, useReviewMediaObjectUrl } from '../hooks/useReviewMedia';
import type { ReviewMediaVariant } from '../services/reviewService';

type ReviewMediaFileProps = {
  reviewId: EntityId;
  assetId: EntityId;
  variant: ReviewMediaVariant;
  label: string;
  compact?: boolean;
};

export function ReviewMediaFile({
  reviewId,
  assetId,
  variant,
  label,
  compact,
}: ReviewMediaFileProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const file = useReviewMedia(reviewId, assetId, variant);
  const url = useReviewMediaObjectUrl(file.isFetching || file.isError ? undefined : file.data);
  const retry = () => {
    frameRef.current?.focus({ preventScroll: true });
    void file.refetch();
  };

  return (
    <div
      ref={frameRef}
      tabIndex={-1}
      className="absolute inset-0 focus-visible:ring-2 focus-visible:ring-primary-500"
    >
      {file.isError && !file.isFetching ? (
        <MediaError label={label} compact={compact}
          reason={isReviewForbidden(file.error) ? 'forbidden' : isReviewMissing(file.error) ? 'missing' : 'failed'}
          onRetry={retry}
        />
      ) : url ? (
        <DecodedMedia
          key={url}
          url={url}
          video={variant === 'video'}
          label={label}
          compact={compact}
          onRetry={retry}
        />
      ) : (
        <MediaLoading label={label} />
      )}
    </div>
  );
}

function DecodedMedia({
  url,
  video,
  label,
  compact,
  onRetry,
}: {
  url: string;
  video: boolean;
  label: string;
  compact?: boolean;
  onRetry: () => void;
}) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  if (state === 'error') return <MediaError label={label} compact={compact} onRetry={onRetry} />;

  const className = 'absolute inset-0 size-full object-contain';
  return (
    <>
      {video ? (
        <video
          src={url}
          aria-label={label}
          className={className}
          controls
          autoPlay
          playsInline
          onLoadedData={() => setState('ready')}
          onError={() => setState('error')}
        />
      ) : (
        <img
          src={url}
          alt={compact ? '' : label}
          className={className}
          decoding="async"
          onLoad={() => setState('ready')}
          onError={() => setState('error')}
        />
      )}
      {state === 'loading' && <MediaLoading label={label} />}
    </>
  );
}

function MediaLoading({ label }: { label: string }) {
  return (
    <span
      role="status"
      aria-label={`Đang tải ${label}`}
      className="pointer-events-none absolute inset-0 grid place-items-center bg-gray-100 text-gray-500"
    >
      <LoaderCircle aria-hidden className="size-4 motion-safe:animate-spin" />
    </span>
  );
}

function MediaError({
  label,
  compact,
  onRetry,
  reason = 'failed',
}: {
  label: string;
  compact?: boolean;
  onRetry: () => void;
  reason?: 'forbidden' | 'missing' | 'failed';
}) {
  const message = reason === 'forbidden' ? 'Bạn không có quyền xem tệp này.'
    : reason === 'missing' ? 'Không tìm thấy tệp.' : `Không thể tải ${label}.`;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-1 text-center text-gray-700">
      <span role="status" title={message} className={compact ? 'sr-only' : 'text-xs'}>{message}</span>
      {reason !== 'failed' ? (
        <ImageOff aria-hidden className="size-4" />
      ) : (
      <Button
        type="button"
        variant="secondary"
        size={compact ? 'icon' : 'sm'}
        aria-label={`Thử lại ${label}`}
        title={`Thử lại ${label}`}
        className="z-10 min-h-11 min-w-11"
        onClick={(event) => {
          event.stopPropagation();
          onRetry();
        }}
      >
        {compact ? (
          <ImageOff aria-hidden className="size-4" />
        ) : (
          <>
            <RotateCw aria-hidden className="size-4" /> Thử lại
          </>
        )}
      </Button>
      )}
    </div>
  );
}
