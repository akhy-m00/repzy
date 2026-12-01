import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Move, X, ZoomIn, ZoomOut } from 'lucide-react';

interface AvatarCropperModalProps {
  imageSrc: string | null;
  onConfirm: (croppedDataUrl: string) => void;
  onCancel: () => void;
}

const STAGE_SIZE = 272;
const CIRCLE_SIZE = 224;
const EXPORT_SIZE = 320;
const MAX_AVATAR_BYTES = 100 * 1024; // < 100 Ko

export const AvatarCropperModal: React.FC<AvatarCropperModalProps> = ({
  imageSrc,
  onConfirm,
  onCancel,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originOffsetX: number;
    originOffsetY: number;
  } | null>(null);

  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({
    w: 0,
    h: 0,
  });
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [exporting, setExporting] = useState<boolean>(false);

  // Ouvre/ferme la balise native <dialog> via showModal()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (imageSrc) {
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setNaturalSize({ w: 0, h: 0 });
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Ignore if already open
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [imageSrc]);

  const baseScale =
    naturalSize.w > 0 && naturalSize.h > 0
      ? CIRCLE_SIZE / Math.min(naturalSize.w, naturalSize.h)
      : 1;

  const dispW = naturalSize.w * baseScale * zoom;
  const dispH = naturalSize.h * baseScale * zoom;

  const clampOffset = useCallback(
    (nextX: number, nextY: number, targetZoom: number) => {
      if (naturalSize.w <= 0 || naturalSize.h <= 0) {
        return { x: 0, y: 0 };
      }
      const scale =
        (CIRCLE_SIZE / Math.min(naturalSize.w, naturalSize.h)) * targetZoom;
      const w = naturalSize.w * scale;
      const h = naturalSize.h * scale;
      const maxX = Math.max(0, (w - CIRCLE_SIZE) / 2);
      const maxY = Math.max(0, (h - CIRCLE_SIZE) / 2);
      return {
        x: Math.max(-maxX, Math.min(maxX, nextX)),
        y: Math.max(-maxY, Math.min(maxY, nextY)),
      };
    },
    [naturalSize.w, naturalSize.h]
  );

  const handleZoomChange = (nextZoom: number) => {
    const clampedZoom = Math.max(1, Math.min(3, nextZoom));
    setZoom(clampedZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, clampedZoom));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (naturalSize.w <= 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originOffsetX: offset.x,
      originOffsetY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    setOffset(
      clampOffset(drag.originOffsetX + dx, drag.originOffsetY + dy, zoom)
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current?.pointerId === e.pointerId) {
      dragStateRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if not captured
      }
    }
  };

  const handleConfirmCrop = () => {
    const imgEl = imgRef.current;
    if (!imgEl || naturalSize.w <= 0 || naturalSize.h <= 0 || exporting) return;

    setExporting(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = EXPORT_SIZE;
      canvas.height = EXPORT_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, EXPORT_SIZE, EXPORT_SIZE);

      const scale = baseScale * zoom;
      const clamped = clampOffset(offset.x, offset.y, zoom);
      const dxCss = (dispW - CIRCLE_SIZE) / 2 - clamped.x;
      const dyCss = (dispH - CIRCLE_SIZE) / 2 - clamped.y;

      const srcSize = CIRCLE_SIZE / scale;
      const sx = dxCss / scale;
      const sy = dyCss / scale;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        imgEl,
        sx,
        sy,
        srcSize,
        srcSize,
        0,
        0,
        EXPORT_SIZE,
        EXPORT_SIZE
      );

      let output = canvas.toDataURL('image/jpeg', 0.85);
      for (const quality of [0.85, 0.78, 0.7, 0.6, 0.5]) {
        const candidate = canvas.toDataURL('image/jpeg', quality);
        const approxBytes = Math.round(
          (candidate.length - 'data:image/jpeg;base64,'.length) * 0.75
        );
        output = candidate;
        if (approxBytes < MAX_AVATAR_BYTES) {
          break;
        }
      }

      onConfirm(output);
    } finally {
      setExporting(false);
    }
  };

  if (!imageSrc) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="avatar-cropper-title"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      {...({ closedby: 'closerequest' } as Record<string, unknown>)}
      className="m-auto w-[calc(100%-2rem)] max-w-sm bg-transparent p-0 border-0 text-[var(--text-primary)] outline-none"
    >
      <div className="rounded-3xl bg-[#080808] border border-[var(--border-subtle)] p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1
              id="avatar-cropper-title"
              className="text-sm font-black text-white"
            >
              Recadrer ta photo de profil
            </h1>
            <p className="text-[11px] text-[#A1A1AA] flex items-center gap-1 mt-0.5">
              <Move className="w-3 h-3 text-[#4EE388]" />
              Glisse au doigt pour centrer ton visage
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Annuler le recadrage"
            className="w-9 h-9 rounded-xl bg-[#121212] border border-[#1C1C1C] flex items-center justify-center text-[#A1A1AA] hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Zone interactive tactile avec masque circulaire */}
        <div className="flex justify-center">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ width: `${STAGE_SIZE}px`, height: `${STAGE_SIZE}px` }}
            className="relative overflow-hidden rounded-2xl bg-black border border-[#1C1C1C] touch-none select-none cursor-grab active:cursor-grabbing"
          >
            <img
              ref={imgRef}
              src={imageSrc}
              alt="Aperçu du recadrage"
              draggable={false}
              onLoad={(e) => {
                const el = e.currentTarget;
                setNaturalSize({
                  w: el.naturalWidth || 1,
                  h: el.naturalHeight || 1,
                });
                setZoom(1);
                setOffset({ x: 0, y: 0 });
              }}
              style={
                naturalSize.w > 0
                  ? {
                      position: 'absolute',
                      left: `${(STAGE_SIZE - dispW) / 2}px`,
                      top: `${(STAGE_SIZE - dispH) / 2}px`,
                      width: `${dispW}px`,
                      height: `${dispH}px`,
                      maxWidth: 'none',
                      transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
                    }
                  : { opacity: 0 }
              }
            />

            {/* Masque sombre autour du cercle exact */}
            <div
              aria-hidden="true"
              style={{
                width: `${CIRCLE_SIZE}px`,
                height: `${CIRCLE_SIZE}px`,
                left: `${(STAGE_SIZE - CIRCLE_SIZE) / 2}px`,
                top: `${(STAGE_SIZE - CIRCLE_SIZE) / 2}px`,
                boxShadow: '0 0 0 999px rgba(0, 0, 0, 0.72)',
              }}
              className="pointer-events-none absolute rounded-full border-2 border-[#4EE388]"
            />
          </div>
        </div>

        {/* Curseur de zoom fluide 1x -> 3x */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-[#A1A1AA] tabular-nums">
            <span>Zoom</span>
            <span className="text-[#4EE388]">{zoom.toFixed(1)}×</span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleZoomChange(zoom - 0.2)}
              aria-label="Dézoomer"
              className="w-8 h-8 rounded-lg bg-[#121212] border border-[#1C1C1C] flex items-center justify-center text-[#A1A1AA] hover:text-white cursor-pointer shrink-0"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <input
              type="range"
              min={1}
              max={3}
              step={0.02}
              value={zoom}
              onChange={(e) => handleZoomChange(Number(e.target.value))}
              aria-label="Niveau de zoom"
              className="w-full accent-[#4EE388] cursor-pointer"
            />
            <button
              type="button"
              onClick={() => handleZoomChange(zoom + 0.2)}
              aria-label="Zoomer"
              className="w-8 h-8 rounded-lg bg-[#121212] border border-[#1C1C1C] flex items-center justify-center text-[#A1A1AA] hover:text-white cursor-pointer shrink-0"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 min-h-11 rounded-xl bg-[#121212] border border-[#1C1C1C] text-xs font-bold text-white cursor-pointer"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={handleConfirmCrop}
            disabled={naturalSize.w <= 0 || exporting}
            className="flex-1 min-h-11 rounded-xl bg-[#4EE388] text-black text-xs font-black inline-flex items-center justify-center gap-1.5 repzy-press cursor-pointer disabled:opacity-50"
          >
            <Check className="w-4 h-4 stroke-[2.8]" />
            Valider le cadrage
          </button>
        </div>
      </div>
    </dialog>
  );
};

