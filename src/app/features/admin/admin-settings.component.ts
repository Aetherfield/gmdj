import { Component, effect, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AppStoreService } from '../../core/services/app-store.service';
import { ImageUploadService } from '../../core/services/image-upload.service';

@Component({
  selector: 'app-admin-settings',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="card">
      <label class="w2">标语<input [(ngModel)]="form.slogan" /></label>
      <label class="w2">横幅公告<input [(ngModel)]="form.notice" /></label>
      <label class="w2">下单须知<textarea [(ngModel)]="form.rules"></textarea></label>
      <label class="w2">客服微信号<input [(ngModel)]="form.wechat" /></label>
      <label class="w2">关于我们<input [(ngModel)]="form.about" /></label>
      <label class="w2">
        客服微信二维码
        <input type="file" accept="image/*" (change)="uploadImage($event, 'qr', 480, 0.9)" />
      </label>
      <label class="w2">
        首页横幅图
        <input type="file" accept="image/*" (change)="uploadImage($event, 'banner', 900, 0.8)" />
      </label>
      <div class="w2">
        <button type="button" class="btn pri" (click)="save()">保存站点设置</button>
      </div>
    </div>
  `,
})
export class AdminSettingsComponent {
  private readonly store = inject(AppStoreService);
  private readonly api = inject(ApiService);
  private readonly uploader = inject(ImageUploadService);

  form = {
    slogan: '',
    notice: '',
    rules: '',
    wechat: '',
    about: '',
  };

  constructor() {
    effect(() => {
      const s = this.store.settings();
      this.form = {
        slogan: s.slogan || '',
        notice: s.notice || '',
        rules: s.rules || '',
        wechat: s.wechat || '',
        about: s.about || '',
      };
    });
  }

  async save(): Promise<void> {
    try {
      await this.api.put('/api/settings', this.form);
      alert('站点设置已保存');
      await this.store.bootstrap();
    } catch (e) {
      alert((e as Error).message);
    }
  }

  async uploadImage(
    event: Event,
    field: 'qr' | 'banner',
    maxSize: number,
    quality: number
  ): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const url = await this.uploader.upload(file, maxSize, quality);
      await this.api.put('/api/settings', { [field]: url });
      await this.store.bootstrap();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      input.value = '';
    }
  }
}
