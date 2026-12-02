import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageItem } from '../../core/models';
import { ApiService } from '../../core/services/api.service';
import { AppStoreService } from '../../core/services/app-store.service';
import { formatDateTime } from '../../core/utils/format';

@Component({
  selector: 'app-inbox',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="pg">
      <a class="bk" routerLink="/me">‹ 返回我的</a>
      <div class="row" style="justify-content:space-between">
        <h2 style="margin:6px 0">站内信</h2>
        <button type="button" class="btn sm" (click)="markAllRead()">全部已读</button>
      </div>

      @if (!store.user() && !store.emergencyAuthed()) {
        <div class="empty">请先登录。</div>
      } @else {
        <div class="box">
          <h3>发站内信</h3>
          <div style="display:grid;gap:8px">
            @if (store.canManageOrders()) {
              <select [(ngModel)]="recipientRole">
                <option value="boss">发给全体老板</option>
                <option value="hitter">发给全体打手</option>
                <option value="cs">发给客服组</option>
              </select>
            } @else {
              <div class="sm">将发送给俱乐部客服组</div>
            }
            <input [(ngModel)]="title" placeholder="标题" />
            <textarea [(ngModel)]="body" placeholder="内容" style="min-height:70px"></textarea>
            <button type="button" class="btn pri" [disabled]="sending()" (click)="send()">
              {{ sending() ? '发送中…' : '发送' }}
            </button>
          </div>
        </div>

        @if (loading()) {
          <div class="empty">加载中…</div>
        } @else if (error()) {
          <div class="empty">{{ error() }}</div>
        } @else {
          @for (m of messages(); track m.id) {
            <div class="box">
              <div class="row" style="justify-content:space-between">
                <b>
                  {{ m.title }}
                  @if (!m.is_read) {
                    <span class="badge b-cs">未读</span>
                  }
                </b>
                <span class="sm">{{ fmtTime(m.created_at) }}</span>
              </div>
              <div class="sm">
                来自：{{ m.sender_name }}
                @if (m.order_code) {
                  <span> · 订单 {{ m.order_code }}</span>
                }
              </div>
              <p style="margin:6px 0 0;white-space:pre-wrap;font-size:14px">{{ m.body }}</p>
            </div>
          } @empty {
            <div class="empty">暂无站内信。</div>
          }
        }
      }
    </div>
  `,
})
export class InboxComponent implements OnInit {
  readonly store = inject(AppStoreService);
  private readonly api = inject(ApiService);

  readonly messages = signal<MessageItem[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly sending = signal(false);

  recipientRole = 'boss';
  title = '';
  body = '';

  ngOnInit(): void {
    this.loadMessages();
  }

  async loadMessages(): Promise<void> {
    if (!this.store.user() && !this.store.emergencyAuthed()) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const data = await this.api.get<{ messages: MessageItem[] }>('/api/messages');
      this.messages.set(data.messages || []);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }

  async send(): Promise<void> {
    this.sending.set(true);
    try {
      await this.api.post('/api/messages', {
        recipient_role: this.store.canManageOrders() ? this.recipientRole : 'cs',
        title: this.title.trim(),
        body: this.body.trim(),
      });
      this.title = '';
      this.body = '';
      await this.loadMessages();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      this.sending.set(false);
    }
  }

  async markAllRead(): Promise<void> {
    try {
      await this.api.patch('/api/messages', { all: true });
      this.store.clearUnread();
      await this.loadMessages();
    } catch (e) {
      alert((e as Error).message);
    }
  }

  fmtTime = formatDateTime;
}
