const STORAGE_SIGNATURE_KEY = 'lemburku_signature_dataurl_v1';

export function loadLocalSignature(): string {
  try {
    return localStorage.getItem(STORAGE_SIGNATURE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveLocalSignature(dataUrl: string): void {
  try {
    if (!dataUrl) {
      localStorage.removeItem(STORAGE_SIGNATURE_KEY);
    } else {
      localStorage.setItem(STORAGE_SIGNATURE_KEY, dataUrl);
    }
  } catch {
    // Abaikan jika storage terbatas
  }
}

export async function compressSignatureFile(file: File): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file tanda tangan.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Format gambar tanda tangan tidak valid.'));
    el.src = raw;
  });

  const maxW = 420;
  const maxH = 220;
  let w = img.naturalWidth || img.width;
  let h = img.naturalHeight || img.height;
  const ratio = Math.min(1, maxW / w, maxH / h);
  w = Math.max(1, Math.round(w * ratio));
  h = Math.max(1, Math.round(h * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Kanvas tidak tersedia.');
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  return canvas.toDataURL('image/png');
}
