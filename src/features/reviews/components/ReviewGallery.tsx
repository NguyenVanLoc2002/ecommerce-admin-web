import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ImageOff, Play, Video } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import type { ReviewMedia } from '../types/review.types';
import { ReviewMediaFile } from './ReviewMediaFile';

const PREVIEW_LIMIT = 4;

export function ReviewGallery({ reviewId, media }: { reviewId: string; media: ReviewMedia[] }) {
  const [activeIndex, setActiveIndex] = useState<number>();
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<number>();
  const previewRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const active = activeIndex === undefined ? undefined : media[activeIndex];
  const isOpen = Boolean(active);

  useEffect(() => {
    if (isOpen) closeRef.current?.focus();
    else if (openerRef.current !== undefined) previewRefs.current[openerRef.current]?.focus();
  }, [isOpen]);

  function open(index: number) {
    openerRef.current = index;
    setActiveIndex(index);
  }

  function navigate(offset: number) {
    setActiveIndex((index) => ((index ?? 0) + offset + media.length) % media.length);
  }

  return (
    <section
      aria-label="Tệp đính kèm"
      className="min-w-0 space-y-2"
      onKeyDown={(event) => {
        if (isOpen && event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          setActiveIndex(undefined);
        }
      }}
    >
      {active && activeIndex !== undefined ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              ref={closeRef}
              type="button"
              variant="secondary"
              className="h-11"
              onClick={() => setActiveIndex(undefined)}
            >
              Về danh sách tệp
            </Button>
            {media.length > 1 && (
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  aria-label="Tệp trước"
                  onClick={() => navigate(-1)}
                >
                  <ChevronLeft aria-hidden className="size-5" />
                </Button>
                <span role="status" className="text-sm tabular-nums text-gray-700">
                  {activeIndex + 1} / {media.length}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  aria-label="Tệp sau"
                  onClick={() => navigate(1)}
                >
                  <ChevronRight aria-hidden className="size-5" />
                </Button>
              </div>
            )}
          </div>
          <GalleryAttachment
            key={active.assetId}
            reviewId={reviewId}
            media={active}
            index={activeIndex}
          />
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-medium uppercase tracking-wider text-gray-500">
              Tệp đính kèm
            </h4>
            {media.length > PREVIEW_LIMIT && (
              <Button
                ref={(button) => {
                  previewRefs.current[PREVIEW_LIMIT] = button;
                }}
                type="button"
                variant="secondary"
                size="sm"
                className="min-h-11 min-w-11"
                aria-label={`Xem thêm ${media.length - PREVIEW_LIMIT} tệp`}
                onClick={() => open(PREVIEW_LIMIT)}
              >
                +{media.length - PREVIEW_LIMIT}
              </Button>
            )}
          </div>
          <ul className="grid grid-cols-2 gap-2 min-[360px]:grid-cols-4">
            {media.slice(0, PREVIEW_LIMIT).map((asset, index) => {
              const video = asset.type === 'VIDEO';
              const label = `${video ? 'video' : 'ảnh'} ${index + 1}`;
              const hasPreview = video ? asset.posterUrl : asset.thumbnailUrl;
              const Placeholder = video ? Video : ImageOff;
              return (
                <li
                  key={asset.assetId}
                  className="relative aspect-square rounded-md border border-gray-200 bg-gray-100 text-gray-600"
                >
                  {hasPreview ? (
                    <ReviewMediaFile
                      reviewId={reviewId}
                      assetId={asset.assetId}
                      variant={video ? 'poster' : 'thumbnail'}
                      label={`${label} ${video ? 'ảnh bìa' : 'ảnh thu nhỏ'}`}
                      compact
                    />
                  ) : (
                    <span className="absolute inset-0 grid place-items-center" aria-label="Chưa có ảnh xem trước" role="img">
                      <Placeholder className="size-5" />
                    </span>
                  )}
                  <button
                    ref={(button) => {
                      previewRefs.current[index] = button;
                    }}
                    type="button"
                    aria-label={`Mở ${label}`}
                    className="absolute inset-0 rounded-md hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                    onClick={() => open(index)}
                  />
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

function GalleryAttachment({
  reviewId,
  media,
  index,
}: {
  reviewId: string;
  media: ReviewMedia;
  index: number;
}) {
  const [playing, setPlaying] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);
  const video = media.type === 'VIDEO';
  const label = `${video ? 'video' : 'ảnh'} ${index + 1}`;
  const ratio = media.width > 0 && media.height > 0 ? `${media.width} / ${media.height}` : '16 / 9';

  return (
    <div
      ref={frameRef}
      tabIndex={-1}
      className="relative min-h-24 max-h-[55dvh] w-full overflow-hidden rounded-md bg-gray-100"
      style={{ aspectRatio: ratio }}
    >
      {video && !playing ? (
        <div className="absolute inset-0 bg-gray-900">
          {media.posterUrl ? (
            <ReviewMediaFile
              reviewId={reviewId}
              assetId={media.assetId}
              variant="poster"
              label={`Ảnh bìa ${label}`}
              compact
            />
          ) : (
            <span className="absolute inset-0 grid place-items-center text-xs text-white">Chưa có ảnh bìa</span>
          )}
          <Button
            type="button"
            variant="secondary"
            className="absolute bottom-2 left-1/2 h-11 -translate-x-1/2"
            leftIcon={<Play aria-hidden className="size-4" />}
            onClick={() => {
              frameRef.current?.focus({ preventScroll: true });
              setPlaying(true);
            }}
          >
            Phát {label}
          </Button>
        </div>
      ) : (
        <ReviewMediaFile
          reviewId={reviewId}
          assetId={media.assetId}
          variant={video ? 'video' : 'image'}
          label={label}
        />
      )}
    </div>
  );
}
