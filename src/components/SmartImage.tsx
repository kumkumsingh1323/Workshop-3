import { useState } from 'react';
import { CalendarCheck2 } from 'lucide-react';

interface SmartImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function SmartImage({
  src,
  alt,
  className = '',
  fallbackTitle = 'SmartTask Workspace',
}: SmartImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-orange-50 via-white to-zinc-100 border border-zinc-200 text-zinc-500 ${className}`}
        role="img"
        aria-label={alt}
      >
        <CalendarCheck2 className="h-7 w-7 text-orange-600" />
        <span className="mt-2 text-xs font-medium text-zinc-600">{fallbackTitle}</span>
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
    />
  );
}
