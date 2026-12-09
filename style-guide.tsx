import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import Tag from "./components/ui/Tag";
import Tabs from "./components/ui/Tabs";
import Segmented from "./components/ui/Segmented";
import Checkbox from "./components/ui/Checkbox";
import Button from "./components/ui/Button";
import Input from "./components/ui/Input";

const BRAND = [
  { name: "天蓝", token: "--color-brand-sky", base: "#38bdf8" },
  { name: "正蓝", token: "--color-brand-blue", base: "#3b82f6" },
  { name: "靛蓝", token: "--color-brand-indigo", base: "#6366f1" },
  { name: "紫罗兰", token: "--color-brand-violet", base: "#a855f7" },
  { name: "玫粉", token: "--color-brand-pink", base: "#ec4899" },
  { name: "翡翠", token: "--color-brand-emerald", base: "#10b981" },
  { name: "琥珀", token: "--color-brand-amber", base: "#f59e0b" },
];
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900];
const neutrals = [
  ["--color-canvas", "#fafcff", "画布"],
  ["white", "#ffffff", "卡片/弹窗"],
  ["gray-50", "#fafafa", "浅底/表头"],
  ["gray-100", "#f5f5f5", "槽/选中浅底"],
  ["--color-border-soft", "#e8edf5", "卡片描边"],
  ["gray-200", "#e5e5e5", "通用边框"],
  ["gray-300", "#d4d4d4", "悬停边框"],
  ["gray-400", "#a3a3a3", "占位"],
  ["gray-500", "#737373", "次要文字"],
  ["gray-600", "#525252", "表单说明"],
  ["gray-700", "#404040", "常规文字"],
  ["gray-900", "#171717", "标题/主按钮"],
];

function mix(base: string, step: number) {
  if (step === 500) return base;
  if (step < 500) {
    const pct: Record<number, number> = { 50: 5, 100: 10, 200: 22, 300: 36, 400: 55 };
    return `color-mix(in oklab, ${base} ${pct[step]}%, white)`;
  }
  const pct: Record<number, number> = { 600: 12, 700: 28, 800: 44, 900: 58 };
  return `color-mix(in oklab, ${base} ${100 - pct[step]}%, black)`;
}
function tint(base: string, pct: number) {
  return `color-mix(in oklab, ${base} ${pct}%, white)`;
}

function Section({ id, title, desc, children }: { id: string; title: string; desc: string; children: React.ReactNode }) {
  return (
    <section id={id} className="surface-card p-5 md:p-6">
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
        <p className="mt-1 text-xs leading-5 text-gray-500">{desc}</p>
      </div>
      {children}
    </section>
  );
}
function Label({ children }: { children: React.ReactNode }) {
  return <div className="mb-2 text-xs font-medium text-gray-500">{children}</div>;
}

function BoardDemo() {
  const cols = [
    { name: "重点跟进", color: "#38bdf8", icon: "★", people: ["陈女士", "李先生"] },
    { name: "剪辑", color: "#10b981", icon: "✎", people: [] },
    { name: "颜色", color: "#f59e0b", icon: "◉", people: [] },
    { name: "未分类", color: "#737373", icon: "·", people: [] },
  ];
  return (
    <div className="grid gap-3 md:grid-cols-4">
      {cols.map((col) => (
        <div key={col.name} className="surface-card overflow-hidden" style={{ ["--category-color" as string]: col.color }}>
          <div
            className="flex items-center gap-2 border-b border-gray-100 px-3 py-2.5 text-sm font-semibold"
            style={{ background: `linear-gradient(180deg, ${tint(col.color, 14)} 0%, #fff 100%)` }}
          >
            <span className="grid h-6 w-6 place-items-center rounded-md text-xs text-white" style={{ background: col.color }}>{col.icon}</span>
            {col.name}
            <Tag>{col.people.length || 0}</Tag>
          </div>
          <div className="space-y-2 p-3">
            {col.people.length ? col.people.map((p) => (
              <div key={p} className="surface-flat p-2.5 text-sm">
                {p}
                <div className="mt-1.5 rounded-md p-2 text-xs text-gray-700" style={{ background: tint(col.color, 7) }}>
                  孩子有团险，再买会重复吗？
                </div>
              </div>
            )) : <div className="py-6 text-center text-xs text-gray-400">暂无联系人</div>}
          </div>
        </div>
      ))}
    </div>
  );
}

function HeaderDemo() {
  const [tab, setTab] = useState("leads");
  return (
    <div className="surface-card overflow-hidden">
      <div className="flex flex-wrap items-center gap-4 px-5 py-3">
        <Tabs ariaLabel="示例工作台视图" value={tab} onChange={setTab} items={[{ id: "leads", label: "跟进线索" }, { id: "categories", label: "客户分类" }]} />
        <Button variant="plain" className="followup-rules-action">提醒规则</Button>
        <div className="ml-auto flex items-center gap-2">
          <Button variant="secondary">导入录音</Button>
          <Button variant="secondary">导入聊天</Button>
          <Button variant="primary">更新线索</Button>
        </div>
      </div>
    </div>
  );
}

function App() {
  const [seg, setSeg] = useState("all");
  const [segMd, setSegMd] = useState("leads");
  const [checks, setChecks] = useState({ a: true, b: false });
  const [tags, setTags] = useState(["医疗险", "重点跟进"]);

  return (
    <div className="min-h-screen bg-canvas">
      <header className="mx-auto max-w-6xl px-5 pb-2 pt-8">
        <h1 className="text-xl font-semibold text-gray-900">保宝 · 设计规范总览</h1>
        <p className="mt-2 max-w-3xl text-xs leading-5 text-gray-500">
          2026-12-09 定稿：清透冷调配色、四级表面层级、公共控件唯一实现、单行一级 Tab 头部、分类看板循环色。本页直接使用项目真实 token 与公共组件渲染，改 token 这里会同步变化。
        </p>
        <nav className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
          {[["colors", "颜色"], ["surfaces", "表面层级"], ["type", "字体层级"], ["controls", "控件"], ["header", "页面头部"], ["board", "分类看板"], ["mobile", "手机"]].map(([id, label]) => (
            <a key={id} href={`#${id}`} className="hover:text-gray-900">{label}</a>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl space-y-4 px-5 py-6">
        <Section id="colors" title="颜色" desc="画布 #FAFCFF + 七色主色 + 语义色。色阶不写死，用 oklab 混白/混黑派生；标签底色 13–16% 混白，KPI 淡底 9–10%，看板渐变 14%，记录块 7%。">
          <Label>中性色与画布</Label>
          <div className="mb-5 grid grid-cols-2 gap-2 md:grid-cols-6">
            {neutrals.map(([token, value, use]) => (
              <div key={token} className="rounded-lg border border-gray-100 p-2">
                <div className="h-10 w-full rounded-md border border-black/5" style={{ background: value }} />
                <div className="mt-1.5 text-xs font-medium text-gray-900">{use}</div>
                <div className="font-mono text-xs text-gray-400">{value}</div>
                <div className="truncate font-mono text-xs text-gray-400">{token}</div>
              </div>
            ))}
          </div>
          <Label>七色主色 · 50–900</Label>
          <div className="space-y-1.5">
            {BRAND.map((c) => (
              <div key={c.token} className="flex items-center gap-2">
                <div className="w-20 text-xs text-gray-700">{c.name}</div>
                <div className="grid flex-1 grid-cols-10 gap-1">
                  {STEPS.map((s) => (
                    <div key={s} className="h-7 rounded" style={{ background: mix(c.base, s) }} title={`${s} ${mix(c.base, s)}`} />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-4 text-xs text-gray-600">
            <span className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: "#3b82f6" }} />强调 #3b82f6</span>
            <span className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: "#10b981" }} />成功 #10b981</span>
            <span className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: "#e11d48" }} />危险 #e11d48</span>
            <span className="text-gray-500">主操作永远是黑色。</span>
          </div>
        </Section>

        <Section id="surfaces" title="表面层级" desc="只有画布卡片和浮层有投影；卡片与弹窗内部用灰底或白底无影的嵌入块，层级靠画布/卡片/灰底三层表达。">
          <div className="rounded-xl bg-canvas p-4">
            <div className="grid gap-3 md:grid-cols-4">
              <div className="surface-card p-4">
                <div className="text-sm font-medium">画布卡片</div>
                <p className="mt-1 text-xs text-gray-500">白底 + border-soft + 12px + shadow-card</p>
                <code className="mt-2 block text-xs text-gray-400">.surface-card</code>
              </div>
              <div className="surface-card surface-card-interactive p-4">
                <div className="text-sm font-medium">可点卡片</div>
                <p className="mt-1 text-xs text-gray-500">悬停边框加深 + 阴影加深</p>
                <code className="mt-2 block text-xs text-gray-400">.surface-card-interactive</code>
              </div>
              <div className="surface-inset p-4">
                <div className="text-sm font-medium">嵌入块</div>
                <p className="mt-1 text-xs text-gray-500">灰底无投影，用于弹窗内分组</p>
                <code className="mt-2 block text-xs text-gray-400">.surface-inset</code>
              </div>
              <div className="surface-flat p-4">
                <div className="text-sm font-medium">嵌入数据区</div>
                <p className="mt-1 text-xs text-gray-500">白底无投影，用于弹窗内表格/数据卡</p>
                <code className="mt-2 block text-xs text-gray-400">.surface-flat</code>
              </div>
            </div>
            <div className="mt-4 rounded-lg border border-dashed border-gray-300 p-3 text-xs text-gray-500">
              浮层（弹窗/popover/批量条）保留自身阴影：12px 圆角 + shadow-2xl；不套卡片样式。
            </div>
          </div>
        </Section>

        <Section id="type" title="字体层级与圆角阴影" desc="四级字号从 18 到 12；圆角 md 6 / lg 8 / 2xl 12；阴影只有卡片、悬停、浮层三档。">
          <div className="space-y-2">
            <div className="text-lg font-semibold">18/28 页面标题 · 保宝</div>
            <div className="text-base font-semibold">16/24 弹窗标题</div>
            <div className="text-sm">14/20 正文、表格、表单值</div>
            <div className="text-xs text-gray-500">12/16 字段标签、辅助说明</div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-gray-600">
            {[["md 6", "rounded-md"], ["lg 8", "rounded-lg"], ["2xl 12", "rounded-2xl"]].map(([label, cls]) => (
              <span key={label} className={`inline-flex h-9 items-center border border-gray-200 px-3 ${cls}`}>{label}</span>
            ))}
            <span className="inline-flex h-9 items-center rounded-md border border-gray-200 bg-white px-3 shadow-[var(--shadow-card)]">card shadow</span>
            <span className="inline-flex h-9 items-center rounded-md border border-gray-200 bg-white px-3 shadow-[var(--shadow-card-hover)]">hover shadow</span>
          </div>
        </Section>

        <Section id="controls" title="控件" desc="标签、一级 Tab、分段、勾选、按钮、输入都只有一个公共实现；页面不再各自拼尺寸。">
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <Label>标签 Tag · 六色 + inverse</Label>
              <div className="flex flex-wrap gap-2">
                <Tag>成交客户</Tag>
                <Tag tone="blue">跟进中</Tag>
                <Tag tone="green">已成交</Tag>
                <Tag tone="amber">7 天内</Tag>
                <Tag tone="violet">核保中</Tag>
                <Tag tone="rose">已终止</Tag>
                <Tag tone="inverse">AI</Tag>
                <Tag tone="blue" onRemove={() => setTags(tags.filter((t) => t !== "医疗险"))}>医疗险</Tag>
              </div>
            </div>
            <div>
              <Label>一级 Tab（页面级）</Label>
              <Tabs ariaLabel="示例一级 Tab" value={segMd} onChange={setSegMd} items={[{ id: "leads", label: "跟进线索" }, { id: "categories", label: "客户分类" }]} />
              <p className="mt-2 text-xs text-gray-500">16px、选中黑字 + 2px 下划线；用于页面/模块切换。</p>
            </div>
            <div>
              <Label>分段筛选 Segmented</Label>
              <div className="flex flex-wrap items-center gap-3">
                <Segmented ariaLabel="示例筛选" value={seg} onChange={setSeg} options={[{ id: "all", label: "全部" }, { id: "following", label: "跟进中" }, { id: "idle", label: "暂未跟进" }]} />
                <Segmented size="md" kind="tab" ariaLabel="示例详情切换" value={segMd} onChange={setSegMd} options={[{ id: "leads", label: "跟进" }, { id: "categories", label: "资料" }, { id: "x", label: "保单" }]} />
              </div>
              <p className="mt-2 text-xs text-gray-500">灰槽 + 白底选中；手机等分占满，放不下才滚动且隐藏滚动条。</p>
            </div>
            <div>
              <Label>勾选 Checkbox · 16px</Label>
              <div className="flex flex-wrap items-center gap-5 text-sm">
                <label className="inline-flex items-center gap-2"><Checkbox checked={checks.a} onChange={(e) => setChecks({ ...checks, a: e.target.checked })} aria-label="示例勾选 A" />已勾选</label>
                <label className="inline-flex items-center gap-2"><Checkbox checked={checks.b} onChange={(e) => setChecks({ ...checks, b: e.target.checked })} aria-label="示例勾选 B" />未勾选</label>
                <label className="inline-flex items-center gap-2 text-gray-400"><Checkbox disabled aria-label="示例禁用" />禁用</label>
              </div>
            </div>
            <div>
              <Label>按钮</Label>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="primary">保存</Button>
                <Button variant="secondary">取消</Button>
                <Button variant="ghost">查看依据</Button>
                <Button variant="primary" disabled>不可用</Button>
              </div>
            </div>
            <div>
              <Label>输入</Label>
              <div className="grid gap-2">
                <Input placeholder="请输入客户姓名" aria-label="示例输入" />
                <Input type="date" aria-label="示例日期" />
              </div>
            </div>
          </div>
        </Section>

        <Section id="header" title="页面头部（单行 + 一级 Tab）" desc="页面标题不再单独占一行：一级 Tab 在左上角，提醒规则/管理分类紧随其后，主操作靠右且不收缩。AI 设置已移入账号设置菜单。">
          <HeaderDemo />
          <p className="mt-3 text-xs text-gray-500">缩放到 125%（约 1043px 宽）时头部仍单行：Tab 区优先压缩，按钮不换行、不竖排。</p>
        </Section>

        <Section id="board" title="分类看板" desc="分栏是画布卡片；头部按顺序循环规范色并叠同色浅渐变；栏内记录块去掉左侧黑杆，用同色最浅底；列内条目白底无影，避免阴影套阴影。">
          <BoardDemo />
        </Section>

        <Section id="mobile" title="手机 390×844 关键规则" desc="一级 Tab 等分占满无滚动条；分段筛选能放下就等宽；勾选 16px、命中区 44px；头部单行 36px 图标。">
          <div className="mx-auto w-[390px] max-w-full overflow-hidden rounded-2xl border border-gray-200 bg-white">
            <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-2">
              <span className="text-lg text-gray-500">☰</span>
              <Tabs ariaLabel="手机示例视图" value={segMd} onChange={setSegMd} items={[{ id: "leads", label: "跟进线索" }, { id: "categories", label: "客户分类" }]} />
            </div>
            <div className="grid grid-cols-2 gap-2 p-3">
              {[["1", "项", "逾期待办", "#e11d48"], ["0", "项", "今日待办", "#3b82f6"], ["1", "人", "值得跟进", "#737373"], ["1", "人", "可以激活", "#10b981"]].map(([n, u, l, c]) => (
                <div key={l} className="surface-card flex items-start justify-between p-3">
                  <div>
                    <div className="text-xl font-semibold" style={{ color: c }}>{n}<span className="ml-0.5 text-xs text-gray-500">{u}</span></div>
                    <div className="mt-1 text-xs text-gray-500">{l}</div>
                  </div>
                  <span className="grid h-7 w-7 place-items-center rounded-lg text-xs" style={{ background: tint(c, 10), color: c }}>●</span>
                </div>
              ))}
            </div>
            <div className="px-3 pb-3">
              <Segmented ariaLabel="手机示例筛选" value={seg} onChange={setSeg} options={[{ id: "all", label: "全部" }, { id: "following", label: "跟进中" }, { id: "contacted", label: "已沟通" }, { id: "idle", label: "暂未跟进" }]} />
            </div>
          </div>
        </Section>

        <p className="pb-10 text-center text-xs text-gray-400">规范原文见 design.md，token 全表见 docs/design-tokens.md</p>
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
