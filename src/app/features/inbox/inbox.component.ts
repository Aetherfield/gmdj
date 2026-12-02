import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DirectoryUser, MessageParticipant, MessagePost, MessageThread, Role } from '../../core/models';
import { ApiService } from '../../core/services/api.service';
import { AppStoreService } from '../../core/services/app-store.service';
import { ToastService } from '../../core/services/toast.service';
import { ROLE_LABELS, formatDateTime } from '../../core/utils/format';

type InboxFilter = 'all' | 'unread' | 'group' | 'mine';

const GROUP_LABELS: Record<Role, string> = {
  superadmin: '超管组',
  cs: '客服组',
  hitter: '打手组',
  boss: '老板组',
};

@Component({
  selector: 'app-inbox',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="pg pm-pg">
      <div class="adm-header" style="margin-bottom:12px">
        <div>
          <a class="bk" routerLink="/me" style="margin-bottom:2px">‹ 返回我的</a>
          <h1>站内信</h1>
        </div>
        <div class="row">
          <button type="button" class="btn sm" (click)="markAllRead()">全部已读</button>
          <button type="button" class="btn pri sm" (click)="openCompose()">+ 新建站内信</button>
        </div>
      </div>

      <div class="pm-shell" [class.has-thread]="!!activeThread()">
        <!-- Left Pane: Thread List -->
        <aside class="pm-sidebar">
          <div class="sb" style="margin-bottom:10px">
            <input
              type="search"
              placeholder="搜索主题 / 参与者 / 内容"
              [ngModel]="search()"
              (ngModelChange)="search.set($event)"
            />
          </div>

          <div class="chips" style="margin-bottom:10px">
            <button type="button" [class.on]="filter() === 'all'" (click)="filter.set('all')">全部</button>
            <button type="button" [class.on]="filter() === 'unread'" (click)="filter.set('unread')">
              未读
              @if (totalUnread() > 0) {
                <span>({{ totalUnread() }})</span>
              }
            </button>
            <button type="button" [class.on]="filter() === 'group'" (click)="filter.set('group')">用户组</button>
            <button type="button" [class.on]="filter() === 'mine'" (click)="filter.set('mine')">我发起的</button>
          </div>

          @if (loadingList()) {
            <div class="empty">加载讨论串中…</div>
          } @else {
            <div class="pm-list">
              @for (t of filteredThreads(); track t.id) {
                <div
                  class="pm-item"
                  [class.active]="activeThread()?.id === t.id"
                  [class.unread]="t.unread_count > 0"
                  (click)="selectThread(t.id)"
                >
                  <div class="pm-item-top">
                    <b class="pm-item-title">
                      @if (t.unread_count > 0) {
                        <span class="pm-dot"></span>
                      }
                      {{ t.title }}
                    </b>
                    <span class="sm num">{{ fmtTime(t.last_post_at) }}</span>
                  </div>

                  <div class="pm-chips">
                    @if (t.order_code) {
                      <span class="pm-tag order">{{ t.order_code }}</span>
                    }
                    @if (t.status === 'closed') {
                      <span class="pm-tag closed">已关闭</span>
                    }
                    @for (p of t.participants.slice(0, 4); track $index) {
                      @if (p.role_group) {
                        <span class="pm-tag grp">{{ '@' + groupLabel(p.role_group) }}</span>
                      } @else if (p.display_name) {
                        <span class="pm-tag usr">{{ p.display_name }}</span>
                      }
                    }
                    @if (t.participants.length > 4) {
                      <span class="pm-tag usr">+{{ t.participants.length - 4 }}</span>
                    }
                  </div>

                  <div class="pm-snippet">
                    <span class="sm">
                      <b>{{ t.last_post_author || t.creator_name }}：</b>{{ t.last_post_body || '' }}
                    </span>
                    <span class="pm-count num">{{ t.post_count }} 条</span>
                  </div>
                </div>
              } @empty {
                <div class="empty">暂无符合条件的站内信。</div>
              }
            </div>
          }
        </aside>

        <!-- Right Pane: Discourse Thread Detail -->
        <section class="pm-main">
          @if (loadingThread()) {
            <div class="empty">正在打开讨论串…</div>
          } @else {
            @if (activeThread(); as th) {
            <div class="pm-thread-head">
              <div class="row" style="justify-content:space-between;align-items:flex-start">
                <div style="min-width:0">
                  <button type="button" class="bk pm-back" (click)="activeThread.set(null)">
                    ‹ 返回列表
                  </button>
                  <h2 style="margin:0;font-size:18px">
                    {{ th.title }}
                    @if (th.status === 'closed') {
                      <span class="chip n" style="vertical-align:2px">已关闭</span>
                    }
                  </h2>
                  @if (th.order_code) {
                    <div class="sm" style="margin-top:2px">关联订单：<b>{{ th.order_code }}</b></div>
                  }
                </div>
                @if (canManageThread(th)) {
                  <button type="button" class="btn sm" (click)="toggleThreadStatus(th)">
                    {{ th.status === 'closed' ? '重新开启' : '关闭主题' }}
                  </button>
                }
              </div>

              <!-- Participants Bar -->
              <div class="pm-part-bar">
                <span class="sm" style="font-weight:600">参与者：</span>
                @for (p of th.participants; track $index) {
                  @if (p.role_group) {
                    <span class="pm-tag grp">
                      {{ '@' + groupLabel(p.role_group) }}
                      @if (canManageThread(th)) {
                        <button
                          type="button"
                          class="tag-x"
                          title="移除用户组"
                          (click)="removeParticipant(th.id, null, p.role_group)"
                        >
                          ×
                        </button>
                      }
                    </span>
                  } @else if (p.user_id) {
                    <span class="pm-tag usr">
                      {{ p.display_name || ('#' + p.user_id) }}
                      @if (canManageThread(th) && p.user_id !== th.creator_user_id) {
                        <button
                          type="button"
                          class="tag-x"
                          title="移除成员"
                          (click)="removeParticipant(th.id, p.user_id, null)"
                        >
                          ×
                        </button>
                      }
                    </span>
                  }
                }
                <button type="button" class="btn sm" (click)="showInvite.set(!showInvite())">
                  + 邀请成员/组
                </button>
              </div>

              @if (showInvite()) {
                <div class="invite-box">
                  <div class="row" style="gap:6px;margin-bottom:8px">
                    <span class="sm">添加用户组：</span>
                    @for (g of allowedGroups(); track g) {
                      <button type="button" class="btn sm" (click)="inviteGroup(th.id, g)">
                        + {{ groupLabel(g) }}
                      </button>
                    }
                  </div>
                  <div class="row" style="gap:6px">
                    <select [(ngModel)]="inviteUserId" style="flex:1">
                      <option value="">选择要邀请的单个用户…</option>
                      @for (u of directoryUsers(); track u.id) {
                        <option [value]="'' + u.id">
                          {{ u.display_name }} ({{ roleLabel(u.role) }})
                        </option>
                      }
                    </select>
                    <button
                      type="button"
                      class="btn pri sm"
                      [disabled]="!inviteUserId"
                      (click)="inviteUser(th.id)"
                    >
                      邀请
                    </button>
                  </div>
                </div>
              }
            </div>

            <!-- Post Stream -->
            <div class="pm-posts">
              @for (post of posts(); track post.id; let floor = $index) {
                <article class="pm-post" [class.mine]="post.author_user_id === store.user()?.id">
                  <div class="av">{{ (post.author_name || '?').charAt(0).toUpperCase() }}</div>
                  <div class="pm-post-body">
                    <div class="pm-post-meta">
                      <b>{{ post.author_name }}</b>
                      @if (post.author_role) {
                        <span class="badge" [class]="'b-' + post.author_role">
                          {{ roleLabel(post.author_role) }}
                        </span>
                      }
                      <span class="sm num" style="margin-left:auto">
                        #{{ floor + 1 }} · {{ fmtTime(post.created_at) }}
                      </span>
                    </div>
                    <div class="pm-post-text">{{ post.body }}</div>
                  </div>
                </article>
              }
            </div>

            <!-- Reply Box -->
            @if (th.status === 'open' || store.canManageOrders()) {
              <div class="pm-reply">
                <textarea
                  [(ngModel)]="replyBody"
                  placeholder="输入回复内容…（Ctrl / Cmd + Enter 快速发送）"
                  (keydown)="onReplyKeydown($event, th.id)"
                ></textarea>
                <div class="row" style="justify-content:space-between;margin-top:8px">
                  <span class="sm">所有参与者与该讨论串中的用户组都会收到此回复</span>
                  <button
                    type="button"
                    class="btn pri"
                    [disabled]="replying() || !replyBody.trim()"
                    (click)="sendReply(th.id)"
                  >
                    {{ replying() ? '发送中…' : '发送回复' }}
                  </button>
                </div>
              </div>
            } @else {
              <div class="empty" style="padding:14px">该讨论串已关闭，无法继续回复。</div>
            }
            } @else {
              <div class="empty pm-placeholder">
                <p style="margin:0 0 8px;font-size:15px;color:var(--ink)">选择左侧讨论串查看与回复</p>
                <p class="sm" style="margin:0 0 14px">支持一封站内信同时抄送多位用户与多个用户组，所有参与者可自由盖楼回复</p>
                <button type="button" class="btn pri" (click)="openCompose()">+ 发起新站内信</button>
              </div>
            }
          }
        </section>
      </div>
    </div>

    <!-- Compose New Discourse Thread Modal -->
    @if (composeOpen()) {
      <div class="modal-backdrop" (click)="composeOpen.set(false)">
        <div class="modal-box compose-modal" (click)="$event.stopPropagation()">
          <h3 style="margin-bottom:12px">发起新站内信</h3>

          <div class="field" style="margin-bottom:12px">
            <label>收件用户组（可多选）</label>
            <div class="chips">
              @for (g of allowedGroups(); track g) {
                <button
                  type="button"
                  [class.on]="selectedGroups().includes(g)"
                  (click)="toggleComposeGroup(g)"
                >
                  {{ '@' + groupLabel(g) }}
                </button>
              }
            </div>
          </div>

          <div class="field" style="margin-bottom:12px">
            <label>收件用户（可多选，支持同时发给多人）</label>
            @if (selectedUsers().length) {
              <div class="pm-chips" style="margin-bottom:6px">
                @for (u of selectedUsers(); track u.id) {
                  <span class="pm-tag usr">
                    {{ u.display_name }}
                    <button type="button" class="tag-x" (click)="toggleComposeUser(u.id)">×</button>
                  </span>
                }
              </div>
            }
            <input
              type="search"
              placeholder="搜索并勾选用户…"
              [ngModel]="userSearch()"
              (ngModelChange)="userSearch.set($event)"
            />
            <div class="picker-list">
              @for (u of filteredDirectory(); track u.id) {
                <button
                  type="button"
                  class="picker-item"
                  [class.on]="selectedUserIds().includes(u.id)"
                  (click)="toggleComposeUser(u.id)"
                >
                  <span>{{ u.display_name }}</span>
                  <span class="badge" [class]="'b-' + u.role">{{ roleLabel(u.role) }}</span>
                </button>
              } @empty {
                <div class="sm" style="padding:8px;text-align:center">没有找到匹配用户</div>
              }
            </div>
          </div>

          <div class="field" style="margin-bottom:10px">
            <label>主题标题</label>
            <input [(ngModel)]="composeTitle" maxlength="100" placeholder="简明扼要地描述主题" />
          </div>

          <div class="field" style="margin-bottom:14px">
            <label>正文内容</label>
            <textarea
              [(ngModel)]="composeBody"
              style="min-height:100px"
              placeholder="输入正文内容…"
            ></textarea>
          </div>

          <div class="row" style="justify-content:flex-end">
            <button type="button" class="btn" (click)="composeOpen.set(false)">取消</button>
            <button
              type="button"
              class="btn pri"
              [disabled]="sendingNew()"
              (click)="createThread()"
            >
              {{ sendingNew() ? '发送中…' : '发送站内信' }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class InboxComponent implements OnInit {
  readonly store = inject(AppStoreService);
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly threads = signal<MessageThread[]>([]);
  readonly directoryUsers = signal<DirectoryUser[]>([]);
  readonly activeThread = signal<MessageThread | null>(null);
  readonly posts = signal<MessagePost[]>([]);

  readonly loadingList = signal(false);
  readonly loadingThread = signal(false);
  readonly replying = signal(false);
  readonly sendingNew = signal(false);

  readonly filter = signal<InboxFilter>('all');
  readonly search = signal('');
  readonly showInvite = signal(false);
  inviteUserId = '';
  replyBody = '';

  // Compose modal state
  readonly composeOpen = signal(false);
  readonly selectedGroups = signal<Role[]>([]);
  readonly selectedUserIds = signal<number[]>([]);
  readonly userSearch = signal('');
  composeTitle = '';
  composeBody = '';

  readonly allowedGroups = computed<Role[]>(() =>
    this.store.canManageOrders() ? ['cs', 'hitter', 'boss', 'superadmin'] : ['cs', 'superadmin']
  );

  readonly totalUnread = computed(() =>
    this.threads().filter((t) => t.unread_count > 0).length
  );

  readonly filteredThreads = computed(() => {
    const f = this.filter();
    const q = this.search().trim().toLowerCase();
    const uid = this.store.user()?.id;
    return this.threads().filter((t) => {
      if (f === 'unread' && t.unread_count <= 0) return false;
      if (f === 'group' && !t.participants.some((p) => !!p.role_group)) return false;
      if (f === 'mine' && t.creator_user_id !== uid) return false;
      if (q) {
        const pNames = t.participants
          .map((p) => (p.role_group ? GROUP_LABELS[p.role_group] : p.display_name || ''))
          .join(' ');
        const hay = `${t.title} ${t.last_post_body || ''} ${t.order_code || ''} ${pNames}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  });

  readonly selectedUsers = computed(() => {
    const ids = new Set(this.selectedUserIds());
    return this.directoryUsers().filter((u) => ids.has(u.id));
  });

  readonly filteredDirectory = computed(() => {
    const q = this.userSearch().trim().toLowerCase();
    const meId = this.store.user()?.id;
    return this.directoryUsers()
      .filter((u) => u.id !== meId)
      .filter((u) => !q || `${u.display_name}${ROLE_LABELS[u.role]}`.toLowerCase().includes(q))
      .slice(0, 30);
  });

  ngOnInit(): void {
    this.loadList();
  }

  async loadList(): Promise<void> {
    this.loadingList.set(true);
    try {
      const data = await this.api.get<{
        threads: MessageThread[];
        directory_users: DirectoryUser[];
      }>('/api/messages');
      this.threads.set(data.threads || []);
      this.directoryUsers.set(data.directory_users || []);
      const unreadThreads = (data.threads || []).filter((t) => t.unread_count > 0).length;
      this.store.unreadMessages.set(unreadThreads);
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.loadingList.set(false);
    }
  }

  async selectThread(threadId: number): Promise<void> {
    this.loadingThread.set(true);
    this.showInvite.set(false);
    try {
      const data = await this.api.get<{ thread: MessageThread; posts: MessagePost[] }>(
        `/api/messages?thread_id=${threadId}`
      );
      this.activeThread.set(data.thread);
      this.posts.set(data.posts || []);
      this.threads.update((list) =>
        list.map((t) => (t.id === threadId ? { ...t, unread_count: 0 } : t))
      );
      this.store.unreadMessages.set(this.threads().filter((t) => t.unread_count > 0).length);
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.loadingThread.set(false);
    }
  }

  canManageThread(th: MessageThread): boolean {
    return this.store.canManageOrders() || th.creator_user_id === this.store.user()?.id;
  }

  openCompose(): void {
    this.composeTitle = '';
    this.composeBody = '';
    this.userSearch.set('');
    this.selectedUserIds.set([]);
    this.selectedGroups.set(this.store.canManageOrders() ? [] : ['cs']);
    this.composeOpen.set(true);
  }

  toggleComposeGroup(g: Role): void {
    this.selectedGroups.update((list) =>
      list.includes(g) ? list.filter((x) => x !== g) : [...list, g]
    );
  }

  toggleComposeUser(uid: number): void {
    this.selectedUserIds.update((list) =>
      list.includes(uid) ? list.filter((x) => x !== uid) : [...list, uid]
    );
  }

  async createThread(): Promise<void> {
    if (!this.selectedGroups().length && !this.selectedUserIds().length) {
      this.toast.error('请至少选择一个用户组或一位收件人');
      return;
    }
    if (!this.composeTitle.trim() || !this.composeBody.trim()) {
      this.toast.error('主题标题和正文不能为空');
      return;
    }
    this.sendingNew.set(true);
    try {
      const res = await this.api.post<{ thread_id: number }>('/api/messages', {
        title: this.composeTitle.trim(),
        body: this.composeBody.trim(),
        recipient_roles: this.selectedGroups(),
        recipient_user_ids: this.selectedUserIds(),
      });
      this.composeOpen.set(false);
      this.toast.success('站内信已发送');
      await this.loadList();
      if (res.thread_id) await this.selectThread(res.thread_id);
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.sendingNew.set(false);
    }
  }

  onReplyKeydown(ev: KeyboardEvent, threadId: number): void {
    if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') {
      ev.preventDefault();
      this.sendReply(threadId);
    }
  }

  async sendReply(threadId: number): Promise<void> {
    const body = this.replyBody.trim();
    if (!body) return;
    this.replying.set(true);
    try {
      await this.api.post('/api/messages', { thread_id: threadId, body });
      this.replyBody = '';
      await Promise.all([this.selectThread(threadId), this.loadList()]);
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.replying.set(false);
    }
  }

  async inviteGroup(threadId: number, roleGroup: Role): Promise<void> {
    try {
      await this.api.patch('/api/messages', {
        action: 'add_participant',
        thread_id: threadId,
        role_group: roleGroup,
      });
      this.toast.success(`已邀请 @${GROUP_LABELS[roleGroup]} 加入讨论`);
      await Promise.all([this.selectThread(threadId), this.loadList()]);
    } catch (e) {
      this.toast.error((e as Error).message);
    }
  }

  async inviteUser(threadId: number): Promise<void> {
    if (!this.inviteUserId) return;
    try {
      await this.api.patch('/api/messages', {
        action: 'add_participant',
        thread_id: threadId,
        user_id: Number(this.inviteUserId),
      });
      this.inviteUserId = '';
      this.toast.success('已邀请成员加入讨论');
      await Promise.all([this.selectThread(threadId), this.loadList()]);
    } catch (e) {
      this.toast.error((e as Error).message);
    }
  }

  async removeParticipant(
    threadId: number,
    userId: number | null,
    roleGroup: Role | null
  ): Promise<void> {
    try {
      await this.api.patch('/api/messages', {
        action: 'remove_participant',
        thread_id: threadId,
        user_id: userId,
        role_group: roleGroup,
      });
      this.toast.info('已移除参与者');
      await Promise.all([this.selectThread(threadId), this.loadList()]);
    } catch (e) {
      this.toast.error((e as Error).message);
    }
  }

  async toggleThreadStatus(th: MessageThread): Promise<void> {
    const next = th.status === 'closed' ? 'open' : 'closed';
    try {
      await this.api.patch('/api/messages', {
        action: 'toggle_status',
        thread_id: th.id,
        status: next,
      });
      this.toast.info(next === 'closed' ? '已关闭该讨论串' : '已重新开启该讨论串');
      await Promise.all([this.selectThread(th.id), this.loadList()]);
    } catch (e) {
      this.toast.error((e as Error).message);
    }
  }

  async markAllRead(): Promise<void> {
    try {
      await this.api.patch('/api/messages', { action: 'mark_all_read' });
      this.store.clearUnread();
      this.toast.success('已全部标为已读');
      await this.loadList();
    } catch (e) {
      this.toast.error((e as Error).message);
    }
  }

  groupLabel = (r: Role) => GROUP_LABELS[r] || r;
  roleLabel = (r: string) => ROLE_LABELS[r as Role] || r;
  fmtTime = formatDateTime;
}
