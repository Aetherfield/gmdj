import { ConditionGroup, ConditionOp, ConditionRule } from '../models';

export const CONDITION_OP_OPTIONS: { value: ConditionOp; label: string; needsValue: boolean }[] = [
  { value: 'eq', label: '等于', needsValue: true },
  { value: 'neq', label: '不等于', needsValue: true },
  { value: 'includes', label: '包含（多选/文本）', needsValue: true },
  { value: 'not_includes', label: '不包含', needsValue: true },
  { value: 'gt', label: '大于 (>)', needsValue: true },
  { value: 'gte', label: '大于等于 (>=)', needsValue: true },
  { value: 'lt', label: '小于 (<)', needsValue: true },
  { value: 'lte', label: '小于等于 (<=)', needsValue: true },
  { value: 'filled', label: '已填写 / 已选', needsValue: false },
  { value: 'empty', label: '为空 / 未选', needsValue: false },
];

export function evaluateSingleCondition(
  rule: ConditionRule,
  values: Record<string, unknown>
): boolean {
  if (!rule || !rule.field) return true;
  const cur = values[rule.field];
  const target = rule.value;

  switch (rule.op) {
    case 'eq':
      return String(cur ?? '') === String(target ?? '');
    case 'neq':
      return String(cur ?? '') !== String(target ?? '');
    case 'includes':
      return Array.isArray(cur)
        ? cur.map(String).includes(String(target ?? ''))
        : String(cur ?? '').includes(String(target ?? ''));
    case 'not_includes':
      return Array.isArray(cur)
        ? !cur.map(String).includes(String(target ?? ''))
        : !String(cur ?? '').includes(String(target ?? ''));
    case 'gt':
      return Number(cur || 0) > Number(target || 0);
    case 'gte':
      return Number(cur || 0) >= Number(target || 0);
    case 'lt':
      return Number(cur || 0) < Number(target || 0);
    case 'lte':
      return Number(cur || 0) <= Number(target || 0);
    case 'filled':
      return Array.isArray(cur) ? cur.length > 0 : String(cur ?? '').trim().length > 0;
    case 'empty':
      return Array.isArray(cur) ? cur.length === 0 : String(cur ?? '').trim().length === 0;
    default:
      return true;
  }
}

export function evaluateConditionGroup(
  visibleIf: ConditionGroup | undefined,
  legacyShowWhen: { field: string; equals: string } | undefined,
  values: Record<string, unknown>
): boolean {
  if (visibleIf && Array.isArray(visibleIf.rules) && visibleIf.rules.length > 0) {
    return visibleIf.mode === 'any'
      ? visibleIf.rules.some((r) => evaluateSingleCondition(r, values))
      : visibleIf.rules.every((r) => evaluateSingleCondition(r, values));
  }
  if (legacyShowWhen?.field) {
    return String(values[legacyShowWhen.field] ?? '') === String(legacyShowWhen.equals ?? '');
  }
  return true;
}
