import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { QuoteResponse, RenderedField } from '../../core/models';
import { ApiService } from '../../core/services/api.service';
import { AppStoreService } from '../../core/services/app-store.service';
import { DialogService } from '../../core/services/dialog.service';
import { ImageUploadService } from '../../core/services/image-upload.service';
import { ToastService } from '../../core/services/toast.service';
import { formatPrice } from '../../core/utils/format';
import { ScriptEditorComponent } from '../../shared/components/script-editor.component';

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
  script_once: string;
  script_changed: string;
}

@Component({
  selector: 'app-admin-packages',
  standalone: true,
  imports: [FormsModule, ScriptEditorComponent],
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
                @if (p.script_once.trim() || p.script_changed.trim()) {
                  <span class="chip p">脚本驱动</span>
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

              <!-- Basic Info -->
              <div class="form-grid">
                <label class="field-sm"><span>套餐名称</span><input [(ngModel)]="p.title" /></label>
                <label class="field-sm"><span>分类标签</span><input [(ngModel)]="p.tag" placeholder="如：保底单 / 赌红单 / 特色小单" /></label>
                <label class="field-sm"><span>展示起价</span><input [(ngModel)]="p.price" placeholder="数字或面议" /></label>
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

              <!-- Unified Split Code Box: once + changed -->
              <div class="dyn-builder">
                <div class="row" style="justify-content:space-between;margin-bottom:8px">
                  <div class="section-cap" style="margin:0">动态单子脚本（服务端安全执行 · 免费版零依赖）</div>
                  <div class="row" style="gap:6px">
                    <button type="button" class="btn sm" (click)="showDocs.set(!showDocs())">
                      {{ showDocs() ? '隐藏语法速查' : '语法速查' }}
                    </button>
                    <button type="button" class="btn sm pri" (click)="runPreview(p)">
                      {{ previewPkgId() === p.id ? '刷新试算' : '实时试算' }}
                    </button>
                  </div>
                </div>

                @if (showDocs()) {
                  <div class="script-docs">
                    <div><b>once（首次渲染 / 字段注册）：</b><code>select(key, label, options, def)</code> · <code>checkbox(key, label, options)</code> · <code>text(key, label, &#123;placeholder, required, visible&#125;)</code> · <code>number(key, label, &#123;min, max, unit&#125;)</code> · <code>notice(key, text, &#123;tone: "warn"&#125;)</code></div>
                    <div><b>changed（动态变化 / 显隐 / 算价）：</b><code>val(key)</code> · <code>num(key)</code> · <code>has(key, opt)</code> · <code>show(key)</code> · <code>hide(key)</code> · <code>setVisible(key, bool)</code> · <code>setRequired(key, bool)</code> · <code>setOptions(key, opts)</code> · <code>setPrice(n, label)</code> · <code>addPrice(n, label)</code> · <code>setGuarantee(w)</code> · <code>addGuarantee(w, label)</code> · <code>error(msg)</code> · <code>hint(msg)</code></div>
                    <div><b>打手动态筛选：</b><code>filterHitters(&#123; plat, dep, asm, kdN_min/kdC_min/kdT_min, evac_min, loss_min, ops_contains, name_contains/name_eq, title_contains &#125;)</code> · <code>addHitterRule(field, op, val)</code>（op 支持 <code>== != contains not_contains starts_with in &gt;= &lt;=</code>）· <code>setHitterLimit(0~2)</code> · <code>showHitters(bool)</code></div>
                    <div>支持 <code>let</code>、<code>if / else if / else</code>、<code>for (let x of arr)</code>、三元 <code>? :</code> 与 <code>min/max/round/clamp/len</code>。</div>
                  </div>
                }

                <div class="code-box">
                  <div class="code-pane">
                    <div class="code-head">
                      <span class="code-badge once">once</span>
                      <span>首次渲染：注册表单字段、默认选项与初始可见性</span>
                    </div>
                    <app-script-editor
                      mode="once"
                      [value]="p.script_once"
                      (valueChange)="p.script_once = $event"
                      placeholder='select("mode", "模式", ["机密", "绝密"], "机密")'
                    />
                  </div>

                  <div class="code-pane">
                    <div class="code-head">
                      <span class="code-badge changed">changed</span>
                      <span>动态响应：根据选择控制 show / hide / setOptions / setPrice / addPrice / error</span>
                    </div>
                    <app-script-editor
                      mode="changed"
                      [value]="p.script_changed"
                      [knownFields]="extractFieldKeys(p.script_once)"
                      (valueChange)="p.script_changed = $event"
                      placeholder='if (val("mode") == "绝密") { setPrice(40, "绝密") } else { setPrice(30, "机密") }'
                    />
                  </div>
                </div>

                <!-- Live Preview Sandbox -->
                @if (previewPkgId() === p.id && previewQuote(); as q) {
                  <div class="preview-sandbox" style="margin-top:12px">
                    <div class="row" style="justify-content:space-between;margin-bottom:8px">
                      <span class="sm" style="font-weight:700">实时试算沙箱（服务端真实运行结果）</span>
                      <button type="button" class="btn sm" (click)="previewPkgId.set(null)">收起</button>
                    </div>

                    @if (q.script_error) {
                      <div class="alert-box error" style="margin-bottom:10px">
                        脚本报错：{{ q.script_error }}
                      </div>
                    }

                    <div class="dyn-fields">
                      @for (f of visiblePreviewFields(q); track f.key) {
                        @if (f.type === 'notice') {
                          <div class="notice-banner" [class.warn]="f.tone === 'warn'">{{ f.label }}</div>
                        } @else {
                          <div class="field">
                            <label>{{ f.label }} @if (f.required) { <span style="color:var(--no)">*</span> }</label>
                            @if (f.type === 'select') {
                              <select
                                [ngModel]="previewSelections()[f.key] ?? ''"
                                (ngModelChange)="updatePreviewSel(p, f.key, $event)"
                              >
                                @for (opt of f.options || []; track opt.value) {
                                  <option [value]="opt.value">{{ opt.label }}</option>
                                }
                              </select>
                            } @else if (f.type === 'checkbox') {
                              <div class="dyn-checks">
                                @for (opt of f.options || []; track opt.value) {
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
                              <div class="row">
                                <input
                                  type="number"
                                  [ngModel]="previewSelections()[f.key] ?? 0"
                                  (ngModelChange)="updatePreviewSel(p, f.key, $event)"
                                  style="width:120px"
                                />
                                @if (f.unit) {
                                  <span class="sm">{{ f.unit }}</span>
                                }
                              </div>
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
                      }
                    </div>

                    <div class="quote-box">
                      <div class="row" style="justify-content:space-between;margin-bottom:4px">
                        <span class="sm" style="font-weight:700">报价明细</span>
                        <div class="row" style="gap:6px">
                          @if (q.allowed_hitter_ids !== null && q.allowed_hitter_ids !== undefined) {
                            <span class="chip p num">可选打手 {{ q.matched_hitter_count ?? q.allowed_hitter_ids.length }}/{{ q.total_hitter_count ?? '' }}</span>
                          }
                          <span class="chip g num">保底 {{ q.final_guarantee_w }}W</span>
                        </div>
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
                      @if (q.errors.length) {
                        <div class="alert-box error" style="margin-top:8px">{{ q.errors.join('；') }}</div>
                      }
                    </div>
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
  readonly showDocs = signal(false);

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
              script_once: p.script_once || '',
              script_changed: p.script_changed || '',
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

  visiblePreviewFields(q: QuoteResponse): RenderedField[] {
    return (q.fields || []).filter((f) => f.visible);
  }

  isPreviewChecked(key: string, val: string): boolean {
    const cur = this.previewSelections()[key];
    return Array.isArray(cur) && cur.includes(val);
  }

  async runPreview(p: PackageDraft, selOverride?: Record<string, unknown>): Promise<void> {
    const sel = selOverride ?? (this.previewPkgId() === p.id ? this.previewSelections() : {});
    this.previewPkgId.set(p.id);
    try {
      const res = await this.api.post<QuoteResponse>('/api/quote', {
        draft_package: {
          price: p.price,
          base_guarantee_w: p.base_guarantee_w,
          bomb_add_w: p.bomb_add_w,
          script_once: p.script_once,
          script_changed: p.script_changed,
        },
        selections: sel,
      });
      this.previewQuote.set(res);
      if (res.normalized_selections) {
        this.previewSelections.set({ ...sel, ...res.normalized_selections });
      }
    } catch (e) {
      this.toast.error((e as Error).message);
    }
  }

  updatePreviewSel(p: PackageDraft, key: string, val: unknown): void {
    const next = { ...this.previewSelections(), [key]: val };
    this.previewSelections.set(next);
    this.runPreview(p, next);
  }

  togglePreviewCheck(p: PackageDraft, key: string, val: string): void {
    const cur = this.previewSelections()[key];
    const arr = Array.isArray(cur) ? [...cur] : [];
    const idx = arr.indexOf(val);
    if (idx >= 0) arr.splice(idx, 1);
    else arr.push(val);
    this.updatePreviewSel(p, key, arr);
  }

  async addPackage(): Promise<void> {
    this.creating.set(true);
    try {
      const res = await this.api.post<{ id: number }>('/api/packages', {
        title: '新套餐',
        price: '30',
        status: 'on',
        script_once: `select("mode", "模式", [\n  { value: "normal", label: "普通" },\n  { value: "pro", label: "进阶" }\n], "normal")`,
        script_changed: `if (val("mode") == "pro") {\n  setPrice(50, "进阶")\n} else {\n  setPrice(30, "普通")\n}`,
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
      title: '同步新版 +10 元脚本价目表',
      message: '将使用新版 9 个单子（均含 once / changed 脚本）替换当前套餐列表，历史订单快照不受影响。确定继续吗？',
      confirmText: '确认同步',
      danger: true,
    });
    if (!ok) return;
    this.resetting.set(true);
    try {
      await this.api.post('/api/packages', { action: 'reset_catalog_v2' });
      await this.store.bootstrap();
      this.expandedId.set(null);
      this.toast.success('已同步新版 +10 元脚本价目表');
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

  extractFieldKeys(onceSrc: string): string[] {
    const keys = new Set<string>();
    const re = /(?:select|checkbox|text|number|notice)\(\s*["']([^"']+)["']/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(onceSrc || '')) !== null) {
      keys.add(m[1]);
    }
    return [...keys];
  }

  priceText = formatPrice;
}
