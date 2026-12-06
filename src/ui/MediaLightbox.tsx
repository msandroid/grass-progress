import type { UiDictionary } from "./i18n";

interface MediaLightboxProps {
  media: { title: string; url: string } | null;
  dict: UiDictionary;
  onClose: () => void;
}

export function MediaLightbox({ media, dict, onClose }: MediaLightboxProps) {
  if (!media) return null;

  return (
    <div className="gp-modal-backdrop" onClick={onClose}>
      <div className="gp-modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="gp-modal-header">
          <span className="gp-inspector-title">{media.title}</span>
          <button type="button" className="gp-btn" onClick={onClose}>
            {dict.closeModalButton}
          </button>
        </div>
        <img
          src={media.url}
          alt={media.title}
          className="gp-modal-img"
        />
      </div>
    </div>
  );
}
