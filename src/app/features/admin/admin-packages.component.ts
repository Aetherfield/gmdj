import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DynamicField, DynamicFieldType } from '../../core/models';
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
  options_schema: DynamicField[];
}

@Component({
  selector: 'app-admin-packages',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="adm-toolbar" style="justify-content:space-between">
      <span class="sm">共 {{ drafts().length }} 个单子/套餐</span>
      <div class="row">
        <button type="button" class="btn sm" [disabled]="resetting()" (click)="resetCatalogV2()">
          {{ resetting() ? '同步中…' : '恢复 +10元 新版价目表' }}
        </button>
        <button type="button" class="btn pri" [disabled]="creating()" (click)="addPackage()">
          {{ creating() ? '创建中…' : '+ 新增套餐' }}
        </button>
      </div>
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
                @if (p.options_schema.length) {
                  <span class="chip p">{{ p.options_schema.length }} 个动态项</span>
                }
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
                <label class="field-sm"><span>分类标签</span><input [(ngModel)]="p.tag" placeholder="如：保底单 / 赌红单 / 特色小单" /></label>
                <label class="field-sm"><span>基础价格</span><input [(ngModel)]="p.price" placeholder="数字或面议" /></label>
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

              <!-- Dynamic Options Schema Builder -->
              <div class="dyn-builder">
                <div class="row" style="justify-content:space-between;margin-bottom:8px">
                  <div class="section-cap" style="margin:0">
                    动态单子配置（下拉框 / 多选框 / 填空，服务端自动算价）
                  </div>
                  <div class="row" style="gap:6px">
                    <button type="button" class="btn sm" (click)="addField(p, 'select')">+ 下拉框</button>
                    <button type="button" class="btn sm" (click)="addField(p, 'checkbox')">+ 多选框</button>
                    <button type="button" class="btn sm" (click)="addField(p, 'text')">+ 文本填空</button>
                    <button type="button" class="btn sm" (click)="addField(p, 'number')">+ 数字填空</button>
                  </div>
                </div>

                @for (f of p.options_schema; track $index; let fi = $index) {
                  <div class="dyn-field-card">
                    <div class="row" style="justify-content:space-between;margin-bottom:8px">
                      <span class="chip p">{{ fieldTypeLabel(f.type) }}</span>
                      <button type="button" class="btn sm danger" (click)="removeField(p, fi)">删除字段</button>
                    </div>

                    <div class="form-grid">
                      <label class="field-sm"><span>显示标题</span><input [(ngModel)]="f.label" /></label>
                      <label class="field-sm"><span>字段键名 (英文)</span><input [(ngModel)]="f.key" /></label>
                      <label class="field-sm">
                        <span>是否必填</span>
                        <select [(ngModel)]="f.required">
                          <option [ngValue]="false">选填</option>
                          <option [ngValue]="true">必填</option>
                        </select>
                      </label>
                      @if (f.type === 'text') {
                        <label class="field-sm span-full">
                          <span>输入框提示语</span>
                          <input [(ngModel)]="f.placeholder" placeholder="如：请填写指定大红名称" />
                        </label>
                      }
                      @if (f.type === 'number') {
                        <label class="field-sm"><span>单位</span><input [(ngModel)]="f.unit" placeholder="如：把 / 个" /></label>
                        <label class="field-sm"><span>每单位加价(¥)</span><input type="number" [(ngModel)]="f.price_per_unit" /></label>
                        <label class="field-sm"><span>每单位保底变动(W)</span><input type="number" [(ngModel)]="f.guarantee_per_unit_w" /></label>
                      }
                    </div>

                    @if (f.type === 'select' || f.type === 'checkbox') {
                      <div class="dyn-opts-list">
                        <div class="row" style="justify-content:space-between;margin:8px 0 6px">
                          <span class="sm" style="font-weight:600">可选项列表（填「覆盖单价」将替换基础价，填「加价」将累加）</span>
                          <button type="button" class="btn sm" (click)="addOption(f)">+ 添加选项</button>
                        </div>
                        @for (opt of f.options || []; track $index; let oi = $index) {
                          <div class="dyn-opt-row">
                            <input [(ngModel)]="opt.label" placeholder="选项名称（如：绝密）" style="flex:2;min-width:110px" />
                            <input [(ngModel)]="opt.value" placeholder="值 (英文)" style="flex:1;min-width:80px" />
                            <input
                              type="number"
                              [(ngModel)]="opt.price_override"
                              placeholder="覆盖价¥"
                              style="width:88px"
                            />
                            <input
                              type="number"
                              [(ngModel)]="opt.price_delta"
                              placeholder="加价¥"
                              style="width:80px"
                            />
                            <input
                              type="number"
                              [(ngModel)]="opt.guarantee_delta_w"
                              placeholder="保底±W"
                              style="width:84px"
                            />
                            <button type="button" class="btn sm" (click)="removeOption(f, oi)">×</button>
                          </div>
                        }
                      </div>
                    }
                  </div>
                } @empty {
                  <div class="sm" style="padding:8px 0">当前无动态选项（按固定基础价下单）。</div>
                }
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
  readonly resetting = signal(false);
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
              options_schema: JSON.parse(JSON.stringify(p.options_schema || [])),
            }))
        );
      },
      { allowSignalWrites: true }
    );
  }

  toggleExpand(id: number): void {
    this.expandedId.update((cur) => (cur === id ? null : id));
  }

  addField(p: PackageDraft, type: DynamicFieldType): void {
    const idx = p.options_schema.length + 1;
    const field: DynamicField = {
      key: `field_${idx}`,
      label:
        type === 'select'
          ? '档位选择'
          : type === 'checkbox'
            ? '附加项'
            : type === 'number'
              ? '数量'
              : '填写说明',
      type,
      required: type === 'select',
    };
    if (type === 'select' || type === 'checkbox') {
      field.options = [{ value: 'opt_1', label: '选项 1', price_delta: 0 }];
    }
    p.options_schema.push(field);
  }

  removeField(p: PackageDraft, idx: number): void {
    p.options_schema.splice(idx, 1);
  }

  addOption(f: DynamicField): void {
    if (!f.options) f.options = [];
    const n = f.options.length + 1;
    f.options.push({ value: `opt_${n}`, label: `选项 ${n}` });
  }

  removeOption(f: DynamicField, idx: number): void {
    f.options?.splice(idx, 1);
  }

  fieldTypeLabel(t: DynamicFieldType): string {
    return t === 'select'
      ? '下拉单选'
      : t === 'checkbox'
        ? '多选加购'
        : t === 'number'
          ? '数字填空'
          : '文本填空';
  }

  async addPackage(): Promise<void> {
    this.creating.set(true);
    try {
      const res = await this.api.post<{ id: number }>('/api/packages', {
        title: '新套餐',
        price: '面议',
        status: 'on',
        options_schema: [],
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

  async resetCatalogV2(): Promise<void> {
    const ok = await this.dialog.confirm({
      title: '同步新版 +10 元价目表',
      message: '将使用新版 9 个单子（含动态选项与 +10 元价格）替换当前套餐列表，历史订单快照不受影响。确定继续吗？',
      confirmText: '确认同步',
      danger: true,
    });
    if (!ok) return;
    this.resetting.set(true);
    try {
      await this.api.post('/api/packages', { action: 'reset_catalog_v2' });
      await this.store.bootstrap();
      this.expandedId.set(null);
      this.toast.success('已同步新版 +10 元价目表');
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.resetting.set(false);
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
