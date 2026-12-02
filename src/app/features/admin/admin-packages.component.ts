import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AppStoreService } from '../../core/services/app-store.service';
import { DialogService } from '../../core/services/dialog.service';
import { ImageUploadService } from '../../core/services/image-upload.service';
import { ToastService } from '../../core/services/toast.service';
import { formatPrice } from '../../core/utils/format';

interface PackageDraft {
  id: number;
  title: string;
  tag: string;
  price: string;
  old: string;
  base_guarantee_w: number;
  bomb_add_w: number;
  status: 'on' | 'off';
  img: string;
  desc: string;
  rules: string;
}

@Component({
  selector: 'app-admin-packages',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="adm-toolbar" style="justify-content:space-between">
      <span class="sm">共 {{ drafts().length }} 个套餐</span>
      <button type="button" class="btn pri" [disabled]="creating()" (click)="addPackage()">
        {{ creating() ? '创建中…' : '+ 新增套餐' }}
      </button>
    </div>

    <div class="adm-list">
      @for (p of drafts(); track p.id) {
        <div class="adm-card" [class.expanded]="expandedId() === p.id">
          <div class="adm-card-head" (click)="toggleExpand(p.id)">
            <div
              class="pkg-thumb"
              [style.background-image]="p.img ? 'url(' + p.img + ')' : null"
            >
              @if (!p.img) {
                <span>{{ p.tag || '套餐' }}</span>
              }
            </div>
            <div class="adm-card-meta">
              <div class="adm-card-title">
                <b>{{ p.title }}</b>
                @if (p.tag) {
                  <span class="tg">{{ p.tag }}</span>
                }
                <span class="chip" [class]="p.status === 'on' ? 'g' : 'n'">
                  {{ p.status === 'on' ? '接单中' : '暂不接' }}
                </span>
              </div>
              <div class="sm num">
                {{ priceText(p.price) }} · 基础保底 {{ p.base_guarantee_w }}W · 每炸 +{{ p.bomb_add_w }}W
              </div>
            </div>
            <button type="button" class="btn sm">
              {{ expandedId() === p.id ? '收起' : '编辑' }}
            </button>
          </div>

          @if (expandedId() === p.id) {
            <div class="adm-card-body">
              <div class="media-panel">
                <div class="media-block" style="flex:1">
                  <div class="section-cap">套餐封面图</div>
                  <div class="banner-editor">
                    @if (p.img) {
                      <img
                        class="banner-preview"
                        [src]="p.img"
                        alt="套餐封面"
                        (click)="dialog.openLightbox(p.img)"
                      />
                    } @else {
                      <div class="banner-empty">未设置封面图（使用默认渐变）</div>
                    }
                    <div class="row">
                      <label class="btn sm pri upload-btn" [class.disabled]="uploadingId() === p.id">
                        {{ uploadingId() === p.id ? '上传中…' : (p.img ? '更换封面' : '上传封面') }}
                        <input
                          type="file"
                          accept="image/*"
                          hidden
                          [disabled]="uploadingId() === p.id"
                          (change)="uploadCover($event, p)"
                        />
                      </label>
                      @if (p.img) {
                        <button type="button" class="btn sm" (click)="p.img = ''">移除封面</button>
                      }
                    </div>
                  </div>
                </div>
              </div>

              <div class="form-grid">
                <label class="field-sm"><span>套餐名称</span><input [(ngModel)]="p.title" /></label>
                <label class="field-sm"><span>分类标签</span><input [(ngModel)]="p.tag" placeholder="如：护航 / 跑刀" /></label>
                <label class="field-sm"><span>价格</span><input [(ngModel)]="p.price" placeholder="数字或面议" /></label>
                <label class="field-sm"><span>原价（划线价）</span><input [(ngModel)]="p.old" /></label>
                <label class="field-sm"><span>基础保底 (W)</span><input type="number" [(ngModel)]="p.base_guarantee_w" /></label>
                <label class="field-sm"><span>每炸加保底 (W)</span><input type="number" [(ngModel)]="p.bomb_add_w" /></label>
                <label class="field-sm">
                  <span>接单状态</span>
                  <select [(ngModel)]="p.status">
                    <option value="on">接单中</option>
                    <option value="off">暂不接</option>
                  </select>
                </label>
                <label class="field-sm span-full"><span>一句话简介</span><input [(ngModel)]="p.desc" /></label>
                <label class="field-sm span-full"><span>详细规则</span><textarea [(ngModel)]="p.rules"></textarea></label>
              </div>

              <div class="adm-card-foot">
                <button
                  type="button"
                  class="btn pri"
                  [disabled]="savingId() === p.id"
                  (click)="savePackage(p)"
                >
                  {{ savingId() === p.id ? '保存中…' : '保存套餐' }}
                </button>
                <button type="button" class="btn danger sm" (click)="deletePackage(p)">删除套餐</button>
              </div>
            </div>
          }
        </div>
      } @empty {
        <div class="empty">暂无套餐。</div>
      }
    </div>
  `,
})
export class AdminPackagesComponent {
  readonly dialog = inject(DialogService);
  private readonly store = inject(AppStoreService);
  private readonly api = inject(ApiService);
  private readonly uploader = inject(ImageUploadService);
  private readonly toast = inject(ToastService);

  readonly drafts = signal<PackageDraft[]>([]);
  readonly expandedId = signal<number | null>(null);
  readonly creating = signal(false);
  readonly savingId = signal<number | null>(null);
  readonly uploadingId = signal<number | null>(null);

  constructor() {
    effect(
      () => {
        this.drafts.set(
          this.store
            .packages()
            .filter((p) => p.id != null)
            .map((p) => ({
              id: p.id!,
              title: p.title || '',
              tag: p.tag || '',
              price: p.price || '',
              old: p.old || '',
              base_guarantee_w: Number(p.base_guarantee_w) || 0,
              bomb_add_w: Number(p.bomb_add_w) || 0,
              status: p.status === 'off' ? 'off' : 'on',
              img: p.img || '',
              desc: p.desc || '',
              rules: p.rules || '',
            }))
        );
      },
      { allowSignalWrites: true }
    );
  }

  toggleExpand(id: number): void {
    this.expandedId.update((cur) => (cur === id ? null : id));
  }

  async addPackage(): Promise<void> {
    this.creating.set(true);
    try {
      const res = await this.api.post<{ id: number }>('/api/packages', {
        title: '新套餐',
        price: '面议',
        status: 'on',
      });
      await this.store.bootstrap();
      if (res.id) this.expandedId.set(res.id);
      this.toast.success('已新增套餐');
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.creating.set(false);
    }
  }

  async uploadCover(event: Event, p: PackageDraft): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.uploadingId.set(p.id);
    try {
      p.img = await this.uploader.upload(file, 960, 0.84);
      this.toast.success('封面图已上传，点击「保存套餐」生效');
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.uploadingId.set(null);
      input.value = '';
    }
  }

  async savePackage(p: PackageDraft): Promise<void> {
    this.savingId.set(p.id);
    try {
      await this.api.put('/api/packages', p);
      await this.store.bootstrap();
      this.toast.success(`套餐「${p.title}」已保存`);
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.savingId.set(null);
    }
  }

  async deletePackage(p: PackageDraft): Promise<void> {
    const ok = await this.dialog.confirm({
      title: '删除套餐',
      message: `确定删除套餐「${p.title}」吗？删除后无法恢复。`,
      confirmText: '确认删除',
      danger: true,
    });
    if (!ok) return;
    try {
      await this.api.delete(`/api/packages?id=${p.id}`);
      if (this.expandedId() === p.id) this.expandedId.set(null);
      await this.store.bootstrap();
      this.toast.success(`已删除套餐「${p.title}」`);
    } catch (e) {
      this.toast.error((e as Error).message);
    }
  }

  priceText = formatPrice;
}
