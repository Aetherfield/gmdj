import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ConditionalPricingRule,
  DynamicField,
  DynamicFieldOption,
  DynamicFieldType,
  PricingRulesConfig,
  QuoteResponse,
} from '../../core/models';
import { ApiService } from '../../core/services/api.service';
import { AppStoreService } from '../../core/services/app-store.service';
import { DialogService } from '../../core/services/dialog.service';
import { ImageUploadService } from '../../core/services/image-upload.service';
import { ToastService } from '../../core/services/toast.service';
import { evaluateConditionGroup } from '../../core/utils/conditions';
import { formatPrice } from '../../core/utils/format';
import { ConditionBuilderComponent } from './condition-builder.component';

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
  pricing_rules: PricingRulesConfig;
}

@Component({
  selector: 'app-admin-packages',
  standalone: true,
  imports: [FormsModule, ConditionBuilderComponent],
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
                @if (p.pricing_rules.rules.length || p.pricing_rules.price_formula || p.pricing_rules.guarantee_formula) {
                  <span class="chip g">已配联动规则</span>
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
              <!-- Cover Image -->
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

              <!-- Basic Fields -->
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

              <!-- 1. Dynamic Fields + Visual Show/Hide Conditions -->
              <div class="dyn-builder">
                <div class="row" style="justify-content:space-between;margin-bottom:8px">
                  <div class="section-cap" style="margin:0">
                    1. 动态表单字段与显隐控制（支持按其他字段动态显示/隐藏）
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
                      <div class="row" style="gap:6px">
                        <span class="chip p">{{ fieldTypeLabel(f.type) }}</span>
                        <span class="sm num">#{{ fi + 1 }} {{ f.key }}</span>
                        @if (f.visible_if?.rules?.length) {
                          <span class="chip g">条件显隐 ({{ f.visible_if?.rules?.length }})</span>
                        }
                      </div>
                      <div class="row" style="gap:4px">
                        <button type="button" class="btn sm" [disabled]="fi === 0" (click)="moveField(p, fi, -1)">↑</button>
                        <button type="button" class="btn sm" [disabled]="fi === p.options_schema.length - 1" (click)="moveField(p, fi, 1)">↓</button>
                        <button type="button" class="btn sm danger" (click)="removeField(p, fi)">删除</button>
                      </div>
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

                    <!-- Field-level Show/Hide Condition Builder -->
                    @if (otherFields(p, f.key).length) {
                      <app-condition-builder
                        title="字段显示条件（满足时才显示该字段）"
                        emptyHint="未设置条件（始终显示）"
                        [availableFields]="otherFields(p, f.key)"
                        [group]="f.visible_if"
                        (groupChange)="f.visible_if = $event"
                      />
                    }

                    <!-- Select / Checkbox Options + Option-level Show/Hide -->
                    @if (f.type === 'select' || f.type === 'checkbox') {
                      <div class="dyn-opts-list">
                        <div class="row" style="justify-content:space-between;margin:8px 0 6px">
                          <span class="sm" style="font-weight:600">可选项（填「覆盖价」将替换基础价，填「加价」将累加）</span>
                          <button type="button" class="btn sm" (click)="addOption(f)">+ 添加选项</button>
                        </div>
                        @for (opt of f.options || []; track $index; let oi = $index) {
                          <div class="dyn-opt-block">
                            <div class="dyn-opt-row">
                              <input [(ngModel)]="opt.label" placeholder="选项名称（如：绝密）" style="flex:2;min-width:110px" />
                              <input [(ngModel)]="opt.value" placeholder="值 (英文)" style="flex:1;min-width:80px" />
                              <input type="number" [(ngModel)]="opt.price_override" placeholder="覆盖价¥" style="width:84px" />
                              <input type="number" [(ngModel)]="opt.price_delta" placeholder="加价¥" style="width:76px" />
                              <input type="number" [(ngModel)]="opt.guarantee_delta_w" placeholder="保底±W" style="width:80px" />
                              @if (otherFields(p, f.key).length) {
                                <button
                                  type="button"
                                  class="btn sm"
                                  [class.pri]="!!opt.visible_if?.rules?.length"
                                  title="控制该选项何时显示"
                                  (click)="toggleOptCond(p.id, fi, oi)"
                                >
                                  {{ opt.visible_if?.rules?.length ? '显隐(' + opt.visible_if?.rules?.length + ')' : '显隐' }}
                                </button>
                              }
                              <button type="button" class="btn sm" (click)="removeOption(f, oi)">×</button>
                            </div>
                            @if (isOptCondOpen(p.id, fi, oi)) {
                              <app-condition-builder
                                title="选项「{{ opt.label }}」的显示条件"
                                emptyHint="始终显示此选项"
                                [availableFields]="otherFields(p, f.key)"
                                [group]="opt.visible_if"
                                (groupChange)="opt.visible_if = $event"
                              />
                            }
                          </div>
                        }
                      </div>
                    }
                  </div>
                } @empty {
                  <div class="sm" style="padding:8px 0">当前无动态选项（按固定基础价下单）。</div>
                }
              </div>

              <!-- 2. Conditional Pricing & Guarantee Rules + Safe Formula -->
              <div class="dyn-builder">
                <div class="row" style="justify-content:space-between;margin-bottom:8px">
                  <div class="section-cap" style="margin:0">
                    2. 联动定价与保底规则（零 eval 安全引擎，服务端权威执行）
                  </div>
                  <button type="button" class="btn sm" (click)="addPricingRule(p)">+ 添加联动规则</button>
                </div>

                @for (pr of p.pricing_rules.rules; track $index; let ri = $index) {
                  <div class="dyn-field-card">
                    <div class="row" style="justify-content:space-between;margin-bottom:8px">
                      <input [(ngModel)]="pr.label" placeholder="规则说明（展示在报价明细中）" style="flex:1;min-width:160px" />
                      <button type="button" class="btn sm danger" (click)="removePricingRule(p, ri)">删除规则</button>
                    </div>

                    <app-condition-builder
                      title="当满足以下条件时触发"
                      emptyHint="无条件（每次下单都会执行该规则）"
                      [availableFields]="p.options_schema"
                      [group]="pr.when"
                      (groupChange)="pr.when = $event || { mode: 'all', rules: [] }"
                    />

                    <div class="form-grid" style="margin-top:8px">
                      <label class="field-sm">
                        <span>价格动作</span>
                        <select [(ngModel)]="pr.price_op">
                          <option value="none">不调整价格</option>
                          <option value="set">将价格设为 (=)</option>
                          <option value="add">价格增加 (+)</option>
                          <option value="sub">价格立减 (-)</option>
                          <option value="mul">价格乘以 (× 折扣/倍率)</option>
                        </select>
                      </label>
                      @if (pr.price_op !== 'none') {
                        <label class="field-sm">
                          <span>价格数值或公式</span>
                          <input [(ngModel)]="pr.price_value" placeholder="如：30 或 f.kills * 10" />
                        </label>
                      }
                      <label class="field-sm">
                        <span>保底动作</span>
                        <select [(ngModel)]="pr.guarantee_op">
                          <option value="none">不调整保底</option>
                          <option value="set">将保底设为 (=)</option>
                          <option value="add">保底增加 (+W)</option>
                          <option value="sub">保底减少 (-W)</option>
                        </select>
                      </label>
                      @if (pr.guarantee_op !== 'none') {
                        <label class="field-sm">
                          <span>保底数值或公式 (W)</span>
                          <input [(ngModel)]="pr.guarantee_value" placeholder="如：100 或 f.kills * 100" />
                        </label>
                      }
                    </div>
                  </div>
                }

                <div class="formula-bar">
                  <div class="section-cap" style="margin-bottom:6px">高级公式（选填，留空则按上方选项与联动规则结算）</div>
                  <div class="form-grid">
                    <label class="field-sm">
                      <span>最终单价公式</span>
                      <input
                        [(ngModel)]="p.pricing_rules.price_formula"
                        placeholder="例：includes(f.addons, 'room_card') ? price + 30 : price"
                      />
                    </label>
                    <label class="field-sm">
                      <span>最终保底公式 (W)</span>
                      <input
                        [(ngModel)]="p.pricing_rules.guarantee_formula"
                        placeholder="例：guarantee + num(f.kills) * 100"
                      />
                    </label>
                  </div>
                  <div class="sm" style="margin-top:6px">
                    可用变量：<code>price</code>（当前价）、<code>base_price</code>、<code>guarantee</code>（当前保底）、<code>f.字段键名</code>；
                    函数：<code>min()</code>、<code>max()</code>、<code>round()</code>、<code>clamp()</code>、<code>includes(数组, 值)</code>、<code>num()</code>，支持 <code>? :</code> 三元与 <code>&amp;&amp; ||</code>。
                  </div>
                </div>
              </div>

              <!-- 3. Live Test Sandbox -->
              <div class="dyn-builder">
                <div class="row" style="justify-content:space-between;margin-bottom:8px">
                  <div class="section-cap" style="margin:0">3. 实时试算沙箱（保存前测试显隐与服务端公式）</div>
                  <button type="button" class="btn sm pri" (click)="togglePreview(p)">
                    {{ previewPkgId() === p.id ? '收起试算' : '打开实时试算' }}
                  </button>
                </div>

                @if (previewPkgId() === p.id) {
                  <div class="preview-sandbox">
                    <div class="dyn-fields">
                      @for (f of visiblePreviewFields(p); track f.key) {
                        <div class="field">
                          <label>{{ f.label }} @if (f.required) { <span style="color:var(--no)">*</span> }</label>
                          @if (f.type === 'select') {
                            <select
                              [ngModel]="previewSelections()[f.key] ?? ''"
                              (ngModelChange)="updatePreviewSel(p, f.key, $event)"
                            >
                              @for (opt of visiblePreviewOptions(f); track opt.value) {
                                <option [value]="opt.value">{{ opt.label }}</option>
                              }
                            </select>
                          } @else if (f.type === 'checkbox') {
                            <div class="dyn-checks">
                              @for (opt of visiblePreviewOptions(f); track opt.value) {
                                <label
                                  class="dyn-check-card"
                                  [class.on]="isPreviewChecked(f.key, opt.value)"
                                >
                                  <input
                                    type="checkbox"
                                    [checked]="isPreviewChecked(f.key, opt.value)"
                                    (change)="togglePreviewCheck(p, f.key, opt.value)"
                                  />
                                  <span>{{ opt.label }}</span>
                                </label>
                              }
                            </div>
                          } @else if (f.type === 'number') {
                            <input
                              type="number"
                              [ngModel]="previewSelections()[f.key] ?? 0"
                              (ngModelChange)="updatePreviewSel(p, f.key, $event)"
                              style="width:120px"
                            />
                          } @else {
                            <input
                              type="text"
                              [placeholder]="f.placeholder || ''"
                              [ngModel]="previewSelections()[f.key] ?? ''"
                              (ngModelChange)="updatePreviewSel(p, f.key, $event)"
                            />
                          }
                        </div>
                      }
                    </div>

                    @if (previewQuote(); as q) {
                      <div class="quote-box">
                        <div class="row" style="justify-content:space-between;margin-bottom:4px">
                          <span class="sm" style="font-weight:700">服务端试算结果</span>
                          <span class="chip g num">保底 {{ q.final_guarantee_w }}W</span>
                        </div>
                        @for (b of q.breakdown; track $index) {
                          <div class="quote-row num">
                            <span>{{ b.label }}</span>
                            <span>
                              @if (b.price_delta !== 0) {
                                {{ b.price_delta > 0 ? '¥' + b.price_delta : '-¥' + (-b.price_delta) }}
                              }
                              @if (b.guarantee_delta_w !== 0 && b.price_delta === 0) {
                                保底 {{ b.guarantee_delta_w > 0 ? '+' : '' }}{{ b.guarantee_delta_w }}W
                              }
                            </span>
                          </div>
                        }
                        <div class="quote-total num">
                          <span>最终单价</span>
                          <b>{{ priceText(q.price_display) }}</b>
                        </div>
                        @if (q.formula_error) {
                          <div class="alert-box error" style="margin-top:8px">{{ q.formula_error }}</div>
                        }
                        @if (q.errors.length) {
                          <div class="alert-box error" style="margin-top:8px">{{ q.errors.join('；') }}</div>
                        }
                      </div>
                    }
                  </div>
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
  readonly openOptCondKey = signal<string>('');

  // Live preview sandbox state
  readonly previewPkgId = signal<number | null>(null);
  readonly previewSelections = signal<Record<string, unknown>>({});
  readonly previewQuote = signal<QuoteResponse | null>(null);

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
              pricing_rules: JSON.parse(
                JSON.stringify(
                  p.pricing_rules || { rules: [], price_formula: '', guarantee_formula: '' }
                )
              ),
            }))
        );
      },
      { allowSignalWrites: true }
    );
  }

  toggleExpand(id: number): void {
    this.expandedId.update((cur) => (cur === id ? null : id));
    if (this.previewPkgId() !== id) this.previewPkgId.set(null);
  }

  otherFields(p: PackageDraft, excludeKey: string): DynamicField[] {
    return p.options_schema.filter((f) => f.key && f.key !== excludeKey);
  }

  toggleOptCond(pkgId: number, fi: number, oi: number): void {
    const key = `${pkgId}:${fi}:${oi}`;
    this.openOptCondKey.update((cur) => (cur === key ? '' : key));
  }

  isOptCondOpen(pkgId: number, fi: number, oi: number): boolean {
    return this.openOptCondKey() === `${pkgId}:${fi}:${oi}`;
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

  moveField(p: PackageDraft, idx: number, dir: -1 | 1): void {
    const target = idx + dir;
    if (target < 0 || target >= p.options_schema.length) return;
    const item = p.options_schema.splice(idx, 1)[0];
    p.options_schema.splice(target, 0, item);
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

  addPricingRule(p: PackageDraft): void {
    const rule: ConditionalPricingRule = {
      label: `联动规则 ${p.pricing_rules.rules.length + 1}`,
      when: { mode: 'all', rules: [] },
      price_op: 'add',
      price_value: '0',
      guarantee_op: 'none',
      guarantee_value: '0',
    };
    p.pricing_rules.rules.push(rule);
  }

  removePricingRule(p: PackageDraft, idx: number): void {
    p.pricing_rules.rules.splice(idx, 1);
  }

  // === Live Preview Sandbox ===
  togglePreview(p: PackageDraft): void {
    if (this.previewPkgId() === p.id) {
      this.previewPkgId.set(null);
      return;
    }
    const init: Record<string, unknown> = {};
    for (const f of p.options_schema) {
      if (f.type === 'select') init[f.key] = f.options?.[0]?.value || '';
      else if (f.type === 'checkbox') init[f.key] = [];
      else if (f.type === 'number') init[f.key] = f.min ?? 0;
      else init[f.key] = '';
    }
    this.previewSelections.set(init);
    this.previewPkgId.set(p.id);
    this.runPreviewQuote(p, init);
  }

  visiblePreviewFields(p: PackageDraft): DynamicField[] {
    const sel = this.previewSelections();
    return p.options_schema.filter((f) => evaluateConditionGroup(f.visible_if, f.show_when, sel));
  }

  visiblePreviewOptions(f: DynamicField): DynamicFieldOption[] {
    const sel = this.previewSelections();
    return (f.options || []).filter((o) => evaluateConditionGroup(o.visible_if, undefined, sel));
  }

  isPreviewChecked(key: string, val: string): boolean {
    const cur = this.previewSelections()[key];
    return Array.isArray(cur) && cur.includes(val);
  }

  updatePreviewSel(p: PackageDraft, key: string, val: unknown): void {
    const next = { ...this.previewSelections(), [key]: val };
    this.previewSelections.set(next);
    this.runPreviewQuote(p, next);
  }

  togglePreviewCheck(p: PackageDraft, key: string, val: string): void {
    const cur = this.previewSelections()[key];
    const arr = Array.isArray(cur) ? [...cur] : [];
    const idx = arr.indexOf(val);
    if (idx >= 0) arr.splice(idx, 1);
    else arr.push(val);
    this.updatePreviewSel(p, key, arr);
  }

  async runPreviewQuote(p: PackageDraft, sel: Record<string, unknown>): Promise<void> {
    try {
      const res = await this.api.post<QuoteResponse>('/api/quote', {
        draft_package: {
          price: p.price,
          base_guarantee_w: p.base_guarantee_w,
          bomb_add_w: p.bomb_add_w,
          options_schema: p.options_schema,
          pricing_rules: p.pricing_rules,
        },
        selections: sel,
      });
      this.previewQuote.set(res);
    } catch (e) {
      this.toast.error((e as Error).message);
    }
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
        pricing_rules: { rules: [], price_formula: '', guarantee_formula: '' },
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
      message:
        '将使用新版 9 个单子（含动态选项与 +10 元价格）替换当前套餐列表，历史订单快照不受影响。确定继续吗？',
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
