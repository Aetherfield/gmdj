import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AppStoreService } from '../../core/services/app-store.service';
import { DialogService } from '../../core/services/dialog.service';
import { ImageUploadService } from '../../core/services/image-upload.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-admin-settings',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="adm-card expanded">
      <div class="adm-card-body" style="border-top:0">
        <div class="section-cap">图片配置</div>
        <div class="media-panel">
          <div class="media-block" style="flex:1">
            <div class="sm" style="margin-bottom:6px;font-weight:600">客服微信二维码</div>
            <div class="banner-editor">
              @if (qrUrl()) {
                <img
                  class="qr-preview"
                  [src]="qrUrl()"
                  alt="客服二维码"
                  (click)="dialog.openLightbox(qrUrl())"
                />
              } @else {
                <div class="banner-empty">未上传二维码</div>
              }
              <div class="row">
                <label class="btn sm pri upload-btn" [class.disabled]="uploadingField() === 'qr'">
                  {{ uploadingField() === 'qr' ? '上传中…' : '上传/更换二维码' }}
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    [disabled]="uploadingField() === 'qr'"
                    (change)="uploadImage($event, 'qr', 480, 0.9)"
                  />
                </label>
                @if (qrUrl()) {
                  <button type="button" class="btn sm" (click)="clearImage('qr')">移除</button>
                }
              </div>
            </div>
          </div>

          <div class="media-block" style="flex:1">
            <div class="sm" style="margin-bottom:6px;font-weight:600">首页横幅背景图</div>
            <div class="banner-editor">
              @if (bannerUrl()) {
                <img
                  class="banner-preview"
                  [src]="bannerUrl()"
                  alt="首页横幅图"
                  (click)="dialog.openLightbox(bannerUrl())"
                />
              } @else {
                <div class="banner-empty">未上传横幅图（使用默认紫蓝渐变）</div>
              }
              <div class="row">
                <label class="btn sm pri upload-btn" [class.disabled]="uploadingField() === 'banner'">
                  {{ uploadingField() === 'banner' ? '上传中…' : '上传/更换横幅' }}
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    [disabled]="uploadingField() === 'banner'"
                    (change)="uploadImage($event, 'banner', 960, 0.82)"
                  />
                </label>
                @if (bannerUrl()) {
                  <button type="button" class="btn sm" (click)="clearImage('banner')">移除</button>
                }
              </div>
            </div>
          </div>
        </div>

        <div class="section-cap" style="margin-top:16px">基础文案</div>
        <div class="form-grid">
          <label class="field-sm"><span>俱乐部标语</span><input [(ngModel)]="form.slogan" /></label>
          <label class="field-sm"><span>客服微信号</span><input [(ngModel)]="form.wechat" /></label>
          <label class="field-sm span-full"><span>首页横幅公告</span><input [(ngModel)]="form.notice" /></label>
          <label class="field-sm span-full"><span>下单须知</span><textarea [(ngModel)]="form.rules"></textarea></label>
          <label class="field-sm span-full"><span>关于我们</span><textarea [(ngModel)]="form.about" style="min-height:68px"></textarea></label>
        </div>

        <div class="adm-card-foot">
          <button type="button" class="btn pri" [disabled]="saving()" (click)="save()">
            {{ saving() ? '保存中…' : '保存站点设置' }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class AdminSettingsComponent {
  readonly dialog = inject(DialogService);
  private readonly store = inject(AppStoreService);
  private readonly api = inject(ApiService);
  private readonly uploader = inject(ImageUploadService);
  private readonly toast = inject(ToastService);

  readonly saving = signal(false);
  readonly uploadingField = signal<'qr' | 'banner' | null>(null);
  readonly qrUrl = signal('');
  readonly bannerUrl = signal('');

  form = {
    slogan: '',
    notice: '',
    rules: '',
    wechat: '',
    about: '',
  };

  constructor() {
    effect(
      () => {
        const s = this.store.settings();
        this.form = {
          slogan: s.slogan || '',
          notice: s.notice || '',
          rules: s.rules || '',
          wechat: s.wechat || '',
          about: s.about || '',
        };
        this.qrUrl.set(s.qr || '');
        this.bannerUrl.set(s.banner || '');
      },
      { allowSignalWrites: true }
    );
  }

  async save(): Promise<void> {
    this.saving.set(true);
    try {
      await this.api.put('/api/settings', this.form);
      await this.store.bootstrap();
      this.toast.success('站点设置已保存');
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.saving.set(false);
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
    this.uploadingField.set(field);
    try {
      const url = await this.uploader.upload(file, maxSize, quality);
      await this.api.put('/api/settings', { [field]: url });
      await this.store.bootstrap();
      this.toast.success(field === 'qr' ? '客服二维码已更新' : '首页横幅图已更新');
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.uploadingField.set(null);
      input.value = '';
    }
  }

  async clearImage(field: 'qr' | 'banner'): Promise<void> {
    try {
      await this.api.put('/api/settings', { [field]: '' });
      await this.store.bootstrap();
      this.toast.info('已移除图片');
    } catch (e) {
      this.toast.error((e as Error).message);
    }
  }
}
