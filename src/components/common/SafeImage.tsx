import { useState, type ReactNode } from 'react';
import { cn } from '../../utils/formatters';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  children?: ReactNode;
}

export function SafeImage({ src, alt, className, fallbackLabel }: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={cn(
          'flex items-center justify-center bg-kb-elevated text-kb-muted text-xs font-medium tracking-wide',
          className,
        )}
      >
        {fallbackLabel ?? alt}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
}
