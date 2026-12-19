import { useEffect, useState } from 'react';
import { getInitials } from '../utils/formatters';
import ImageLightbox from './ImageLightbox';

const SIZE_CLASSES = {
  xs: 'h-7 w-7 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-9 w-9 text-xs',
  lg: 'h-14 w-14 text-lg',
  xl: 'h-24 w-24 text-2xl',
};

/**
 * Reusable circular avatar component.
 * Displays the uploaded profile picture when available and falls back cleanly to initials.
 * Clicking an uploaded photo opens the full-resolution ImageLightbox with zoom & close.
 */
const UserAvatar = ({ name = '', src = '', size = 'md', className = '', previewable = true }) => {
  const [failed, setFailed] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const dims = SIZE_CLASSES[size] || SIZE_CLASSES.md;

  if (src && !failed) {
    return (
      <>
        <button
          type="button"
          onClick={(e) => {
            if (!previewable) return;
            e.stopPropagation();
            setLightboxOpen(true);
          }}
          className={`shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-brand-500 ${
            previewable ? 'cursor-zoom-in' : 'cursor-default'
          }`}
          title={previewable ? `View ${name || 'profile'} photo` : undefined}
          aria-label={previewable ? `View full photo of ${name || 'user'}` : name || 'User avatar'}
        >
          <img
            src={src}
            alt={name || 'User avatar'}
            onError={() => setFailed(true)}
            className={`${dims} rounded-full object-cover ring-1 ring-slate-200 ${className}`}
          />
        </button>
        {previewable && (
          <ImageLightbox
            isOpen={lightboxOpen}
            onClose={() => setLightboxOpen(false)}
            src={src}
            alt={name || 'Profile Picture'}
            title={name || 'Profile Picture'}
          />
        )}
      </>
    );
  }

  return (
    <div
      className={`${dims} flex shrink-0 items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-700 ${className}`}
      aria-label={name || 'User avatar'}
    >
      {getInitials(name)}
    </div>
  );
};

export default UserAvatar;
