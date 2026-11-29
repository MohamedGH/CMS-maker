import { useState } from 'react';
import { Package } from 'lucide-react';

interface ProductImageProps {
  src: string;
  alt: string;
  category?: string;
  className?: string;
}

export function ProductImage({
  src,
  alt,
  category,
  className = 'w-full h-full object-cover',
}: ProductImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="w-full h-full bg-[#F1F0EC] flex flex-col items-center justify-center p-6 text-center select-none">
        <Package className="w-8 h-8 text-[#71717A] mb-2 stroke-[1.5]" />
        {category && (
          <span className="text-[11px] tracking-wider uppercase text-[#71717A] mb-1">
            {category}
          </span>
        )}
        <span className="text-xs font-medium text-[#3F3F46] line-clamp-2 max-w-[180px]">
          {alt}
        </span>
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
