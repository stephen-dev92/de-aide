// Turns an uploaded picture into the cover we store: at most 1600px on its long edge, as a JPEG.
// The file's own size limit (10 MB) is checked by the form before this runs.
import { token } from './tokens';

/** Resolves to a JPEG data URL. Rejects if the browser cannot decode the file. */
export function prepareCover(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      URL.revokeObjectURL(url);
      if (!ctx) {
        reject(new Error('no canvas'));
        return;
      }
      // Transparent pictures would turn black in a JPEG, so paint the brand background first.
      ctx.fillStyle = token('--bg');
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.86));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('decode failed'));
    };
    img.src = url;
  });
}
