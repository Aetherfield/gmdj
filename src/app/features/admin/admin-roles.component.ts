import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PermissionGroup, RoleItem } from '../../core/models';
import { ApiService } from '../../core/services/api.service';
import { AppStoreService } from '../../core/services/app-store.service';
import { DialogService } from '../../core/services/dialog.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-admin-roles',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="adm-toolbar" style="justify-content:space-between">
      <div class="sm">
        共 <b>{{ roles().length }}</b> 个角色组 · 支持自定义角色模板（如派单队长、财务核算、B站运营），单用户还可在「用户与权限」里单独增减。
      </div>
      <div class="row" style="gap:6px">
        <button type="button" class="btn sm" (click)="load()">刷新</button>
        <button type="button" class="btn pri sm" (click)="showCreate.set(!showCreate())">
          {{ showCreate() ? '收起表单' : '+ 新建角色组' }}
        </button>
      </div>
    </div>

    @if (showCreate()) {
      <form class="adm-card expanded" style="margin-bottom:14px" (ngSubmit)="createRole()">
        <div class="adm-card-body" style="border-top:0">
          <div class="section-cap">新建自定义角色组</div>
          <div class="form-grid">
            <label class="field-sm">
              <span>角色标识（小写字母/数字/-/_）*</span>
              <input name="key" required [(ngModel)]="newKey" placeholder="如：ops_bili / finance / captain" />
            </label>
            <label class="field-sm">
              <span>角色显示名 *</span>
              <input name="name" required [(ngModel)]="newName" placeholder="如：B站运营 / 财务 / 派单队长" />
            </label>
            <label class="field-sm">
              <span>复制已有角色权限作为起点</span>
              <select name="copyFrom" [(ngModel)]="copyFromKey">
                <option value="">空白权限（手动勾选）</option>
                @for (r of roles(); track r.key) {
                  <option [value]="r.key">{{ r.name }} ({{ r.perms.length }} 项)</option>
                }
              </select>
            </label>
            <label class="field-sm">
              <span>角色说明（选填）</span>
              <input name="desc" [(ngModel)]="newDesc" placeholder="简述该角色的职责范围" />
            </label>
          </div>
          <div class="adm-card-foot">
            <button type="submit" class="btn pri sm" [disabled]="creating()">
              {{ creating() ? '创建中…' : '确认新建并展开勾选权限' }}
            </button>
            <button type="button" class="btn sm" (click)="showCreate.set(false)">取消</button>
          </div>
        </div>
      </form>
    }

    @if (loading()) {
      <div class="empty">加载角色与权限字典中…</div>
    } @else {
      <div class="adm-list">
        @for (r of roles(); track r.key) {
          <div class="adm-card" [class.expanded]="expandedKey() === r.key">
            <div class="adm-card-head" (click)="toggleExpand(r)">
              <div class="adm-card-meta">
                <div class="adm-card-title">
                  <b>{{ r.name }}</b>
                  <span class="badge" [class]="'b-' + r.key">{{ r.key }}</span>
                  @if (r.is_system) {
                    <span class="tg">系统内置</span>
                  } @else {
                    <span class="chip p">自定义</span>
                  }
                  <span class="sm num">{{ r.perms.length }} / {{ totalPermsCount() }} 项权限</span>
                </div>
                @if (r.description) {
                  <div class="sm" style="margin-top:2px">{{ r.description }}</div>
                }
              </div>
              <button type="button" class="btn sm">
                {{ expandedKey() === r.key ? '收起' : '配置权限' }}
              </button>
            </div>

            @if (expandedKey() === r.key) {
              <div class="adm-card-body">
                @if (r.key === 'superadmin') {
                  <div class="notice-banner">
                    <b>超管（superadmin）</b>恒定拥有全站全部 {{ totalPermsCount() }} 项权限，防止误操作导致系统锁死。
                  </div>
                } @else {
                  <div class="form-grid" style="margin-bottom:10px">
                    <label class="field-sm">
                      <span>角色名称</span>
                      <input [(ngModel)]="editName" />
                    </label>
                    <label class="field-sm">
                      <span>角色说明</span>
                      <input [(ngModel)]="editDesc" />
                    </label>
                  </div>

                  <div class="row" style="gap:8px;margin-bottom:10px">
                    <div class="sb" style="flex:1;min-width:160px">
                      <input
                        type="search"
                        placeholder="按关键字筛选权限点（如：退款 / 脚本 / 导出 / 考核）"
                        [ngModel]="permQuery()"
                        (ngModelChange)="permQuery.set($event)"
                      />
                    </div>
                    <span class="sm num">已勾选 <b>{{ editPermSet().size }}</b> 项</span>
                  </div>

                  <div class="perm-groups">
                    @for (g of filteredGroups(); track g.key) {
                      <div class="perm-group-box">
                        <div class="perm-group-head">
                          <b>{{ g.label }} ({{ countGroupSelected(g) }}/{{ g.perms.length }})</b>
                          <div class="row" style="gap:6px">
                            <button type="button" class="btn sm" (click)="setGroupAll(g, true)">全选</button>
                            <button type="button" class="btn sm" (click)="setGroupAll(g, false)">清空</button>
                          </div>
                        </div>
                        <div class="perm-grid">
                          @for (p of g.perms; track p.key) {
                            <label class="perm-item" [class.on]="editPermSet().has(p.key)" [title]="p.desc">
                              <input
                                type="checkbox"
                                [checked]="editPermSet().has(p.key)"
                                (change)="togglePerm(p.key)"
                              />
                              <div>
                                <div class="perm-lbl">{{ p.label }}</div>
                                <div class="perm-desc">{{ p.desc }}</div>
                              </div>
                            </label>
                          }
                        </div>
                      </div>
                    }
                  </div>

                  <div class="adm-card-foot" style="margin-top:12px">
                    <button
                      type="button"
                      class="btn pri sm"
                      [disabled]="saving()"
                      (click)="saveRole(r)"
                    >
                      {{ saving() ? '保存中…' : '保存角色权限' }}
                    </button>
                    @if (!r.is_system) {
                      <button type="button" class="btn danger sm" (click)="deleteRole(r)">删除角色</button>
                    }
                  </div>
                }
              </div>
            }
          </div>
        }
      </div>
    }
  `,
})
export class AdminRolesComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly store = inject(AppStoreService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);

  readonly roles = signal<RoleItem[]>([]);
  readonly groups = signal<PermissionGroup[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly creating = signal(false);
  readonly showCreate = signal(false);

  // Create form
  newKey = '';
  newName = '';
  newDesc = '';
  copyFromKey = '';

  // Edit state
  readonly expandedKey = signal<string | null>(null);
  readonly permQuery = signal('');
  readonly editPermSet = signal<Set<string>>(new Set());
  editName = '';
  editDesc = '';

  readonly totalPermsCount = computed(() =>
    this.groups().reduce((acc, g) => acc + g.perms.length, 0)
  );

  readonly filteredGroups = computed(() => {
    const q = this.permQuery().trim().toLowerCase();
    if (!q) return this.groups();
    return this.groups()
      .map((g) => ({
        ...g,
        perms: g.perms.filter(
          (p) =>
            p.label.toLowerCase().includes(q) ||
            p.desc.toLowerCase().includes(q) ||
            p.key.toLowerCase().includes(q)
        ),
      }))
      .filter((g) => g.perms.length > 0);
  });

  ngOnInit(): void {
    this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      const data = await this.api.get<{
        roles: RoleItem[];
        permission_groups: PermissionGroup[];
      }>('/api/roles');
      this.roles.set(data.roles || []);
      this.groups.set(data.permission_groups || []);
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }

  toggleExpand(r: RoleItem): void {
    if (this.expandedKey() === r.key) {
      this.expandedKey.set(null);
      return;
    }
    this.expandedKey.set(r.key);
    this.editName = r.name;
    this.editDesc = r.description || '';
    this.editPermSet.set(new Set(r.perms || []));
    this.permQuery.set('');
  }

  togglePerm(key: string): void {
    this.editPermSet.update((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  setGroupAll(g: PermissionGroup, checked: boolean): void {
    this.editPermSet.update((prev) => {
      const next = new Set(prev);
      for (const p of g.perms) {
        if (checked) next.add(p.key);
        else next.delete(p.key);
      }
      return next;
    });
  }

  countGroupSelected(g: PermissionGroup): number {
    const set = this.editPermSet();
    return g.perms.filter((p) => set.has(p.key)).length;
  }

  async createRole(): Promise<void> {
    const key = this.newKey.trim().toLowerCase();
    const name = this.newName.trim();
    if (!key || !name) {
      this.toast.error('请填写角色标识和显示名称');
      return;
    }
    const baseRole = this.roles().find((r) => r.key === this.copyFromKey);
    const perms = baseRole ? [...baseRole.perms] : [];

    this.creating.set(true);
    try {
      const res = await this.api.post<{ key: string }>('/api/roles', {
        key,
        name,
        description: this.newDesc.trim(),
        perms,
      });
      this.newKey = '';
      this.newName = '';
      this.newDesc = '';
      this.copyFromKey = '';
      this.showCreate.set(false);
      this.toast.success(`已新建角色组「${name}」`);
      await this.load();
      await this.store.bootstrap();
      const created = this.roles().find((r) => r.key === res.key);
      if (created) this.toggleExpand(created);
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.creating.set(false);
    }
  }

  async saveRole(r: RoleItem): Promise<void> {
    this.saving.set(true);
    try {
      await this.api.patch('/api/roles', {
        key: r.key,
        name: this.editName.trim(),
        description: this.editDesc.trim(),
        perms: [...this.editPermSet()],
      });
      this.toast.success(`已保存角色「${this.editName.trim()}」的权限配置`);
      await this.load();
      await this.store.bootstrap();
    } catch (e) {
      this.toast.error((e as Error).message);
    } finally {
      this.saving.set(false);
    }
  }

  async deleteRole(r: RoleItem): Promise<void> {
    const ok = await this.dialog.confirm({
      title: '删除自定义角色',
      message: `确定删除角色组「${r.name}」吗？需先确保没有用户绑定该角色。`,
      confirmText: '确认删除',
      danger: true,
    });
    if (!ok) return;
    try {
      await this.api.delete(`/api/roles?key=${encodeURIComponent(r.key)}`);
      this.expandedKey.set(null);
      this.toast.success(`已删除角色「${r.name}」`);
      await this.load();
      await this.store.bootstrap();
    } catch (e) {
      this.toast.error((e as Error).message);
    }
  }
}
