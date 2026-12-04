import { AsmState, DepState, Member, OrderStatus, PayStatus, Role } from '../models';

export const ROLE_LABELS: Record<string, string> = {
  superadmin: '超管',
  cs: '客服',
  hitter: '打手',
  boss: '老板',
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_pay: '待付款确认',
  pending_assign: '待派单',
  in_progress: '进行中',
  completed: '已完成',
  bombed: '炸单待处理',
  refunded: '已退款',
  cancelled: '已取消',
};

export const PAY_STATUS_LABELS: Record<PayStatus, string> = {
  unpaid: '未收款',
  paid_offline: '线下已收款',
  refunded: '已退款',
};

export const DEP_META: Record<DepState, { label: string; cls: string; tip: string }> = {
  paid: { label: '押金已提交', cls: 'g', tip: '该打手已缴纳保证金' },
  unpaid: {
    label: '押金未提交',
    cls: 'r',
    tip: '该打手暂未缴纳保证金 建议优先选择「已缴押金」打手以保障权益',
  },
  exempt: {
    label: '免押金',
    cls: 'p',
    tip: '平台核心认证打手 享有免押金特权 履约信誉由平台直接担保',
  },
};

export const ASM_META: Record<AsmState, { label: string; cls: string; tip: string }> = {
  pass: { label: '已通过考核', cls: 'g', tip: '已通过俱乐部实战能力考核 点击可观看考核录像' },
  none: {
    label: '暂未考核',
    cls: 'n',
    tip: '该打手尚未参加实战考核 实力评级暂未确定 下单可优先参考押金状态',
  },
  fail: {
    label: '考核未通过',
    cls: 'r',
    tip: '暂未通过俱乐部实战考核 建议优先选择「已通过考核」打手',
  },
  exempt: {
    label: '免考',
    cls: 'p',
    tip: '俱乐部特邀核心成员 经综合战力评估免于常规考核',
  },
};

export function formatKd(n: unknown): string {
  const num = parseFloat(String(n));
  return isNaN(num) ? '-' : num.toFixed(1);
}

export function formatPrice(p: unknown): string {
  const s = String(p ?? '').trim();
  return /^\d+(\.\d+)?$/.test(s) ? `¥${Number(s).toFixed(2)}` : s;
}

export function formatDateShort(s?: string): string {
  return s ? String(s).slice(5) : '未更新';
}

export function formatDateTime(s?: string): string {
  return s ? String(s).slice(5, 16).replace('T', ' ') : '';
}

export function normalizeBilibiliUrl(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const m = /(BV[0-9A-Za-z]{10})/.exec(s);
  return m ? `https://www.bilibili.com/video/${m[1]}` : '';
}

export function formatLossText(v: string | number | undefined | null): string {
  if (v == null || v === '') return '-';
  return typeof v === 'number' ? `${v}K` : String(v);
}

export function parseLossValue(v: string | number | undefined | null): number {
  if (typeof v === 'number') return v * 1e3;
  const s = String(v ?? '').trim().toUpperCase();
  const n = parseFloat(s) || 0;
  if (/M$/.test(s)) return n * 1e6;
  if (/K$/.test(s)) return n * 1e3;
  if (/W$/.test(s)) return n * 1e4;
  return n;
}

export function parseOperators(ops?: string): string[] {
  return String(ops || '')
    .split(/[,，、;；\s]+/)
    .filter(Boolean);
}

export function getMemberInitial(m: Member): string {
  const nm = String(m.id || '');
  const short = nm.includes('丨') ? nm.split('丨').pop() || nm : nm;
  return short.charAt(0) || '?';
}

export interface ParsedRuleLine {
  kind: 'heading' | 'bullet' | 'kv' | 'plain';
  key?: string;
  text: string;
}

export function parseRuleLines(rules?: string): ParsedRuleLine[] {
  return String(rules || '')
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      if (/^[一二三四五]、/.test(line)) return { kind: 'heading', text: line };
      if (line.startsWith('•')) return { kind: 'bullet', text: line };
      const kv = /^([^：]{1,12}：)(.*)$/.exec(line);
      if (kv) return { kind: 'kv', key: kv[1], text: kv[2] };
      return { kind: 'plain', text: line };
    });
}
