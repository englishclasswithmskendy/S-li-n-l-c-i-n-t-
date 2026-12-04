export async function compressImageFile(
  file: File,
  maxLongEdge = 1280,
  quality = 0.82
): Promise<{ name: string; base64: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxLongEdge || h > maxLongEdge) {
          if (w >= h) {
            h = Math.round((h * maxLongEdge) / w);
            w = maxLongEdge;
          } else {
            w = Math.round((w * maxLongEdge) / h);
            h = maxLongEdge;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Trình duyệt không hỗ trợ nén ảnh Canvas.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve({
          name: file.name,
          base64: canvas.toDataURL('image/jpeg', quality),
          width: w,
          height: h,
        });
      };
      img.onerror = () => reject(new Error(`Không đọc được ảnh ${file.name}.`));
      img.src = String(ev.target?.result || '');
    };
    reader.onerror = () => reject(new Error(`Lỗi đọc tệp ${file.name}.`));
    reader.readAsDataURL(file);
  });
}
