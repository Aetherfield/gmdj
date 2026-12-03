import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { QuoteResponse, RenderedField } from '../../core/models';
import { ApiService } from '../../core/services/api.service';
import { AppStoreService } from '../../core/services/app-store.service';
import { DialogService } from '../../core/services/dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { formatPrice, parseRuleLines } from '../../core/utils/format';

@Component({
  selector: 'app-package-detail',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="pg narrow">
      <a class="bk" routerLink="/orders">‹ 返回</a>
      @if (pkg(); as o) {
        <div class="cv big" [class]="'c' + (index() % 4)" [style.background-image]="coverBg()">
          @if (o.tag) {
            <span>{{ o.tag }}</span>
          }
          <b>{{ o.title }}</b>
        </div>

        <div class="box">
          <div class="row" style="justify-content:space-between;align-items:baseline">
            <div class="pp">
              <em style="font-size:26px">{{ displayPrice() }}</em>
              @if (o.old) {
                <s>{{ oldPriceText() }}</s>
              }
            </div>
            @if (displayGuarantee() > 0) {
              <span class="chip g num">保底 {{ displayGuarantee() }}W</span>
            }
          </div>
          <div class="sm" style="margin-top:4px">{{ o.desc }}</div>
        </div>

        <!-- Server-Script Driven Dynamic Form -->
        @if (hasScript() || visibleFields().length) {
          <div class="box dyn-box">
            <div class="row" style="justify-content:space-between;margin-bottom:10px">
              <h3 style="margin:0">选择单子配置</h3>
              @if (quoting()) {
                <span class="sm">计算中…</span>
              }
            </div>

            <div class="dyn-fields">
              @for (f of visibleFields(); track f.key) {
                @if (f.type === 'notice') {
                  <div class="notice-banner" [class.warn]="f.tone === 'warn'">
                    {{ f.label }}
                  </div>
                } @else {
                  <div class="field">
                    <label>
                      {{ f.label }}
                      @if (f.required) {
                        <span style="color:var(--no)">*</span>
                      }
                    </label>

                    @if (f.type === 'select') {
                      <select
                        [ngModel]="getStringVal(f.key)"
                        (ngModelChange)="setSelection(f.key, $event)"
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
                            [class.on]="isChecked(f.key, opt.value)"
                          >
                            <input
                              type="checkbox"
                              [checked]="isChecked(f.key, opt.value)"
                              (change)="toggleCheckbox(f.key, opt.value)"
                            />
                            <span>{{ opt.label }}</span>
                          </label>
                        }
                      </div>
                    } @else if (f.type === 'number') {
                      <div class="row">
                        <input
                          type="number"
                          [min]="f.min ?? 0"
                          [max]="f.max ?? 999"
                          [ngModel]="getNumberVal(f.key)"
                          (ngModelChange)="setSelection(f.key, $event)"
                          style="width:120px"
                        />
                        @if (f.unit) {
                          <span class="sm">{{ f.unit }}</span>
                        }
                      </div>
                    } @else {
                      <input
                        type="text"
                        [placeholder]="f.placeholder || '请输入' + f.label"
                        [ngModel]="getStringVal(f.key)"
                        (ngModelChange)="setSelection(f.key, $event)"
                      />
                    }
                  </div>
                }
              }
            </div>

            @if (quote(); as q) {
              @if (q.hints?.length) {
                <div class="notice-banner" style="margin-top:10px">
                  @for (h of q.hints; track $index) {
                    <div>{{ h }}</div>
                  }
                </div>
              }

              <div class="quote-box">
                <div class="sm" style="font-weight:700;margin-bottom:6px">服务端实时算价明细</div>
                @for (item of q.breakdown; track $index) {
                  <div class="quote-row num">
                    <span>{{ item.label }}</span>
                    <span>
                      @if (item.price_delta !== 0) {
                        {{ item.price_delta > 0 ? '¥' + item.price_delta : '-¥' + (-item.price_delta) }}
                      }
                      @if (item.guarantee_delta_w !== 0 && item.price_delta === 0) {
                        保底 {{ item.guarantee_delta_w > 0 ? '+' : '' }}{{ item.guarantee_delta_w }}W
                      }
                    </span>
                  </div>
                }
                <div class="quote-total num">
                  <span>合计单价</span>
                  <b>{{ formatPriceFn(q.price_display) }}</b>
                </div>
                @if (q.errors.length) {
                  <div class="alert-box error" style="margin-top:8px">
                    {{ q.errors.join('；') }}
                  </div>
                }
              </div>
            }
          </div>
        }

        <div class="box rl">
          <h3>套餐规则</h3>
          @for (line of ruleLines(); track $index) {
            @if (line.kind === 'heading') {
              <p class="rh">{{ line.text }}</p>
            } @else if (line.kind === 'bullet') {
              <p class="rb">{{ line.text }}</p>
            } @else if (line.kind === 'kv') {
              <p><b>{{ line.key }}</b>{{ line.text }}</p>
            } @else {
              <p>{{ line.text }}</p>
            }
          } @empty {
            <div class="sm">暂无</div>
          }
        </div>

        <div class="box sm">
          本站不支持在线支付。点下面按钮生成订单号（服务端将自动锁定所选配置与单价），然后加客服微信报单号完成线下付款。
        </div>

        <div class="dock">
          <button
            type="button"
            class="btn pri"
            [disabled]="o.status !== 'on'"
            (click)="openOrderDialog()"
          >
            {{ o.status === 'on' ? '立即下单（' + displayPrice() + '）' : '暂不接' }}
          </button>
        </div>
      } @else {
        <div class="empty">套餐不存在或正在加载…</div>
      }
    </div>
  `,
})
export class PackageDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly store = inject(AppStoreService);
  private readonly dialog = inject(DialogService);
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly index = toSignal(
    this.route.paramMap.pipe(map((p) => parseInt(p.get('index') || '-1', 10))),
    { initialValue: -1 }
  );

  readonly pkg = computed(() => {
    const i = this.index();
    const list = this.store.packages();
    return i >= 0 && i < list.length ? list[i] : null;
  });

  readonly hasScript = computed(() =>
    Boolean(this.pkg()?.script_once?.trim() || this.pkg()?.script_changed?.trim())
  );

  readonly selections = signal<Record<string, unknown>>({});
  readonly quote = signal<QuoteResponse | null>(null);
  readonly quoting = signal(false);

  private quoteTimer?: ReturnType<typeof setTimeout>;
  private lastPkgId: number | null = null;

  readonly visibleFields = computed<RenderedField[]>(() =>
    (this.quote()?.fields || []).filter((f) => f.visible)
  );

  readonly coverBg = computed(() => {
    const img = this.pkg()?.img;
    return img
      ? `linear-gradient(180deg,rgba(0,0,0,.05) 40%,rgba(0,0,0,.65)),url('${img}')`
      : null;
  });

  readonly displayPrice = computed(() => {
    const q = this.quote();
    if (q) return formatPrice(q.price_display);
    return formatPrice(this.pkg()?.price);
  });

  readonly displayGuarantee = computed(() => {
    const q = this.quote();
    if (q) return q.final_guarantee_w;
    return Number(this.pkg()?.base_guarantee_w) || 0;
  });

  readonly oldPriceText = computed(() => formatPrice(this.pkg()?.old));
  readonly ruleLines = computed(() => parseRuleLines(this.pkg()?.rules));

  constructor() {
    effect(
      () => {
        const o = this.pkg();
        if (!o?.id || o.id === this.lastPkgId) return;
        this.lastPkgId = o.id;
        this.selections.set({});
        this.quote.set(null);
        this.requestQuote(o.id, {});
      },
      { allowSignalWrites: true }
    );
  }

  getStringVal(key: string): string {
    return String(this.selections()[key] ?? '');
  }

  getNumberVal(key: string): number {
    return Number(this.selections()[key] ?? 0);
  }

  isChecked(key: string, val: string): boolean {
    const cur = this.selections()[key];
    return Array.isArray(cur) && cur.includes(val);
  }

  setSelection(key: string, val: unknown): void {
    const next = { ...this.selections(), [key]: val };
    this.selections.set(next);
    this.scheduleQuote(next);
  }

  toggleCheckbox(key: string, val: string): void {
    const cur = this.selections()[key];
    const arr = Array.isArray(cur) ? [...cur] : [];
    const idx = arr.indexOf(val);
    if (idx >= 0) arr.splice(idx, 1);
    else arr.push(val);
    this.setSelection(key, arr);
  }

  private scheduleQuote(sel: Record<string, unknown>): void {
    const pkgId = this.pkg()?.id;
    if (!pkgId) return;
    if (this.quoteTimer) clearTimeout(this.quoteTimer);
    this.quoteTimer = setTimeout(() => this.requestQuote(pkgId, sel), 120);
  }

  private async requestQuote(pkgId: number, sel: Record<string, unknown>): Promise<void> {
    this.quoting.set(true);
    try {
      const res = await this.api.post<QuoteResponse>('/api/quote', {
        package_id: pkgId,
        selections: sel,
      });
      this.quote.set(res);
      if (res.normalized_selections) {
        this.selections.set({ ...sel, ...res.normalized_selections });
      }
    } catch {
      // Offline fallback
    } finally {
      this.quoting.set(false);
    }
  }

  openOrderDialog(): void {
    const o = this.pkg();
    if (!o) return;
    const q = this.quote();
    if (q && !q.ok && q.errors.length) {
      this.toast.error(q.errors[0]);
      return;
    }
    const priceLabel = this.displayPrice();
    const summaryLine = q?.summary_text ? `\n已选配置：${q.summary_text}` : '';
    this.dialog.openContact(
      '下单 / 联系客服',
      `${o.title}\n单价：${priceLabel}${summaryLine}\n本站不支持在线支付，可先生成站内订单号再加客服微信报单号。`,
      true,
      o,
      this.selections(),
      q?.summary_text || ''
    );
  }

  formatPriceFn = formatPrice;
}
