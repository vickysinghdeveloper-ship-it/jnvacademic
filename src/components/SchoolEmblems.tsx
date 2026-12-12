import { useEffect, useState } from 'react';

const processedCache = new Map<string, string>();

function useTransparentLogo(src: string, mode: 'checkerboard' | 'white'): string {
  const [resolved, setResolved] = useState<string>(() => processedCache.get(src) || src);

  useEffect(() => {
    const cached = processedCache.get(src);
    if (cached) {
      setResolved(cached);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, w, h);
        const data = imageData.data;

        const isBackgroundPixel = (idx: number): boolean => {
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const a = data[idx + 3];
          if (a < 15) return true;

          if (mode === 'white') {
            return r > 232 && g > 232 && b > 232;
          }
          // Checkerboard removal: neutral grey/white squares surrounding emblem
          const maxDiff = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b));
          const minChannel = Math.min(r, g, b);
          return maxDiff <= 20 && minChannel >= 180;
        };

        // Flood fill from all 4 outer edges so interior light colors remain untouched
        const visited = new Uint8Array(w * h);
        const queue = new Int32Array(w * h);
        let head = 0;
        let tail = 0;

        const tryPush = (x: number, y: number) => {
          const p = y * w + x;
          if (visited[p]) return;
          if (isBackgroundPixel(p * 4)) {
            visited[p] = 1;
            queue[tail++] = p;
          }
        };

        for (let x = 0; x < w; x++) {
          tryPush(x, 0);
          tryPush(x, h - 1);
        }
        for (let y = 0; y < h; y++) {
          tryPush(0, y);
          tryPush(w - 1, y);
        }

        while (head < tail) {
          const p = queue[head++];
          data[p * 4 + 3] = 0;
          const x = p % w;
          const y = (p - x) / w;
          if (x > 0) tryPush(x - 1, y);
          if (x < w - 1) tryPush(x + 1, y);
          if (y > 0) tryPush(x, y - 1);
          if (y < h - 1) tryPush(x, y + 1);
        }

        ctx.putImageData(imageData, 0, 0);

        // Trim transparent margins so both logos scale identically
        let minX = w;
        let minY = h;
        let maxX = 0;
        let maxY = 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (data[(y * w + x) * 4 + 3] > 20) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }

        if (maxX > minX && maxY > minY) {
          const cropW = maxX - minX + 1;
          const cropH = maxY - minY + 1;
          const size = Math.max(cropW, cropH);
          const out = document.createElement('canvas');
          out.width = size;
          out.height = size;
          const outCtx = out.getContext('2d');
          if (outCtx) {
            outCtx.drawImage(
              canvas,
              minX,
              minY,
              cropW,
              cropH,
              Math.floor((size - cropW) / 2),
              Math.floor((size - cropH) / 2),
              cropW,
              cropH
            );
            const url = out.toDataURL('image/png');
            processedCache.set(src, url);
            if (!cancelled) setResolved(url);
            return;
          }
        }

        const fallbackUrl = canvas.toDataURL('image/png');
        processedCache.set(src, fallbackUrl);
        if (!cancelled) setResolved(fallbackUrl);
      } catch {
        // Keep original src on error
      }
    };
    img.src = src;

    return () => {
      cancelled = true;
    };
  }, [src, mode]);

  return resolved;
}

export function CbseEmblem({ className = 'w-16 h-16' }: { className?: string }) {
  const logoSrc = useTransparentLogo('/assets/aistudio/image_b6bb6e62.png', 'checkerboard');
  return (
    <div className={`${className} flex items-center justify-center shrink-0`}>
      <img
        src={logoSrc}
        alt="Central Board of Secondary Education (CBSE) Logo"
        className="w-full h-full object-contain"
        referrerPolicy="no-referrer"
      />
    </div>
  );
}

export function NvsEmblem({ className = 'w-16 h-16' }: { className?: string }) {
  const logoSrc = useTransparentLogo('/assets/aistudio/image_8ce62c3f.png', 'white');
  return (
    <div className={`${className} flex items-center justify-center shrink-0`}>
      <img
        src={logoSrc}
        alt="Navodaya Vidyalaya Samiti (NVS) Logo"
        className="w-full h-full object-contain"
        referrerPolicy="no-referrer"
      />
    </div>
  );
}
