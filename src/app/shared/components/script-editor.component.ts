import { Component, ElementRef, EventEmitter, Input, Output, ViewChild, signal } from '@angular/core';

interface CompletionItem {
  label: string;
  kind: 'fn' | 'kw' | 'field' | 'var';
  detail: string;
  insert: string;
  /** Cursor offset from start of inserted string (defaults to end) */
  cursorOffset?: number;
}

const ONCE_COMPLETIONS: CompletionItem[] = [
  {
    label: 'select',
    kind: 'fn',
    detail: '注册下拉单选框',
    insert: 'select("mode", "选择项", [\n  { value: "v1", label: "选项1" },\n  { value: "v2", label: "选项2" }\n], "v1")',
    cursorOffset: 8,
  },
  {
    label: 'checkbox',
    kind: 'fn',
    detail: '注册多选加购框',
    insert: 'checkbox("addons", "可选加购", [\n  { value: "room_card", label: "包房卡 (+30r)" }\n])',
    cursorOffset: 10,
  },
  {
    label: 'text',
    kind: 'fn',
    detail: '注册文本填空框',
    insert: 'text("note", "填写说明", {\n  placeholder: "请输入...",\n  required: true,\n  visible: false\n})',
    cursorOffset: 6,
  },
  {
    label: 'number',
    kind: 'fn',
    detail: '注册数字填空框',
    insert: 'number("count", "数量", { min: 0, max: 10, unit: "个" })',
    cursorOffset: 8,
  },
  {
    label: 'notice',
    kind: 'fn',
    detail: '注册动态提示条',
    insert: 'notice("tip", "提示内容", { tone: "info", visible: false })',
    cursorOffset: 8,
  },
];

const CHANGED_COMPLETIONS: CompletionItem[] = [
  { label: 'val', kind: 'fn', detail: '读取字段当前值', insert: 'val("")', cursorOffset: 5 },
  { label: 'num', kind: 'fn', detail: '读取字段数值', insert: 'num("")', cursorOffset: 5 },
  { label: 'has', kind: 'fn', detail: '判断多选框是否包含某项', insert: 'has("", "")', cursorOffset: 5 },
  { label: 'show', kind: 'fn', detail: '显示指定字段', insert: 'show("")', cursorOffset: 6 },
  { label: 'hide', kind: 'fn', detail: '隐藏指定字段', insert: 'hide("")', cursorOffset: 6 },
  { label: 'setVisible', kind: 'fn', detail: '按布尔值控制显隐', insert: 'setVisible("", true)', cursorOffset: 12 },
  { label: 'setRequired', kind: 'fn', detail: '动态设置必填状态', insert: 'setRequired("", true)', cursorOffset: 13 },
  { label: 'setLabel', kind: 'fn', detail: '动态修改字段标题', insert: 'setLabel("", "")', cursorOffset: 10 },
  { label: 'setOptions', kind: 'fn', detail: '动态替换下拉/多选选项', insert: 'setOptions("", ["选项A", "选项B"])', cursorOffset: 12 },
  { label: 'setValue', kind: 'fn', detail: '强制修改字段值', insert: 'setValue("", "")', cursorOffset: 10 },
  { label: 'setPrice', kind: 'fn', detail: '设置基础/当前单价', insert: 'setPrice(0, "")', cursorOffset: 9 },
  { label: 'addPrice', kind: 'fn', detail: '增加或扣减单价（写入明细）', insert: 'addPrice(30, "")', cursorOffset: 9 },
  { label: 'setGuarantee', kind: 'fn', detail: '设置保底金额（万）', insert: 'setGuarantee(800)', cursorOffset: 13 },
  { label: 'addGuarantee', kind: 'fn', detail: '增减保底（万）', insert: 'addGuarantee(50, "")', cursorOffset: 13 },
  { label: 'error', kind: 'fn', detail: '阻断下单并提示错误', insert: 'error("")', cursorOffset: 7 },
  { label: 'hint', kind: 'fn', detail: '在报价区显示提示文案', insert: 'hint("")', cursorOffset: 6 },
  {
    label: 'filterHitters',
    kind: 'fn',
    detail: '按端/KD/撤离/战损/干员/名字/押金/考核/头衔筛选打手',
    insert: 'filterHitters({\n  plat: "端游",\n  dep: ["paid", "exempt"],\n  asm: ["pass", "exempt"],\n  kdT_min: 3.0\n})',
    cursorOffset: 24,
  },
  {
    label: 'addHitterRule',
    kind: 'fn',
    detail: '追加单条打手筛选规则 (field, op, value)',
    insert: 'addHitterRule("id", "contains", "")',
    cursorOffset: 15,
  },
  { label: 'clearHitterFilters', kind: 'fn', detail: '清空已设打手筛选条件', insert: 'clearHitterFilters()' },
  { label: 'setHitterLimit', kind: 'fn', detail: '设置最多可选打手人数 (0~2)', insert: 'setHitterLimit(2)', cursorOffset: 15 },
  { label: 'showHitters', kind: 'fn', detail: '控制是否显示指定打手区', insert: 'showHitters(true)', cursorOffset: 12 },
  { label: 'if', kind: 'kw', detail: '条件分支代码块', insert: 'if (val("") == "") {\n  \n}', cursorOffset: 9 },
  { label: 'ifelse', kind: 'kw', detail: 'if / else 双分支模板', insert: 'if (val("") == "") {\n  \n} else {\n  \n}', cursorOffset: 9 },
  { label: 'for', kind: 'kw', detail: 'for..of 遍历数组', insert: 'for (let x of val("")) {\n  \n}', cursorOffset: 19 },
  { label: 'let', kind: 'kw', detail: '声明局部变量', insert: 'let x = ', cursorOffset: 4 },
  { label: 'min', kind: 'fn', detail: '取最小值', insert: 'min(, )', cursorOffset: 4 },
  { label: 'max', kind: 'fn', detail: '取最大值', insert: 'max(, )', cursorOffset: 4 },
  { label: 'round', kind: 'fn', detail: '四舍五入', insert: 'round()', cursorOffset: 6 },
  { label: 'clamp', kind: 'fn', detail: '限制区间 clamp(x, min, max)', insert: 'clamp(, 0, 100)', cursorOffset: 6 },
  { label: 'len', kind: 'fn', detail: '取字符串/数组长度', insert: 'len()', cursorOffset: 4 },
  { label: 'base_price', kind: 'var', detail: '套餐基础单价', insert: 'base_price' },
  { label: 'base_guarantee_w', kind: 'var', detail: '套餐基础保底（万）', insert: 'base_guarantee_w' },
];

const AUTO_PAIRS: Record<string, string> = {
  '(': ')',
  '[': ']',
  '{': '}',
  '"': '"',
  "'": "'",
};

@Component({
  selector: 'app-script-editor',
  standalone: true,
  template: `
    <div class="vsc-wrap">
      <div class="vsc-gutter" #gutter aria-hidden="true">
        @for (n of lineNumbers; track n) {
          <div>{{ n }}</div>
        }
      </div>
      <div class="vsc-main">
        <textarea
          #ta
          class="vsc-area"
          spellcheck="false"
          autocomplete="off"
          autocapitalize="off"
          [value]="value"
          [placeholder]="placeholder"
          (input)="onInput($event)"
          (keydown)="onKeydown($event)"
          (scroll)="syncScroll()"
          (blur)="onBlur()"
        ></textarea>

        @if (suggestions().length) {
          <div class="vsc-suggest" role="listbox">
            @for (item of suggestions(); track item.label + item.kind; let idx = $index) {
              <button
                type="button"
                class="vsc-sug-item"
                [class.on]="selectedIndex() === idx"
                (mousedown)="$event.preventDefault(); applySuggestion(item)"
              >
                <span class="vsc-kind" [class]="'k-' + item.kind">{{ kindBadge(item.kind) }}</span>
                <span class="vsc-label">{{ item.label }}</span>
                <span class="vsc-detail">{{ item.detail }}</span>
              </button>
            }
            <div class="vsc-sug-foot">Tab / Enter 补全 · ↑↓ 切换 · Esc 关闭</div>
          </div>
        }
      </div>
    </div>
  `,
})
export class ScriptEditorComponent {
  @Input() value = '';
  @Input() mode: 'once' | 'changed' = 'once';
  @Input() placeholder = '';
  /** Field keys extracted from `once` script for live completion inside `changed` */
  @Input() knownFields: string[] = [];
  @Output() valueChange = new EventEmitter<string>();

  @ViewChild('ta') taRef!: ElementRef<HTMLTextAreaElement>;
  @ViewChild('gutter') gutterRef!: ElementRef<HTMLDivElement>;

  readonly suggestions = signal<CompletionItem[]>([]);
  readonly selectedIndex = signal(0);

  private replaceStart = 0;
  private replaceEnd = 0;

  get lineNumbers(): number[] {
    const count = Math.max(8, (this.value || '').split('\n').length);
    return Array.from({ length: count }, (_, i) => i + 1);
  }

  kindBadge(k: CompletionItem['kind']): string {
    return k === 'fn' ? 'fn' : k === 'kw' ? 'kw' : k === 'field' ? 'key' : 'var';
  }

  syncScroll(): void {
    if (this.gutterRef && this.taRef) {
      this.gutterRef.nativeElement.scrollTop = this.taRef.nativeElement.scrollTop;
    }
  }

  onInput(ev: Event): void {
    const ta = ev.target as HTMLTextAreaElement;
    this.value = ta.value;
    this.valueChange.emit(this.value);
    this.updateCompletions(ta, false);
  }

  onBlur(): void {
    setTimeout(() => this.suggestions.set([]), 120);
  }

  onKeydown(ev: KeyboardEvent): void {
    const ta = this.taRef.nativeElement;
    const sugs = this.suggestions();

    // 1. Navigate / accept active autocomplete popup
    if (sugs.length) {
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        this.selectedIndex.update((i) => (i + 1) % sugs.length);
        return;
      }
      if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        this.selectedIndex.update((i) => (i - 1 + sugs.length) % sugs.length);
        return;
      }
      if (ev.key === 'Tab' || ev.key === 'Enter') {
        ev.preventDefault();
        this.applySuggestion(sugs[this.selectedIndex()] || sugs[0]);
        return;
      }
      if (ev.key === 'Escape') {
        ev.preventDefault();
        this.suggestions.set([]);
        return;
      }
    }

    // 2. Ctrl+Space manual trigger autocomplete
    if ((ev.ctrlKey || ev.metaKey) && ev.code === 'Space') {
      ev.preventDefault();
      this.updateCompletions(ta, true);
      return;
    }

    // 3. Ctrl+/ toggle line comment
    if ((ev.ctrlKey || ev.metaKey) && ev.key === '/') {
      ev.preventDefault();
      this.toggleComment(ta);
      return;
    }

    // 4. Tab / Shift+Tab indentation
    if (ev.key === 'Tab') {
      ev.preventDefault();
      this.handleIndent(ta, ev.shiftKey);
      return;
    }

    // 5. Smart Enter auto-indent (and expand `{ | }`)
    if (ev.key === 'Enter') {
      ev.preventDefault();
      this.handleEnter(ta);
      return;
    }

    // 6. Auto-close brackets & quotes
    if (AUTO_PAIRS[ev.key] && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const closing = AUTO_PAIRS[ev.key];
      // Skip over existing closing quote if cursor is right before it
      if ((ev.key === '"' || ev.key === "'") && start === end && ta.value[start] === ev.key) {
        ev.preventDefault();
        ta.setSelectionRange(start + 1, start + 1);
        return;
      }
      ev.preventDefault();
      const selected = ta.value.slice(start, end);
      this.replaceRange(ta, start, end, ev.key + selected + closing, start + 1 + selected.length);
      if (ev.key === '"' || ev.key === "'") {
        this.updateCompletions(ta, false);
      }
    }
  }

  private updateCompletions(ta: HTMLTextAreaElement, force: boolean): void {
    const pos = ta.selectionStart;
    const before = ta.value.slice(0, pos);

    // Context A: inside field-key string arg like val("..."), show("..."), hide("..."), has("...")
    const fieldCall = /(?:val|num|has|show|hide|setVisible|setRequired|setLabel|setOptions|setValue)\(\s*["']([a-zA-Z0-9_-]*)$/.exec(
      before
    );
    if (fieldCall && this.knownFields.length) {
      const prefix = fieldCall[1].toLowerCase();
      const matches: CompletionItem[] = this.knownFields
        .filter((k) => !prefix || k.toLowerCase().includes(prefix))
        .map((k) => ({ label: k, kind: 'field', detail: 'once 中注册的字段', insert: k }));
      this.replaceStart = pos - fieldCall[1].length;
      this.replaceEnd = pos;
      this.suggestions.set(matches.slice(0, 8));
      this.selectedIndex.set(0);
      return;
    }

    // Context B: identifier prefix completion
    const wordMatch = /([a-zA-Z_][a-zA-Z0-9_]*)$/.exec(before);
    const prefix = wordMatch ? wordMatch[1] : '';
    if (!force && prefix.length < 1) {
      this.suggestions.set([]);
      return;
    }

    const pool =
      this.mode === 'once'
        ? [...ONCE_COMPLETIONS, ...CHANGED_COMPLETIONS.filter((c) => c.kind === 'kw')]
        : [...CHANGED_COMPLETIONS, ...ONCE_COMPLETIONS];
    const lp = prefix.toLowerCase();
    const matches = pool
      .filter((item) => !lp || item.label.toLowerCase().startsWith(lp) || item.label.toLowerCase().includes(lp))
      .sort((a, b) => {
        const as = a.label.toLowerCase().startsWith(lp) ? 0 : 1;
        const bs = b.label.toLowerCase().startsWith(lp) ? 0 : 1;
        return as - bs || a.label.localeCompare(b.label);
      })
      .slice(0, 8);

    this.replaceStart = pos - prefix.length;
    this.replaceEnd = pos;
    this.suggestions.set(matches);
    this.selectedIndex.set(0);
  }

  applySuggestion(item: CompletionItem): void {
    const ta = this.taRef.nativeElement;
    const cursor =
      item.cursorOffset !== undefined
        ? this.replaceStart + item.cursorOffset
        : this.replaceStart + item.insert.length;
    this.replaceRange(ta, this.replaceStart, this.replaceEnd, item.insert, cursor);
    this.suggestions.set([]);
  }

  private handleIndent(ta: HTMLTextAreaElement, outdent: boolean): void {
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const val = ta.value;

    if (start === end && !outdent) {
      this.replaceRange(ta, start, end, '  ', start + 2);
      return;
    }

    const lineStart = val.lastIndexOf('\n', start - 1) + 1;
    const block = val.slice(lineStart, end);
    const lines = block.split('\n');
    const updated = lines
      .map((line) => {
        if (outdent) return line.startsWith('  ') ? line.slice(2) : line.replace(/^\t/, '');
        return '  ' + line;
      })
      .join('\n');
    this.replaceRange(ta, lineStart, end, updated, lineStart + updated.length);
  }

  private handleEnter(ta: HTMLTextAreaElement): void {
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const val = ta.value;
    const lineStart = val.lastIndexOf('\n', start - 1) + 1;
    const curLine = val.slice(lineStart, start);
    const indent = /^(\s*)/.exec(curLine)?.[1] || '';
    const prevChar = val[start - 1];
    const nextChar = val[end];

    if ((prevChar === '{' && nextChar === '}') || (prevChar === '[' && nextChar === ']')) {
      const insert = `\n${indent}  \n${indent}`;
      this.replaceRange(ta, start, end, insert, start + indent.length + 3);
      return;
    }
    const extra = prevChar === '{' || prevChar === '[' ? '  ' : '';
    const insert = `\n${indent}${extra}`;
    this.replaceRange(ta, start, end, insert, start + insert.length);
  }

  private toggleComment(ta: HTMLTextAreaElement): void {
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const val = ta.value;
    const lineStart = val.lastIndexOf('\n', start - 1) + 1;
    const lineEndIdx = val.indexOf('\n', end);
    const lineEnd = lineEndIdx === -1 ? val.length : lineEndIdx;
    const lines = val.slice(lineStart, lineEnd).split('\n');
    const allCommented = lines.every((l) => /^\s*\/\//.test(l));
    const updated = lines
      .map((l) => (allCommented ? l.replace(/^(\s*)\/\/\s?/, '$1') : `// ${l}`))
      .join('\n');
    this.replaceRange(ta, lineStart, lineEnd, updated, lineStart + updated.length);
  }

  private replaceRange(
    ta: HTMLTextAreaElement,
    start: number,
    end: number,
    text: string,
    newCursor: number
  ): void {
    const nextVal = ta.value.slice(0, start) + text + ta.value.slice(end);
    ta.value = nextVal;
    this.value = nextVal;
    this.valueChange.emit(nextVal);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(newCursor, newCursor);
    });
  }
}
