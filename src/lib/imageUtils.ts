export async function fileToResizedDataUrl(file: File, maxDimension = 1200, quality = 0.85): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('The selected file is not a valid image.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export async function cropImageByBox2d(
  dataUrl: string,
  box2d?: [number, number, number, number],
): Promise<string> {
  if (!box2d || box2d.length !== 4) return dataUrl;
  const [ymin, xmin, ymax, xmax] = box2d;
  if (ymax - ymin < 40 || xmax - xmin < 40) return dataUrl;
  if (ymin <= 20 && xmin <= 20 && ymax >= 980 && xmax >= 980) return dataUrl;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onerror = () => resolve(dataUrl);
    img.onload = () => {
      const pad = 20;
      const y1 = Math.max(0, ((ymin - pad) / 1000) * img.height);
      const x1 = Math.max(0, ((xmin - pad) / 1000) * img.width);
      const y2 = Math.min(img.height, ((ymax + pad) / 1000) * img.height);
      const x2 = Math.min(img.width, ((xmax + pad) / 1000) * img.width);
      const w = Math.max(64, x2 - x1);
      const h = Math.max(64, y2 - y1);

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, x1, y1, w, h, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.88));
    };
    img.src = dataUrl;
  });
}
