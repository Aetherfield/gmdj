import { Injectable, inject } from '@angular/core';
import { ApiService } from './api.service';

@Injectable({ providedIn: 'root' })
export class ImageUploadService {
  private readonly api = inject(ApiService);

  async upload(file: File, maxSize: number, quality: number): Promise<string> {
    const blob = await this.compressToJpeg(file, maxSize, quality);
    const headers: Record<string, string> = { 'Content-Type': 'image/jpeg' };
    const token = this.api.getEmergencyToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/img', {
      method: 'POST',
      credentials: 'same-origin',
      headers,
      body: blob,
    });
    if (!res.ok) {
      throw new Error(`上传失败（${res.status}）`);
    }
    const data = (await res.json()) as { url: string };
    return data.url;
  }

  private compressToJpeg(file: File, maxSize: number, quality: number): Promise<Blob> {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error('无法初始化画布'));
          return;
        }
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error('图片压缩失败'))),
          'image/jpeg',
          quality
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('图片读取失败'));
      };
      img.src = url;
    });
  }
}
