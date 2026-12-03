import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { DynamicField, DynamicFieldOption, QuoteResponse } from '../../core/models';
import { ApiService } from '../../core/services/api.service';
import { AppStoreService } from '../../core/services/app-store.service';
import { DialogService } from '../../core/services/dialog.service';
import { ToastService } from '../../core/services/toast.service';
import { evaluateConditionGroup } from '../../core/utils/conditions';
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

        <!-- Dynamic Options Configurator -->
        @if (schema().length) {
          <div class="box dyn-box">
            <h3>选择单子配置</h3>
            <div class="dyn-fields">
              @for (f of visibleFields(); track f.key) {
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
                      @for (opt of visibleOptionsFor(f); track opt.value) {
                        <option [value]="opt.value">
                          {{ opt.label }}{{ optionPriceHint(opt) }}
                        </option>
                      }
                    </select>
                  } @else if (f.type === 'checkbox') {
                    <div class="dyn-checks">
                      @for (opt of visibleOptionsFor(f); track opt.value) {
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
                          @if (opt.price_delta) {
                            <b class="dyn-delta num">
                              {{ opt.price_delta > 0 ? '+¥' + opt.price_delta : '-¥' + (-opt.price_delta) }}
                            </b>
                          }
                          @if (opt.guarantee_delta_w) {
                            <span class="sm num">
                              ({{ opt.guarantee_delta_w > 0 ? '+' : '' }}{{ opt.guarantee_delta_w }}W)
                            </span>
                          }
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
                      @if (f.price_per_unit) {
                        <span class="sm num">（{{ f.price_per_unit > 0 ? '+¥' : '-¥' }}{{ f.price_per_unit }} / {{ f.unit || '单位' }}）</span>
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
            </div>

            <!-- Live Server Quote Breakdown -->
            @if (quote(); as q) {
              <div class="quote-box">
                <div class="row" style="justify-content:space-between;margin-bottom:6px">
                  <span class="sm" style="font-weight:700">服务端实时算价明细</span>
                  @if (quoting()) {
                    <span class="sm">计算中…</span>
                  }
                </div>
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

  readonly schema = computed<DynamicField[]>(() => this.pkg()?.options_schema || []);
  readonly selections = signal<Record<string, unknown>>({});
  readonly quote = signal<QuoteResponse | null>(null);
  readonly quoting = signal(false);

  private quoteTimer?: ReturnType<typeof setTimeout>;

  readonly visibleFields = computed(() => {
    const sel = this.selections();
    return this.schema().filter((f) => evaluateConditionGroup(f.visible_if, f.show_when, sel));
  });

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
        if (!o) return;
        const init: Record<string, unknown> = {};
        for (const f of o.options_schema || []) {
          if (f.type === 'select') {
            init[f.key] =
              f.default_value !== undefined ? String(f.default_value) : f.options?.[0]?.value || '';
          } else if (f.type === 'checkbox') {
            init[f.key] = Array.isArray(f.default_value) ? [...f.default_value] : [];
          } else if (f.type === 'number') {
            init[f.key] = f.default_value !== undefined ? Number(f.default_value) : f.min ?? 0;
          } else {
            init[f.key] = f.default_value !== undefined ? String(f.default_value) : '';
          }
        }
        this.selections.set(init);
        this.requestQuote(o.id, init);
      },
      { allowSignalWrites: true }
    );
  }

  visibleOptionsFor(f: DynamicField): DynamicFieldOption[] {
    const sel = this.selections();
    return (f.options || []).filter((o) => evaluateConditionGroup(o.visible_if, undefined, sel));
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
    const next: Record<string, unknown> = { ...this.selections(), [key]: val };
    // Auto-fallback select fields whose currently chosen option became hidden
    for (const f of this.schema()) {
      if (f.type === 'select') {
        const visOpts = (f.options || []).filter((o) =>
          evaluateConditionGroup(o.visible_if, undefined, next)
        );
        if (visOpts.length && !visOpts.some((o) => o.value === String(next[f.key] ?? ''))) {
          next[f.key] = visOpts[0].value;
        }
      }
    }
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
    this.quoteTimer = setTimeout(() => this.requestQuote(pkgId, sel), 140);
  }

  private async requestQuote(pkgId: number | undefined, sel: Record<string, unknown>): Promise<void> {
    if (!pkgId) return;
    this.quoting.set(true);
    try {
      const res = await this.api.post<QuoteResponse>('/api/quote', {
        package_id: pkgId,
        selections: sel,
      });
      this.quote.set(res);
    } catch {
      // Offline fallback
    } finally {
      this.quoting.set(false);
    }
  }

  optionPriceHint(opt: { price_override?: number | null; price_delta?: number | null }): string {
    if (opt.price_override != null) return `（¥${opt.price_override}）`;
    if (opt.price_delta) return opt.price_delta > 0 ? `（+¥${opt.price_delta}）` : `（-¥${-opt.price_delta}）`;
    return '';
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
