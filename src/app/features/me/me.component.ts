import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AppStoreService } from '../../core/services/app-store.service';
import { AuthService } from '../../core/services/auth.service';
import { DialogService } from '../../core/services/dialog.service';
import { ThemeMode, ThemeService } from '../../core/services/theme.service';
import { ToastService } from '../../core/services/toast.service';
import { ROLE_LABELS } from '../../core/utils/format';
import { IconComponent } from '../../shared/components/icon.component';

@Component({
  selector: 'app-me',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent],
  template: `
    <div class="pg narrow">
      <!-- Profile / Guest Hero Card -->
      @if (store.user(); as u) {
        <div class="me-hero">
          <div
            class="me-avatar"
            [style.background-image]="memberAvatar() ? 'url(' + memberAvatar() + ')' : null"
          >
            @if (!memberAvatar()) {
              {{ avatarInitial() }}
            }
          </div>

          <div class="me-info">
            @if (!editingName()) {
              <div class="me-title-row">
                <b>{{ u.display_name || u.email }}</b>
                <span class="badge" [class]="'b-' + u.role">{{ roleLabel(u.role) }}</span>
                @if (u.id > 0) {
                  <button
                    type="button"
                    class="icon-btn"
                    title="修改昵称"
                    aria-label="修改昵称"
                    (click)="startEditName()"
                  >
                    <app-icon name="edit" />
                  </button>
                }
              </div>
              <div class="sm">{{ u.email }}</div>
            } @else {
              <form class="name-edit-row" (ngSubmit)="saveName()">
                <input
                  name="displayName"
                  maxlength="32"
                  placeholder="输入新昵称"
                  [(ngModel)]="draftName"
                />
                <button type="submit" class="btn pri sm" [disabled]="savingName()">保存</button>
                <button type="button" class="btn sm" (click)="editingName.set(false)">取消</button>
              </form>
            }
          </div>
        </div>
      } @else if (store.emergencyAuthed()) {
        <div class="me-hero">
          <div class="me-avatar">超</div>
          <div class="me-info">
            <div class="me-title-row">
              <b>应急超管模式</b>
              <span class="badge b-superadmin">超管</span>
            </div>
            <div class="sm">当前通过管理员应急口令登录</div>
          </div>
        </div>
      } @else {
        <div class="me-hero guest">
          <div class="me-avatar guest">棍</div>
          <div class="me-info">
            <div class="me-title-row">
              <b>未登录</b>
            </div>
            <div class="sm">{{ store.settings().slogan }}</div>
          </div>
          <div class="me-cta">
            <a class="btn pri" routerLink="/login">登录</a>
            <a class="btn" routerLink="/register">注册</a>
          </div>
        </div>
      }

      <!-- Logged-in Business Menu -->
      @if (store.isLoggedIn()) {
        <div class="menu-section">
          <div class="menu-label">我的业务</div>
          <div class="menu-group">
            <a class="menu-row" routerLink="/myorders">
              <span class="m-ic" style="background:#2f7cf6"><app-icon name="doc" /></span>
              <span class="m-body">
                <b>我的订单</b>
                <span class="sm">查看保底进度、对局战绩与录像</span>
              </span>
              <app-icon class="m-chev" name="chevron" />
            </a>

            <a class="menu-row" routerLink="/redeem">
              <span class="m-ic" style="background:#f59e0b"><app-icon name="gift" /></span>
              <span class="m-body">
                <b>福利兑换码</b>
                <span class="sm">输入 B 站宣传/活动兑换码领取福利</span>
              </span>
              <app-icon class="m-chev" name="chevron" />
            </a>

            <a class="menu-row" routerLink="/inbox">
              <span class="m-ic" style="background:#07c160"><app-icon name="chat" /></span>
              <span class="m-body">
                <b>站内信</b>
                <span class="sm">订单通知与客服消息</span>
              </span>
              @if (store.unreadMessages() > 0) {
                <span class="m-pill">{{ store.unreadMessages() }}</span>
              }
              <app-icon class="m-chev" name="chevron" />
            </a>

            @if (store.myMember(); as mm) {
              <a class="menu-row" [routerLink]="['/player', mm.index]">
                <span class="m-ic" style="background:#10b981"><app-icon name="user" /></span>
                <span class="m-body">
                  <b>我的打手主页</b>
                  <span class="sm">{{ mm.member.id }}</span>
                </span>
                <app-icon class="m-chev" name="chevron" />
              </a>
            }
          </div>
        </div>

        @if (store.hasAdminAccess()) {
          <div class="menu-section">
            <div class="menu-label">工作台</div>
            <div class="menu-group">
              <a class="menu-row" routerLink="/admin">
                <span class="m-ic" style="background:#7c3aed"><app-icon name="shield" /></span>
                <span class="m-body">
                  <b>管理后台</b>
                  <span class="sm">成员考核、套餐、站点设置与权限管理</span>
                </span>
                <app-icon class="m-chev" name="chevron" />
              </a>
            </div>
          </div>
        }

        @if (store.user(); as u) {
          @if (u.id > 0) {
            <div class="menu-section">
              <div class="menu-label">账号与安全</div>
              <div class="menu-group">
                <button type="button" class="menu-row" (click)="toggleChangePw()">
                  <span class="m-ic" style="background:#6366f1"><app-icon name="lock" /></span>
                  <span class="m-body">
                    <b>修改登录密码</b>
                    <span class="sm">需验证绑定邮箱 {{ u.email }}</span>
                  </span>
                  <app-icon class="m-chev" name="chevron" />
                </button>
              </div>

              @if (showChangePw()) {
                <form class="box" style="margin-top:8px;display:grid;gap:10px" (ngSubmit)="submitChangePw()">
                  <div class="sm">验证码将发送至当前绑定邮箱：<b>{{ u.email }}</b></div>
                  <div class="code-row">
                    <input
                      name="pwCode"
                      inputmode="numeric"
                      maxlength="6"
                      required
                      placeholder="输入 6 位邮箱验证码"
                      [(ngModel)]="pwCode"
                    />
                    <button
                      type="button"
                      class="btn code-btn"
                      [disabled]="sendingPwCode() || pwCountdown() > 0"
                      (click)="sendPwCode()"
                    >
                      {{ pwCountdown() > 0 ? pwCountdown() + 's' : sendingPwCode() ? '发送中…' : '获取验证码' }}
                    </button>
                  </div>
                  <div class="pwd-wrap">
                    <input
                      name="newPw"
                      [type]="showPwText() ? 'text' : 'password'"
                      required
                      minlength="6"
                      autocomplete="new-password"
                      placeholder="输入新密码（至少 6 位）"
                      [(ngModel)]="newPw"
                    />
                    <button
                      type="button"
                      class="pwd-eye"
                      [attr.aria-label]="showPwText() ? '隐藏密码' : '显示密码'"
                      (click)="showPwText.set(!showPwText())"
                    >
                      <app-icon [name]="showPwText() ? 'eye-off' : 'eye'" />
                    </button>
                  </div>
                  <input
                    name="confirmNewPw"
                    [type]="showPwText() ? 'text' : 'password'"
                    required
                    autocomplete="new-password"
                    placeholder="再次确认新密码"
                    [(ngModel)]="confirmNewPw"
                  />
                  <div class="row" style="justify-content:flex-end">
                    <button type="button" class="btn sm" (click)="showChangePw.set(false)">取消</button>
                    <button type="submit" class="btn pri sm" [disabled]="savingPw()">
                      {{ savingPw() ? '提交中…' : '确认修改密码' }}
                    </button>
                  </div>
                </form>
              }
            </div>
          }
        }
      }

      <!-- General Services -->
      <div class="menu-section">
        <div class="menu-label">服务与设置</div>
        <div class="menu-group">
          <button type="button" class="menu-row" (click)="openContact()">
            <span class="m-ic" style="background:#3b82f6"><app-icon name="chat" /></span>
            <span class="m-body">
              <b>联系客服</b>
              <span class="sm">微信号：{{ store.settings().wechat }}</span>
            </span>
            <app-icon class="m-chev" name="chevron" />
          </button>

          <button type="button" class="menu-row" (click)="openRules()">
            <span class="m-ic" style="background:#ef4444"><app-icon name="info" /></span>
            <span class="m-body">
              <b>下单须知</b>
              <span class="sm">线下支付说明与服务规则</span>
            </span>
            <app-icon class="m-chev" name="chevron" />
          </button>

          <div class="menu-row static">
            <span class="m-ic" style="background:#f59e0b"><app-icon name="sun" /></span>
            <span class="m-body">
              <b>外观主题</b>
            </span>
            <div class="theme-seg">
              @for (opt of themeOptions; track opt.value) {
                <button
                  type="button"
                  [class.on]="theme.mode() === opt.value"
                  (click)="theme.setMode(opt.value)"
                >
                  {{ opt.label }}
                </button>
              }
            </div>
          </div>
        </div>
      </div>

      <!-- About -->
      <div class="menu-section">
        <div class="menu-label">关于我们</div>
        <div class="box" style="margin-top:0">
          <div class="sm" style="font-size:14px;color:var(--ink)">{{ store.settings().about }}</div>
        </div>
      </div>

      @if (store.isLoggedIn()) {
        <button type="button" class="btn danger logout-btn" (click)="logout()">
          <app-icon name="logout" />
          退出登录
        </button>
      }

      <footer>本站和腾讯、三角洲行动官方无关。</footer>
    </div>
  `,
})
export class MeComponent implements OnDestroy {
  readonly store = inject(AppStoreService);
  readonly theme = inject(ThemeService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);

  readonly editingName = signal(false);
  readonly savingName = signal(false);
  draftName = '';

  // Change password with email verification
  readonly showChangePw = signal(false);
  readonly showPwText = signal(false);
  readonly sendingPwCode = signal(false);
  readonly savingPw = signal(false);
  readonly pwCountdown = signal(0);
  pwCode = '';
  newPw = '';
  confirmNewPw = '';
  private pwTimer?: ReturnType<typeof setInterval>;

  readonly themeOptions: { value: ThemeMode; label: string }[] = [
    { value: 'system', label: '自动' },
    { value: 'light', label: '浅色' },
    { value: 'dark', label: '深色' },
  ];

  readonly memberAvatar = computed(() => this.store.myMember()?.member.avatar || '');

  readonly avatarInitial = computed(() => {
    const u = this.store.user();
    const label = (u?.display_name || u?.email || '棍').trim();
    return label.charAt(0).toUpperCase();
  });

  roleLabel(role: keyof typeof ROLE_LABELS): string {
    return ROLE_LABELS[role] || role;
  }

  startEditName(): void {
    this.draftName = this.store.user()?.display_name || '';
    this.editingName.set(true);
  }

  async saveName(): Promise<void> {
    const name = this.draftName.trim();
    if (!name) {
      this.toast.error('昵称不能为空');
      return;
    }
    this.savingName.set(true);
    try {
      await this.auth.updateDisplayName(name);
      this.editingName.set(false);
      this.toast.success('昵称已更新');
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.savingName.set(false);
    }
  }

  toggleChangePw(): void {
    this.showChangePw.update((v) => !v);
    this.pwCode = '';
    this.newPw = '';
    this.confirmNewPw = '';
  }

  async sendPwCode(): Promise<void> {
    const email = this.store.user()?.email;
    if (!email) return;
    this.sendingPwCode.set(true);
    try {
      const msg = await this.auth.sendCode(email, 'reset');
      this.toast.success(msg);
      if (this.pwTimer) clearInterval(this.pwTimer);
      this.pwCountdown.set(60);
      this.pwTimer = setInterval(() => {
        this.pwCountdown.update((v) => {
          if (v <= 1) {
            if (this.pwTimer) clearInterval(this.pwTimer);
            return 0;
          }
          return v - 1;
        });
      }, 1000);
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.sendingPwCode.set(false);
    }
  }

  async submitChangePw(): Promise<void> {
    const email = this.store.user()?.email;
    if (!email) return;
    if (!/^\d{6}$/.test(this.pwCode.trim())) {
      this.toast.error('请输入 6 位邮箱验证码');
      return;
    }
    if (this.newPw.length < 6) {
      this.toast.error('新密码长度至少 6 位');
      return;
    }
    if (this.newPw !== this.confirmNewPw) {
      this.toast.error('两次输入的新密码不一致');
      return;
    }
    this.savingPw.set(true);
    try {
      const msg = await this.auth.resetPassword(email, this.pwCode, this.newPw);
      this.toast.success(msg);
      this.showChangePw.set(false);
      this.pwCode = '';
      this.newPw = '';
      this.confirmNewPw = '';
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.savingPw.set(false);
    }
  }

  openContact(): void {
    this.dialog.openContact('联系客服', '本站不支持在线支付，加客服微信沟通。', true);
  }

  openRules(): void {
    this.dialog.openContact('下单须知', this.store.settings().rules || '', false);
  }

  async logout(): Promise<void> {
    await this.auth.logout();
    this.toast.info('已退出登录');
  }

  ngOnDestroy(): void {
    if (this.pwTimer) clearInterval(this.pwTimer);
  }
}
