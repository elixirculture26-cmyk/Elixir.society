import { esc } from './dom.js';

const isJpeg = value => typeof value === 'string' && /^\/9j\/[A-Za-z0-9+/=]+$/.test(value);

export const avatar = (picture, name) =>
  isJpeg(picture) ? `<img alt="" src="data:image/jpeg;base64,${picture}">` : esc(Array.from(name || 'ع')[0]);

/** يقص الصورة مربعة ويعيد ترميزها، فتزول بيانات الموقع والكاميرا. */
export async function preparePicture(file) {
  if (!['image/jpeg', 'image/webp', 'image/png'].includes(file.type) || file.size > 10 * 1024 * 1024) throw new Error('type');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    const { naturalWidth: width, naturalHeight: height } = image;
    const side = Math.min(width, height);
    if (!side) throw new Error('empty');
    for (const [size, quality] of [[256, 0.85], [224, 0.75], [192, 0.68], [160, 0.55]]) {
      canvas.width = canvas.height = Math.min(size, side);
      context.fillStyle = 'white';
      context.fillRect(0, 0, size, size);
      context.drawImage(image, (width - side) / 2, (height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
      const picture = canvas.toDataURL('image/jpeg', quality).split(',')[1];
      if (picture && picture.length <= 32768 && picture.startsWith('/9j/')) return picture;
    }
    throw new Error('size');
  } finally {
    URL.revokeObjectURL(url);
  }
}
