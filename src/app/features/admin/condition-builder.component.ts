import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConditionGroup, ConditionOp, DynamicField } from '../../core/models';
import { CONDITION_OP_OPTIONS } from '../../core/utils/conditions';

@Component({
  selector: 'app-condition-builder',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="cond-box">
      <div class="row" style="justify-content:space-between;margin-bottom:6px">
        <div class="row" style="gap:6px">
          <span class="sm" style="font-weight:700">{{ title }}</span>
          @if (group && group.rules.length > 1) {
            <select
              [(ngModel)]="group.mode"
              (ngModelChange)="emitChange()"
              style="padding:2px 6px;font-size:12px"
            >
              <option value="all">满足全部条件 (AND)</option>
              <option value="any">满足任一条件 (OR)</option>
            </select>
          }
        </div>
        <button type="button" class="btn sm" (click)="addRule()">+ 添加条件</button>
      </div>

      @if (group && group.rules.length) {
        <div class="cond-list">
          @for (r of group.rules; track $index; let idx = $index) {
            <div class="cond-row">
              <select
                [(ngModel)]="r.field"
                (ngModelChange)="onFieldChange(r)"
                style="flex:1.2;min-width:110px"
              >
                <option value="">选择字段…</option>
                @for (f of availableFields; track f.key) {
                  <option [value]="f.key">{{ f.label }} ({{ f.key }})</option>
                }
              </select>

              <select
                [(ngModel)]="r.op"
                (ngModelChange)="emitChange()"
                style="width:128px"
              >
                @for (op of ops; track op.value) {
                  <option [value]="op.value">{{ op.label }}</option>
                }
              </select>

              @if (needsValue(r.op)) {
                @if (optionsForField(r.field); as fieldOpts) {
                  <select
                    [(ngModel)]="r.value"
                    (ngModelChange)="emitChange()"
                    style="flex:1.2;min-width:110px"
                  >
                    <option value="">选择选项值…</option>
                    @for (o of fieldOpts; track o.value) {
                      <option [value]="o.value">{{ o.label }} ({{ o.value }})</option>
                    }
                  </select>
                } @else {
                  <input
                    [(ngModel)]="r.value"
                    (ngModelChange)="emitChange()"
                    placeholder="对比值"
                    style="flex:1.2;min-width:100px"
                  />
                }
              }

              <button type="button" class="btn sm" title="删除条件" (click)="removeRule(idx)">×</button>
            </div>
          }
        </div>
      } @else {
        <div class="sm">{{ emptyHint }}</div>
      }
    </div>
  `,
})
export class ConditionBuilderComponent {
  @Input() title = '显示条件';
  @Input() emptyHint = '无条件限制（始终生效）';
  @Input() availableFields: DynamicField[] = [];
  @Input() group?: ConditionGroup;
  @Output() groupChange = new EventEmitter<ConditionGroup | undefined>();

  readonly ops = CONDITION_OP_OPTIONS;

  needsValue(op: ConditionOp): boolean {
    return op !== 'filled' && op !== 'empty';
  }

  optionsForField(key: string) {
    const f = this.availableFields.find((x) => x.key === key);
    if (!f || (f.type !== 'select' && f.type !== 'checkbox') || !f.options?.length) {
      return null;
    }
    return f.options;
  }

  onFieldChange(r: { field: string; value: string }): void {
    const opts = this.optionsForField(r.field);
    if (opts && opts.length && !opts.some((o) => o.value === r.value)) {
      r.value = opts[0].value;
    }
    this.emitChange();
  }

  addRule(): void {
    const firstField = this.availableFields[0];
    const defaultVal =
      firstField && (firstField.type === 'select' || firstField.type === 'checkbox')
        ? firstField.options?.[0]?.value || ''
        : '';
    if (!this.group) {
      this.group = { mode: 'all', rules: [] };
    }
    this.group.rules.push({
      field: firstField?.key || '',
      op: firstField?.type === 'checkbox' ? 'includes' : 'eq',
      value: defaultVal,
    });
    this.emitChange();
  }

  removeRule(idx: number): void {
    if (!this.group) return;
    this.group.rules.splice(idx, 1);
    if (this.group.rules.length === 0) {
      this.group = undefined;
    }
    this.emitChange();
  }

  emitChange(): void {
    this.groupChange.emit(this.group);
  }
}
