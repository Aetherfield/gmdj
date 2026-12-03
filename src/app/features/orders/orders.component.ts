import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Order, OrderEvent, OrderStatus, PayStatus } from '../../core/models';
import { ApiService } from '../../core/services/api.service';
import { AppStoreService } from '../../core/services/app-store.service';
import { ClipboardService } from '../../core/services/clipboard.service';
import { DialogService } from '../../core/services/dialog.service';
import { ToastService } from '../../core/services/toast.service';
import {
  ORDER_STATUS_LABELS,
  PAY_STATUS_LABELS,
  formatDateTime,
  formatPrice,
  normalizeBilibiliUrl,
} from '../../core/utils/format';

interface OrderEditState {
  status: OrderStatus;
  payment_status: PayStatus;
  hitter_member_id: string;
}

interface EventDraftState {
  event_type: string;
  delta_extracted_w: string;
  summary: string;
  bv: string;
}

@Component({
  selector: 'app-orders',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="pg">
      <a class="bk" routerLink="/me">‹ 返回我的</a>
      <div class="row" style="justify-content:space-between">
        <h2 style="margin:6px 0">订单管理</h2>
        <button type="button" class="btn sm" (click)="loadOrders()">刷新</button>
      </div>

      @if (!store.user() && !store.emergencyAuthed()) {
        <div class="empty">请先在「我的」登录账号。</div>
      } @else if (loading()) {
        <div class="empty">加载中…</div>
      } @else if (error()) {
        <div class="empty">{{ error() }}</div>
      } @else if (!orders().length) {
        <div class="empty">暂无订单记录。</div>
      } @else {
        @for (o of orders(); track o.id) {
          <div class="ord-card">
            <div class="row" style="justify-content:space-between">
              <b>{{ o.order_code }} · {{ o.package_title_snap }}</b>
              <button type="button" class="btn sm cp" (click)="copyCode(o.order_code)">
                {{ copiedCode() === o.order_code ? '已复制' : '复制单号' }}
              </button>
            </div>

            <div class="sm" style="margin-top:4px">
              状态：<b>{{ orderStatusLabel(o.status) }}</b> · 付款：<b>{{ payStatusLabel(o.payment_status) }}</b> · 金额：{{ priceText(o.price_snap) }}
            </div>
            @if (o.options_summary) {
              <div class="sm" style="margin-top:3px;color:var(--ac)">
                已选配置：{{ o.options_summary }}
              </div>
            }

            <div class="sm num">
              基础保底 {{ o.base_guarantee_w }}W · 炸单 {{ o.bomb_count }} 次（+{{ o.bomb_add_w }}W/次）→
              <b>当前保底 {{ o.current_guarantee_w }}W</b> · 已带出 <b>{{ o.extracted_w }}W</b>
            </div>

            <div class="sm">
              打手：{{ o.hitter_name_snap || '待派单' }}
              @if (o.boss_name) {
                <span> · 老板：{{ o.boss_name }}</span>
              }
            </div>

            @if (eventsFor(o.id).length) {
              <div class="ev-list">
                @for (ev of eventsFor(o.id); track ev.id) {
                  <div class="ev-item">
                    <span class="sm">{{ fmtTime(ev.created_at) }} [{{ ev.actor_name || ev.actor_role }}]</span>
                    {{ ev.summary }}
                    @if (ev.delta_extracted_w) {
                      <span> (+{{ ev.delta_extracted_w }}W)</span>
                    }
                    @if (ev.is_bomb) {
                      <b style="color:var(--no)"> [炸单]</b>
                    }
                    @if (bvUrl(ev.bilibili_url); as bv) {
                      <a [href]="bv" target="_blank" rel="noopener"> ▶ B站录像</a>
                    }
                    @if (ev.screenshot_url) {
                      <a href="javascript:void(0)" (click)="dialog.openLightbox(ev.screenshot_url!)"> [截图]</a>
                    }
                  </div>
                }
              </div>
            }

            @if (store.canManageOrders() && editStates[o.id]; as ed) {
              <div class="row" style="margin-top:10px">
                <select [(ngModel)]="ed.status">
                  @for (k of statusKeys; track k) {
                    <option [value]="k">{{ orderStatusLabel(k) }}</option>
                  }
                </select>
                <select [(ngModel)]="ed.payment_status">
                  @for (k of payKeys; track k) {
                    <option [value]="k">{{ payStatusLabel(k) }}</option>
                  }
                </select>
                <select [(ngModel)]="ed.hitter_member_id">
                  <option value="">未派单</option>
                  @for (m of store.members(); track m.db_id) {
                    <option [value]="m.db_id">{{ m.id }}</option>
                  }
                </select>
                <button type="button" class="btn sm pri" (click)="saveOrder(o.id)">更新订单</button>
              </div>
            }

            @if (store.canWriteOrderEvents() && eventDrafts[o.id]; as draft) {
              <div class="row" style="margin-top:8px">
                <select [(ngModel)]="draft.event_type">
                  <option value="run">对局带出</option>
                  <option value="bomb">炸单记录</option>
                  <option value="evidence">补传录像/截图</option>
                  <option value="note">备注</option>
                </select>
                <input
                  [(ngModel)]="draft.delta_extracted_w"
                  type="number"
                  step="0.1"
                  placeholder="带出(W)"
                  style="width:90px"
                />
                <input [(ngModel)]="draft.summary" placeholder="战绩/事件说明" style="flex:1" />
                <input [(ngModel)]="draft.bv" placeholder="B站 BV 号或链接（仅保留BV）" style="flex:1" />
                <button type="button" class="btn sm" (click)="addEvent(o.id)">记一笔</button>
              </div>
            }
          </div>
        }
      }
    </div>
  `,
})
export class OrdersComponent implements OnInit {
  readonly store = inject(AppStoreService);
  readonly dialog = inject(DialogService);
  private readonly api = inject(ApiService);
  private readonly clipboard = inject(ClipboardService);
  private readonly toast = inject(ToastService);

  readonly orders = signal<Order[]>([]);
  readonly events = signal<OrderEvent[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly copiedCode = signal('');

  readonly statusKeys = Object.keys(ORDER_STATUS_LABELS) as OrderStatus[];
  readonly payKeys = Object.keys(PAY_STATUS_LABELS) as PayStatus[];

  editStates: Record<number, OrderEditState> = {};
  eventDrafts: Record<number, EventDraftState> = {};

  ngOnInit(): void {
    this.loadOrders();
  }

  async loadOrders(): Promise<void> {
    if (!this.store.user() && !this.store.emergencyAuthed()) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const data = await this.api.get<{ orders: Order[]; events: OrderEvent[] }>('/api/orders');
      const list = data.orders || [];
      this.orders.set(list);
      this.events.set(data.events || []);
      this.editStates = {};
      this.eventDrafts = {};
      for (const o of list) {
        this.editStates[o.id] = {
          status: o.status,
          payment_status: o.payment_status,
          hitter_member_id: o.hitter_member_id ? String(o.hitter_member_id) : '',
        };
        this.eventDrafts[o.id] = {
          event_type: 'run',
          delta_extracted_w: '',
          summary: '',
          bv: '',
        };
      }
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }

  eventsFor(orderId: number): OrderEvent[] {
    return this.events().filter((e) => e.order_id === orderId);
  }

  async saveOrder(orderId: number): Promise<void> {
    const ed = this.editStates[orderId];
    if (!ed) return;
    try {
      await this.api.patch('/api/orders', {
        id: orderId,
        status: ed.status,
        payment_status: ed.payment_status,
        hitter_member_id: ed.hitter_member_id ? Number(ed.hitter_member_id) : null,
      });
      await this.loadOrders();
    } catch (e) {
      this.toast.error((e as Error).message);
    }
  }

  async addEvent(orderId: number): Promise<void> {
    const draft = this.eventDrafts[orderId];
    if (!draft) return;
    const rawBv = draft.bv.trim();
    const nv = normalizeBilibiliUrl(rawBv);
    if (rawBv && !nv) {
      this.toast.error('B站录像仅支持 BV 号或包含 BV 号的正式链接');
      return;
    }
    try {
      await this.api.patch('/api/orders', {
        id: orderId,
        event: {
          event_type: draft.event_type,
          delta_extracted_w: parseFloat(draft.delta_extracted_w) || 0,
          summary: draft.summary.trim(),
          bilibili_url: nv,
        },
      });
      await this.loadOrders();
    } catch (e) {
      this.toast.error((e as Error).message);
    }
  }

  async copyCode(code: string): Promise<void> {
    const ok = await this.clipboard.copy(code);
    if (ok) {
      this.copiedCode.set(code);
      setTimeout(() => {
        if (this.copiedCode() === code) this.copiedCode.set('');
      }, 1200);
    }
  }

  orderStatusLabel = (s: OrderStatus) => ORDER_STATUS_LABELS[s] || s;
  payStatusLabel = (s: PayStatus) => PAY_STATUS_LABELS[s] || s;
  priceText = formatPrice;
  fmtTime = formatDateTime;
  bvUrl = normalizeBilibiliUrl;
}
