export async function encodePhoto(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024) {
    throw new Error('Chọn ảnh JPG, PNG hoặc WebP dưới 12 MB.');
  }
  const image = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  try {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Trình duyệt chưa hỗ trợ xử lý ảnh.');
    for (const size of [960, 720, 480, 320]) {
      const scale = Math.min(1, size / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/webp', 0.8);
      const prefix = 'data:image/webp;base64,';
      if (data.startsWith(prefix) && data.length - prefix.length <= 80000) return data.slice(prefix.length);
    }
    throw new Error('Không thể nén ảnh. Hãy thử một ảnh khác.');
  } finally { image.close(); }
}
