'use client';

import { ArrowRight, Heart } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Destination, DestinationContent } from '../../lib/destinations';

type DestinationCardProps = {
  destination: Destination;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onPlan: () => void;
};

export function DestinationCard({
  destination,
  isFavorite,
  onToggleFavorite,
  onPlan,
}: DestinationCardProps) {
  const cardRef = useRef<HTMLElement>(null);
  const [content, setContent] = useState<DestinationContent | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [imageFailed, setImageFailed] = useState(false);
  const hasRemoteContent = destination.region === 'Explore the world';

  useEffect(() => {
    if (!hasRemoteContent || !cardRef.current) return;

    const controller = new AbortController();
    const loadContent = async () => {
      setStatus('loading');
      try {
        const params = new URLSearchParams({ place: destination.country });
        const response = await fetch(`/api/destination-content?${params}`, { signal: controller.signal });
        const result = await response.json() as DestinationContent & { error?: string };
        if (!response.ok) throw new Error(result.error || 'Destination details could not be loaded.');
        if (controller.signal.aborted) return;
        setContent(result);
        setStatus('ready');
      } catch {
        if (!controller.signal.aborted) setStatus('error');
      }
    };

    const element = cardRef.current;
    if (!('IntersectionObserver' in window)) {
      void loadContent();
      return () => controller.abort();
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      void loadContent();
    }, { rootMargin: '320px' });

    observer.observe(element);
    return () => {
      observer.disconnect();
      controller.abort();
    };
  }, [destination.country, hasRemoteContent]);

  const imageUrl = !imageFailed && content?.image?.url
    ? content.image.url
    : destination.image;
  const description = content?.description || destination.tagline;

  return (
    <article ref={cardRef} className="group">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-mint" style={{ backgroundColor: destination.color }}>
        <button
          type="button"
          onClick={onPlan}
          className="block h-full w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2"
          aria-label={`Search flights to ${destination.country}`}
        >
          <img
            src={imageUrl}
            alt={`${destination.country} travel scenery`}
            loading="lazy"
            onError={() => setImageFailed(true)}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
          />
        </button>
        <button
          type="button"
          aria-label={`${isFavorite ? 'Remove' : 'Save'} ${destination.country}`}
          aria-pressed={isFavorite}
          onClick={onToggleFavorite}
          className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-paper/95 text-ink shadow-sm transition hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
        >
          <Heart aria-hidden="true" size={15} className={isFavorite ? 'fill-coral text-coral' : ''} />
        </button>
      </div>
      <div className="mt-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-display text-lg font-bold tracking-[-0.03em] text-ink">
            {destination.country}
          </h3>
          <p className="mt-0.5 truncate text-xs text-muted">{destination.region}</p>
          <p className="mt-2 line-clamp-2 text-xs leading-5 text-muted">{description}</p>
          {content && (
            <p className="mt-1.5 text-[9px] leading-4 text-muted">
              {content.image ? (
                <>
                  <a href={content.image.sourceUrl} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                    Photo: {content.image.attribution}
                  </a>
                  {' · '}
                  <a href={content.image.licenseUrl} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                    {content.image.licenseName}
                  </a>
                </>
              ) : (
                content.imageWarning
              )}
              {' · '}
              <a href={content.textSourceUrl} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                Text: {content.textSourceName} (CC BY-SA 4.0)
              </a>
            </p>
          )}
          {status === 'loading' && <span className="sr-only" role="status">Loading destination guide</span>}
          {status === 'error' && (
            <p className="mt-1 text-[10px] text-muted">Destination guide and photo are temporarily unavailable.</p>
          )}
        </div>
        <button
          type="button"
          onClick={onPlan}
          aria-label={`Search flights to ${destination.country}`}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line text-muted transition hover:border-forest hover:text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
        >
          <ArrowRight aria-hidden="true" size={14} />
        </button>
      </div>
    </article>
  );
}
