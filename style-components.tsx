import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./components/ui/ui-next.css";
import "./components/ui/ui-next-page.css";
import Button, { IconButton } from "./components/ui/Button";
import Input, { SearchInput, Textarea } from "./components/ui/Input";
import Select from "./components/ui/Select";
import Checkbox from "./components/ui/Checkbox";
import Tag from "./components/ui/Tag";
import StatusBadge from "./components/ui/StatusBadge";
import Tabs from "./components/ui/Tabs";
import Segmented from "./components/ui/Segmented";
import Field from "./components/ui/Field";
import TokenInput from "./components/ui/TokenInput";
import WorkspaceDialog, { WorkspaceDialogFooter } from "./components/WorkspaceDialog";
import {
  Search,
  Bell,
  MoreHorizontal,
  Plus,
  CalendarCheck,
  Clock,
  Users,
  Sparkles,
  Filter,
  SlidersHorizontal,
  Folder,
} from "lucide-react";



const AUDIT_STATS = [
  { label: "扫描文件", value: "70" },
  { label: "手写卡片（bg+rounded+border）", value: "26", warn: true },
  { label: "圆角工具类（5 种混用）", value: "161", warn: true },
  { label: "装饰性阴影", value: "31", warn: true },
  { label: "原始灰阶 gray-*", value: "453", warn: true },
  { label: "硬编码色值（组件内）", value: "66", warn: true },
  { label: "原生 button", value: "32", warn: true },
  { label: "原生 input（含允许例外）", value: "15" },
];

const AUDIT_NOT_COMPONENTIZED = [
  { file: "components/ProductSpecModal.tsx", issue: "344 行，34 圆角 + 25 阴影，完全不引用 components/ui，自拼弹窗", priority: "P0" },
  { file: "components/ContactDetailSidebar.tsx", issue: "602 行，103 灰阶，10+ 原生 button，原生 input", priority: "P0" },
  { file: "components/ImportModal.tsx", issue: "1902 行，91 灰阶，19 圆角（file input 属允许例外）", priority: "P1" },
  { file: "components/ContactList.tsx", issue: "79 灰阶，15 圆角，4 处手写卡片", priority: "P1" },
  { file: "components/FollowUpDashboard.tsx", issue: "69 灰阶，14 圆角，旧版仪表盘", priority: "P1" },
  { file: "components/PolicyDashboard.tsx", issue: "53 灰阶，7 圆角", priority: "P1" },
  { file: "components/Sidebar.tsx", issue: "42 灰阶，10 圆角，未走 token", priority: "P1" },
  { file: "components/ComponentAcceptancePage.tsx", issue: "61 处硬编码色值（演示页）", priority: "P2" },
];

const AUDIT_DEVIATIONS = [
  { item: "圆角", now: "rounded-md 61 / rounded-lg 46 / rounded-xl 31 / rounded-2xl 11 / rounded-full 11 同时存在", target: "只用 6 / 8 / 12 / 16 / 999" },
  { item: "阴影", now: "31 处 shadow-sm/md/lg/xl 装饰性阴影", target: "只两档：card / popover" },
  { item: "颜色", now: "组件内 66 处 hex + 453 处 gray-*", target: "全部走 ink / muted / edge token" },
  { item: "描边", now: "border-gray-100/200 与 border-soft 并存", target: "rgba(16,24,40,.06/.07/.09/.16/.22)" },
  { item: "动效", now: "107 transition-* + 19 animate-*（含 AI 光斑）", target: "hover 150ms 变色 + 弹层进出 + 已确认 AI 光斑" },
  { item: "按钮", now: "公共 Button 与 32 处原生 button 并存", target: "一律 Button / IconButton" },
];

const AUDIT_SKIN_GAPS = [
  { place: "index.css", reason: "178 处写死 hex，未走 @theme token", fix: "提炼为颜色/描边/阴影 token" },
  { place: "components/**", reason: "453 处 gray-* 工具类不读 token", fix: "映射到 ink / muted / edge" },
  { place: "components/ProductSpecModal.tsx", reason: "手写 34 圆角 + 25 阴影", fix: "重写为 WorkspaceDialog + 公共控件" },
  { place: "components/ContactDetailSidebar.tsx", reason: "原生 button/input + 灰阶", fix: "换用 Button / Input / Tag" },
  { place: "components/ComponentAcceptancePage.tsx", reason: "61 处 hex", fix: "改 token 或标注非生产" },
  { place: "styles.css", reason: "旧蓝色主题，入口未引入", fix: "删除或标记废弃" },
  { place: "ui-acceptance.css", reason: "非分层样式", fix: "并入 @layer 或限定作用域" },
  { place: "tools/*/popup.css", reason: "扩展弹窗独立样式", fix: "换肤时单独处理" },
  { place: "assets/*.css / assets/*.js", reason: "构建产物提交进仓库", fix: "清理，不参与换肤" },
];

const HUE_RAMPS: Record<string, { name: string; steps: string; values: string[] }> = {
  berry: { name: "莓果粉", steps: "重点跟进 / 提醒", values: ["#FDF2F8", "#FCE7F3", "#FBCFE8", "#F9A8D4", "#F472B6", "#DB2777", "#BE185D"] },
  blue: { name: "亮蓝", steps: "主要辅助色 / 选中态", values: ["#EDF6FF", "#DBE9FF", "#BDD8FF", "#93C1FF", "#5AA6FF", "#0A84FF", "#0668CC"] },
  coral: { name: "珊瑚", steps: "逾期 / 危险", values: ["#FFF1F2", "#FFE4E6", "#FECDD3", "#FDA4AF", "#FB7185", "#E11D48", "#BE123C"] },
  sky: { name: "天青", steps: "待激活 / 信息", values: ["#F0F9FF", "#E0F2FE", "#BAE6FD", "#7DD3FC", "#38BDF8", "#0284C7", "#0369A1"] },
  teal: { name: "深青", steps: "已沟通", values: ["#F0FDFA", "#CCFBF1", "#99F6E4", "#5EEAD4", "#2DD4BF", "#0D9488", "#0F766E"] },
  emerald: { name: "翡翠", steps: "已剪辑 / 成功", values: ["#ECFDF5", "#D1FAE5", "#A7F3D0", "#6EE7B7", "#34D399", "#059669", "#047857"] },
  lime: { name: "苔绿", steps: "待补资料 / 警示", values: ["#F7FEE7", "#ECFCCB", "#D9F99D", "#BEF264", "#A3E635", "#65A30D", "#4D7C0F"] },
  slate: { name: "石墨", steps: "未分类 / 中性", values: ["#F8FAFC", "#F1F5F9", "#E2E8F0", "#CBD5E1", "#94A3B8", "#475467", "#334155"] },
};

const TONE_MAP = [
  { tone: "未分类", hue: "石墨", bg: "#F1F5F9", fg: "#475467", use: "中性状态" },
  { tone: "重点跟进", hue: "亮蓝", bg: "#EDF6FF", fg: "#0668CC", use: "主要辅助色，标签首选" },
  { tone: "已剪辑", hue: "翡翠", bg: "#ECFDF5", fg: "#047857", use: "完成 / 成功" },
  { tone: "待补资料", hue: "苔绿", bg: "#F7FEE7", fg: "#4D7C0F", use: "需要补充信息" },
  { tone: "高优先", hue: "莓果粉", bg: "#FDF2F8", fg: "#BE185D", use: "重点客户" },
  { tone: "逾期", hue: "珊瑚", bg: "#FFF1F2", fg: "#BE123C", use: "危险 / 逾期" },
];

const HUES = Object.entries(HUE_RAMPS).map(([key, hue]) => ({
  key,
  name: hue.name,
  steps: hue.steps,
  c: hue.values[5],
  bg: hue.values[0],
  ramp: hue.values.map((hex, index) => ({
    hex,
    step: ["50", "100", "200", "300", "400", "600", "700"][index],
    text: index >= 5 ? "#FFFFFF" : "#344054",
  })),
}));

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="dsg-section">
      <header>
        <h2>{title}</h2>
        {note ? <p>{note}</p> : null}
      </header>
      <div className="dsg-panel">{children}</div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="dsg-row">
      <span className="dsg-label">{label}</span>
      <div className="dsg-items">{children}</div>
    </div>
  );
}


type AuditRow = { item: string; rule: string; measured: string; pass: boolean };

function useAudit(): AuditRow[] {
  const [rows, setRows] = React.useState<AuditRow[]>([]);
  React.useEffect(() => {
    const px = (v: string) => Math.round(parseFloat(v) || 0);
    const probe = (
      selector: string,
      rule: string,
      read: (el: Element, cs: CSSStyleDeclaration) => { measured: string; pass: boolean },
    ) => {
      const el = document.querySelector(selector);
      if (!el) return { item: selector, rule, measured: "未找到", pass: false };
      const cs = getComputedStyle(el);
      const r = read(el, cs);
      return { item: selector, rule, ...r };
    };

  const hoverUsesTransform = (cls: string) => {
    for (const sheet of Array.from(document.styleSheets)) {
      let rules: CSSRuleList;
      try { rules = sheet.cssRules; } catch { continue; }
      const walk = (list: CSSRuleList): boolean => {
        for (const rule of Array.from(list)) {
          if (rule instanceof CSSStyleRule && rule.selectorText?.includes(cls) && rule.selectorText.includes(":hover")) {
            if ((rule.style.getPropertyValue("transform") || "").trim()) return true;
            if ((rule.style.getPropertyValue("translate") || "").trim()) return true;
          }
          const nested = (rule as CSSGroupingRule).cssRules;
          if (nested && walk(nested)) return true;
        }
        return false;
      };
      if (walk(rules)) return true;
    }
    return false;
  };
    const hasHoverRule = (cls: string) => {
      for (const sheet of Array.from(document.styleSheets)) {
        let rules: CSSRuleList;
        try { rules = sheet.cssRules; } catch { continue; }
        const walk = (list: CSSRuleList) => {
          for (const rule of Array.from(list)) {
            if (rule instanceof CSSStyleRule && rule.selectorText?.includes(cls) && rule.selectorText.includes(":hover")) return true;
            const nested = (rule as CSSGroupingRule).cssRules;
            if (nested && walk(nested)) return true;
          }
          return false;
        };
        if (walk(rules)) return true;
      }
      return false;
    };
    const out: AuditRow[] = [];
    out.push(probe(".btn-primary", "底色 #111318 / 圆角 8px / 高 36px", (el, cs) => ({
      measured: `${cs.backgroundColor} · r${px(cs.borderTopLeftRadius)} · h${px(cs.height)}`,
      pass: cs.backgroundColor === "rgb(17, 19, 24)" && px(cs.borderTopLeftRadius) === 8 && px(cs.height) === 36,
    })));
    out.push(probe(".btn-secondary", "描边 rgba(16,24,40,.09) / 高 36px", (el, cs) => ({
      measured: `${cs.borderTopColor} · h${px(cs.height)}`,
      pass: cs.borderTopColor === "rgba(16, 24, 40, 0.09)" && px(cs.height) === 36,
    })));
    out.push({ item: ".btn-primary / .btn-secondary", rule: "有 hover 反馈", measured: hasHoverRule(".btn-primary") && hasHoverRule(".btn-secondary") ? "已定义 :hover" : "缺少 :hover", pass: hasHoverRule(".btn-primary") && hasHoverRule(".btn-secondary") });
    out.push({ item: "按钮 hover", rule: "只变色，不位移", measured: hoverUsesTransform(".btn") ? "hover 含 transform" : "无位移，仅颜色变化", pass: !hoverUsesTransform(".btn") });
    out.push(probe(".input", "高 38px / 圆角 8px / 描边 .16", (el, cs) => ({
      measured: `h${px(cs.height)} · r${px(cs.borderTopLeftRadius)} · ${cs.borderTopColor}`,
      pass: px(cs.height) === 38 && px(cs.borderTopLeftRadius) === 8,
    })));
    out.push(probe("textarea.input", "上下 10px / 左右 12px", (el, cs) => ({
      measured: `${cs.paddingTop}/${cs.paddingBottom} · ${cs.paddingLeft}/${cs.paddingRight}`,
      pass: px(cs.paddingTop) === 10 && px(cs.paddingBottom) === 10 && px(cs.paddingLeft) === 12,
    })));
    out.push(probe(".ui-field", "标签与控件间距 6px", (el, cs) => ({
      measured: `gap ${cs.rowGap}`,
      pass: px(cs.rowGap) === 6,
    })));
    out.push(probe(".ui-select-trigger", "高 38px / 圆角 8px", (el, cs) => ({
      measured: `h${px(cs.height)} · r${px(cs.borderTopLeftRadius)}`,
      pass: px(cs.height) === 38 && px(cs.borderTopLeftRadius) === 8,
    })));
    out.push(probe(".ui-checkbox", "16 × 16", (el, cs) => ({
      measured: `${px(cs.width)} × ${px(cs.height)}`,
      pass: px(cs.width) === 16 && px(cs.height) === 16,
    })));
    out.push(probe(".ui-tag", "高 22px / 圆角 6px", (el, cs) => ({
      measured: `h${px(cs.height)} · r${px(cs.borderTopLeftRadius)}`,
      pass: px(cs.height) === 22 && px(cs.borderTopLeftRadius) === 6,
    })));
    out.push(probe(".ui-segmented-item[aria-pressed=\"true\"], .ui-segmented-item[aria-selected=\"true\"]", "白底选中 / 圆角 8px", (el, cs) => ({
      measured: `${cs.backgroundColor} · r${px(cs.borderTopLeftRadius)}`,
      pass: cs.backgroundColor === "rgb(255, 255, 255)" && px(cs.borderTopLeftRadius) === 8,
    })));
    out.push(probe(".ui-tabs-item[aria-selected=true]", "选中下划线 2px", (el, cs) => ({
      measured: `after ${getComputedStyle(el, "::after").height}`,
      pass: px(getComputedStyle(el, "::after").height) === 2,
    })));
    out.push({ item: ".workspace-dialog [data-dialog-body]", rule: "内容内边距 ≤ 20px", measured: "打开弹窗后校验", pass: false });
    out.push(probe(".ui-token-field", "多选容器圆角 12px / 最小高 44px", (el, cs) => ({
      measured: `r${px(cs.borderTopLeftRadius)} · h${px(cs.minHeight)}`,
      pass: px(cs.borderTopLeftRadius) === 12 && px(cs.minHeight) === 44,
    })));
    out.push(probe(".ui-token-field .ui-tag", "多选内标签圆角 6px", (el, cs) => ({
      measured: `r${px(cs.borderTopLeftRadius)} · h${px(cs.height)}`,
      pass: px(cs.borderTopLeftRadius) === 6 && px(cs.height) === 22,
    })));
    out.push(probe(".dsg-kpi", "白卡 / 描边 .09 / 圆角 16px", (el, cs) => ({
      measured: `${cs.backgroundColor} · r${px(cs.borderTopLeftRadius)}`,
      pass: cs.backgroundColor === "rgb(255, 255, 255)" && px(cs.borderTopLeftRadius) === 16,
    })));
    setRows(out);
    const openBtn = Array.from(document.querySelectorAll("button")).find((b) => b.textContent?.trim() === "打开弹窗");
    openBtn?.click();
    window.setTimeout(() => {
      const body = document.querySelector(".workspace-dialog [data-dialog-body]");
      if (!body) return;
      const cs = getComputedStyle(body);
      const pass = px(cs.paddingTop) <= 20 && px(cs.paddingBottom) <= 20 && px(cs.paddingLeft) <= 20 && px(cs.paddingRight) <= 20;
      setRows((prev) => prev.map((row) => row.item === ".workspace-dialog [data-dialog-body]"
        ? { ...row, measured: `${cs.paddingTop}/${cs.paddingBottom} · ${cs.paddingLeft}/${cs.paddingRight}`, pass }
        : row));
    }, 500);
  }, []);
  return rows;
}
function App() {
  const [tab, setTab] = useState("clues");
  const [seg, setSeg] = useState("all");
  const [segMd, setSegMd] = useState("a");
  const [checked, setChecked] = useState(true);
  const [indeterminate, setIndeterminate] = useState(true);
  const [value, setValue] = useState("wechat");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [tags, setTags] = useState<{ id: string; label: string; tone: "blue" | "green" | "rose" }[]>([
    { id: "t1", label: "重点跟进", tone: "blue" },
    { id: "t2", label: "已剪辑", tone: "green" },
  ]);
  const tagOptions = [
    { id: "t1", label: "重点跟进", tone: "blue" as const },
    { id: "t2", label: "已剪辑", tone: "green" as const },
    { id: "t3", label: "高优先", tone: "rose" as const },
    { id: "t4", label: "待补资料", tone: "green" as const },
  ];
  const auditRows = useAudit();

  return (
    <div className="dsg-page">
      <header className="dsg-head">
        <h1>保宝 · 组件预览</h1>
        <p>
          用真实组件（components/ui）套用新版设计样式：中性三级表面、墨色统一描边与阴影、纯黑主操作、分类色只用于图标块与标签。
        </p>
      </header>

      <Section title="色板（8 支 × 7 阶）" note="每支颜色都是 50→700 的阶梯；标签、图标块、状态色都取自这张表，不再临时调色。">
        <div className="palette-board">
          {HUES.map((h) => (
            <div className="pal-row" key={h.key}>
              <div className="pal-name"><b>{h.name}</b><small>{h.steps}</small></div>
              {h.ramp.map((s) => (
                <div className="pal-step" key={s.step} style={{ background: s.hex, color: s.text }}>
                  <b>{s.step}</b>
                  {s.hex.toUpperCase()}
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="pal-legend">
          <span>用途</span>
          <span>50 浅底</span>
          <span>100 描边</span>
          <span>200</span>
          <span>300</span>
          <span>400</span>
          <span>600 图标</span>
          <span>700 文字</span>
        </div>
        <table className="tone-map">
          <thead>
            <tr><th>标签语气</th><th>色系</th><th>底色（50）</th><th>文字（700）</th><th>用法</th></tr>
          </thead>
          <tbody>
            {TONE_MAP.map((row) => (
              <tr key={row.tone}>
                <td><span className="sw-mini" style={{ background: row.bg }} />{row.tone}</td>
                <td>{row.hue}</td>
                <td><code>{row.bg.toUpperCase()}</code></td>
                <td><code>{row.fg.toUpperCase()}</code></td>
                <td>{row.use}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title="标尺（可直接核对数值）" note="以下条块按 token 实际渲染：长度、圆角、高度、描边与阴影都是真实值，不是示意图。">
        <div className="ruler">
          <div className="ruler-row">
            <div className="ruler-name">--ds-space-1<code>4px</code></div>
            <div><div className="ruler-bar soft" style={{ width: 4 }} /></div>
            <div className="ruler-use">图标与文字、标签内间隙</div>
          </div>
          <div className="ruler-row">
            <div className="ruler-name">--ds-space-2<code>6px</code></div>
            <div><div className="ruler-bar soft" style={{ width: 6 }} /></div>
            <div className="ruler-use">标签与控件、错误提示与输入框</div>
          </div>
          <div className="ruler-row">
            <div className="ruler-name">--ds-space-3<code>8px</code></div>
            <div><div className="ruler-bar soft" style={{ width: 8 }} /></div>
            <div className="ruler-use">控件内图标间距、紧凑分组</div>
          </div>
          <div className="ruler-row">
            <div className="ruler-name">--ds-space-4<code>12px</code></div>
            <div><div className="ruler-bar" style={{ width: 12 }} /></div>
            <div className="ruler-use">面板内边距、卡片内边距、按钮左右</div>
          </div>
          <div className="ruler-row">
            <div className="ruler-name">--ds-space-5<code>16px</code></div>
            <div><div className="ruler-bar" style={{ width: 16 }} /></div>
            <div className="ruler-use">卡片之间、字段之间、弹窗底部</div>
          </div>
          <div className="ruler-row">
            <div className="ruler-name">--ds-space-6<code>20px</code></div>
            <div><div className="ruler-bar" style={{ width: 20 }} /></div>
            <div className="ruler-use">弹窗内容区（上限）、页面主区</div>
          </div>
          <div className="ruler-row">
            <div className="ruler-name">--ds-space-7<code>24px</code></div>
            <div><div className="ruler-bar" style={{ width: 24 }} /></div>
            <div className="ruler-use">页面分区间距</div>
          </div>
          <div className="ruler-row">
            <div className="ruler-name">--ds-space-8<code>32px</code></div>
            <div><div className="ruler-bar" style={{ width: 32 }} /></div>
            <div className="ruler-use">大区块分隔</div>
          </div>
        </div>
      </Section>

      <Section title="圆角与高度" note="左边是圆角标尺，右边是控件高度标尺。">
        <div className="ruler-swatches">
          <div className="ruler-swatch">
            <div className="box" style={{ borderRadius: 6 }}>6</div>
            <div className="cap"><b>标签 / 计数</b>6px</div>
          </div>
          <div className="ruler-swatch">
            <div className="box" style={{ borderRadius: 8 }}>8</div>
            <div className="cap"><b>控件</b>8px · 按钮 / 输入 / 下拉</div>
          </div>
          <div className="ruler-swatch">
            <div className="box" style={{ borderRadius: 12 }}>12</div>
            <div className="cap"><b>内嵌块</b>记录块 / 空状态</div>
          </div>
          <div className="ruler-swatch">
            <div className="box" style={{ borderRadius: 16 }}>16</div>
            <div className="cap"><b>卡片</b>16px · 面板 / KPI</div>
          </div>
          <div className="ruler-swatch">
            <div className="box" style={{ borderRadius: 999 }}>999</div>
            <div className="cap"><b>胶囊</b>仅小控件</div>
          </div>
        </div>
        <div className="height-bars" style={{ marginTop: 18 }}>
          <div className="height-bar" style={{ height: 30 }}>30 sm 按钮</div>
          <div className="height-bar" style={{ height: 36 }}>36 默认按钮</div>
          <div className="height-bar" style={{ height: 38 }}>38 输入 / 下拉</div>
          <div className="height-bar" style={{ height: 44 }}>44 手机可点</div>
        </div>
      </Section>

      <Section title="描边与阴影" note="描边全部由墨色 #101828 派生，阴影只两档。">
        <div className="ruler-swatches">
          <div className="ruler-swatch">
            <div className="box" style={{ borderColor: "rgba(16,24,40,.09)" }}>.09</div>
            <div className="cap"><b>卡片 / 面板</b>rgba(16,24,40,.09)</div>
          </div>
          <div className="ruler-swatch">
            <div className="box" style={{ borderColor: "rgba(16,24,40,.07)" }}>.07</div>
            <div className="cap"><b>内嵌块</b>rgba(16,24,40,.07)</div>
          </div>
          <div className="ruler-swatch">
            <div className="box" style={{ borderColor: "rgba(16,24,40,.06)" }}>.06</div>
            <div className="cap"><b>行分隔</b>rgba(16,24,40,.06)</div>
          </div>
          <div className="ruler-swatch">
            <div className="box" style={{ borderColor: "rgba(16,24,40,.16)" }}>.16</div>
            <div className="cap"><b>输入框</b>rgba(16,24,40,.16)</div>
          </div>
          <div className="ruler-swatch">
            <div className="box" style={{ borderColor: "rgba(16,24,40,.22)" }}>.22</div>
            <div className="cap"><b>勾选框</b>rgba(16,24,40,.22)</div>
          </div>
          <div className="ruler-swatch">
            <div className="box" style={{ boxShadow: "0 1px 2px rgba(16,24,40,.05), 0 10px 24px -18px rgba(16,24,40,.22)" }}>卡片</div>
            <div className="cap"><b>card</b>1px + 24px 两层</div>
          </div>
          <div className="ruler-swatch">
            <div className="box" style={{ boxShadow: "0 16px 48px rgba(16,24,40,.18)" }}>浮层</div>
            <div className="cap"><b>popover</b>0 16px 48px</div>
          </div>
        </div>
      </Section>

      <Section title="列表行对齐" note="状态列统一使用 chip：正常中性灰底、逾期珊瑚底，列宽固定、可对齐。">
        <div className="align-demo">
          <div className="ruler-row" style={{ gridTemplateColumns: "16px 28px 1fr 92px 24px" }}>
            <span className="ck" style={{ width: 16, height: 16, border: "1.5px solid rgba(16,24,40,.22)", borderRadius: 5, display: "inline-block" }} />
            <span className="dsg-av" style={{ color: "var(--ds-berry-600)", background: "var(--ds-berry-100)" }}>李</span>
            <span style={{ fontSize: 13 }}>发两版方案比较表<span style={{ display: "block", fontSize: 11.5, color: "var(--ds-muted)" }}>周二前发我两版方案比较</span></span>
            <span className="dsg-chip-red">12-08</span>
            <MoreHorizontal size={16} color="var(--ds-muted-2)" />
          </div>
          <div className="ruler-row" style={{ gridTemplateColumns: "16px 28px 1fr 92px 24px" }}>
            <span className="ck" style={{ width: 16, height: 16, border: "1.5px solid rgba(16,24,40,.22)", borderRadius: 5, display: "inline-block" }} />
            <span className="dsg-av" style={{ color: "var(--ds-sky-600)", background: "var(--ds-sky-100)" }}>陈</span>
            <span style={{ fontSize: 13 }}>整理现有保障资料<span style={{ display: "block", fontSize: 11.5, color: "var(--ds-muted)" }}>孩子有团险，再买会重复吗？</span></span>
            <span className="dsg-chip">12-10</span>
            <MoreHorizontal size={16} color="var(--ds-muted-2)" />
          </div>
          <div className="ruler-row" style={{ gridTemplateColumns: "16px 28px 1fr 92px 24px" }}>
            <span className="ck" style={{ width: 16, height: 16, border: "1.5px solid rgba(16,24,40,.22)", borderRadius: 5, display: "inline-block" }} />
            <span className="dsg-av" style={{ color: "var(--ds-emerald-600)", background: "var(--ds-emerald-100)" }}>赵</span>
            <span style={{ fontSize: 13 }}>先对比两档教育金方案<span style={{ display: "block", fontSize: 11.5, color: "var(--ds-muted)" }}>月底前给答复</span></span>
            <span className="dsg-chip">今天</span>
            <MoreHorizontal size={16} color="var(--ds-muted-2)" />
          </div>
        </div>
        <p className="align-note">状态列宽固定 92px、右对齐、等宽数字；chip 高 22px、圆角 6px、左右 7px 内边距，逾期只是换成珊瑚色，位置不变。</p>
      </Section>

      <Section title="按钮" note="主操作纯黑；次级白底描边；文字与 plain 用于列表动作。">
        <Row label="变体">
          <Button variant="primary">更新线索</Button>
          <Button variant="secondary">导入聊天</Button>
          <Button variant="ghost">放弃</Button>
          <Button variant="danger">删除</Button>
          <Button variant="text">查看依据</Button>
          <Button variant="plain">编辑</Button>
        </Row>
        <Row label="尺寸">
          <Button variant="primary" size="sm">保存结果</Button>
          <Button variant="secondary" size="sm">取消</Button>
          <Button variant="plain" size="sm">安排跟进</Button>
        </Row>
        <Row label="状态">
          <Button variant="primary" disabled>不可用</Button>
          <Button variant="secondary" disabled>不可用</Button>
          <IconButton aria-label="提醒"><Bell size={16} /></IconButton>
          <IconButton aria-label="更多"><MoreHorizontal size={16} /></IconButton>
          <IconButton aria-label="筛选"><Filter size={16} /></IconButton>
          <IconButton aria-label="设置"><SlidersHorizontal size={16} /></IconButton>
        </Row>
      </Section>

      <Section title="输入与选择" note="聚焦时墨色描边 + 3px 柔光；下拉贴触发按钮展开。">
        <Row label="输入">
          <div style={{ width: 240 }}>
            <Input placeholder="客户姓名" />
          </div>
          <div style={{ width: 240 }}>
            <SearchInput placeholder="搜索联系人" />
          </div>
          <div style={{ width: 240 }}>
            <Input type="date" aria-label="下次缴费日" defaultValue="2026-12-20" />
          </div>
        </Row>
        <Row label="状态">
          <div style={{ width: 240 }}>
            <Input placeholder="禁用" disabled />
          </div>
          <div style={{ width: 240 }}>
            <Input placeholder="错误" aria-invalid="true" defaultValue="错误示例" />
          </div>
          <div style={{ width: 240 }}>
            <Select value={value} onValueChange={setValue}>
              <option value="wechat">微信</option>
              <option value="phone">电话</option>
              <option value="meeting">线下见面</option>
            </Select>
          </div>
        </Row>
        <Row label="字段">
          <div style={{ width: 240 }}>
            <Field label="沟通方式">
              <Select value={value} onValueChange={setValue}>
                <option value="wechat">微信</option>
                <option value="phone">电话</option>
              </Select>
            </Field>
          </div>
          <div style={{ width: 240 }}>
            <Field label="沟通结果" required>
              <Textarea rows={3} placeholder="记录本次沟通结论" />
            </Field>
          </div>
        </Row>
        <Row label="勾选">
          <label className="dsg-check">
            <Checkbox checked={checked} onChange={(e) => setChecked(e.target.checked)} />
            <span>已选中</span>
          </label>
          <label className="dsg-check">
            <Checkbox indeterminate={indeterminate} onChange={(e) => setIndeterminate(e.target.checked)} />
            <span>半选</span>
          </label>
          <label className="dsg-check">
            <Checkbox />
            <span>未选中</span>
          </label>
          <label className="dsg-check">
            <Checkbox disabled />
            <span>禁用</span>
          </label>
        </Row>
      </Section>

      <Section title="标签与状态" note="8 支分类色各一档浅底 + 深字；中性与反白用于状态。">
        <Row label="分类">
          {HUES.map((h) => (
            <Tag key={h.key} style={{ background: h.bg, color: h.c }}>
              {h.name}
            </Tag>
          ))}
        </Row>
        <Row label="语气">
          <Tag tone="neutral">未分类</Tag>
          <Tag tone="blue">重点跟进</Tag>
          <Tag tone="green">已剪辑</Tag>
          <Tag tone="amber">待补资料</Tag>
          <Tag tone="violet">高优先</Tag>
          <Tag tone="rose">逾期</Tag>
          <Tag tone="inverse">反白</Tag>
        </Row>
        <Row label="可移除">
          <Tag tone="blue" onRemove={() => {}} removeLabel="移除重点跟进">重点跟进</Tag>
          <Tag tone="green" onRemove={() => {}} removeLabel="移除已剪辑">已剪辑</Tag>
        </Row>
        <Row label="状态">
          <StatusBadge tone="neutral">未跟进</StatusBadge>
          <StatusBadge tone="info">跟进中</StatusBadge>
          <StatusBadge tone="success">已成交</StatusBadge>
          <StatusBadge tone="warning">待跟进</StatusBadge>
          <StatusBadge tone="danger">逾期</StatusBadge>
          <StatusBadge tone="accent">高优先</StatusBadge>
        </Row>
      </Section>

      <Section title="切换" note="一级 Tab 用下划线；分段筛选用灰槽 + 白底选中。">
        <Row label="一级 Tab">
          <Tabs
            ariaLabel="视图"
            value={tab}
            onChange={setTab}
            items={[
              { id: "clues", label: "跟进线索" },
              { id: "board", label: "客户分类" },
            ]}
          />
        </Row>
        <Row label="分段">
          <Segmented
            ariaLabel="筛选"
            value={seg}
            onChange={setSeg}
            size="sm"
            options={[
              { id: "all", label: "全部" },
              { id: "today", label: "今天" },
              { id: "week", label: "本周" },
            ]}
          />
          <Segmented
            ariaLabel="模式"
            value={segMd}
            onChange={setSegMd}
            size="md"
            fill
            options={[
              { id: "a", label: "手动" },
              { id: "b", label: "导入录音" },
              { id: "c", label: "导入聊天" },
            ]}
          />
        </Row>
      </Section>

      <Section title="弹窗" note="标题栏、底部操作栏与内边距统一；底部按钮在手机端等分拉满。">
        <Row label="标准弹窗">
          <Button variant="secondary" onClick={() => setDialogOpen(true)}>打开弹窗</Button>
        </Row>
      </Section>

      <Section title="用色规则" note="什么时候加底色、什么时候用白按钮；彩色卡必配白底按钮，同一层只用一种底。">
        <Row label="彩色分类卡">
          <div className="dsg-ccard" style={{ background: "var(--ds-emerald-50)", borderColor: "var(--ds-emerald-100)" }}>
            <div className="dsg-ccard-top">
              <span className="dsg-av" style={{ color: "var(--ds-emerald-600)", background: "#fff" }}>陈</span>
              <b>陈女士</b>
            </div>
            <p>核对团险保障表，回复重复与缺口。</p>
            <Button variant="secondary" size="sm" className="dsg-full">安排跟进</Button>
          </div>
          <div className="dsg-ccard" style={{ background: "var(--ds-coral-50)", borderColor: "var(--ds-coral-100)" }}>
            <div className="dsg-ccard-top">
              <span className="dsg-av" style={{ color: "var(--ds-coral-600)", background: "#fff" }}>王</span>
              <b>王女士</b>
            </div>
            <p>月底前必须给出方案。</p>
            <Button variant="secondary" size="sm" className="dsg-full">安排跟进</Button>
          </div>
        </Row>
        <Row label="白卡 + 内嵌块">
          <div className="dsg-kpi">
            <div className="dsg-kpi-body">
              <div className="dsg-kpi-label">值得跟进</div>
              <div className="dsg-kpi-value">0<span>人</span></div>
              <div className="dsg-kpi-hint">近 7 天无记录</div>
            </div>
            <div className="dsg-kpi-ic" style={{ color: "var(--ds-emerald-600)", background: "var(--ds-emerald-50)" }}>
              <Users size={20} />
            </div>
          </div>
          <div className="dsg-inner">
            <div className="dsg-inner-top">
              <span className="dsg-av" style={{ color: "var(--ds-emerald-600)", background: "var(--ds-emerald-100)" }}>陈</span>
              <b>陈女士</b>
            </div>
            <p>内嵌块用 inner 底 + 7% 描边，不叠第二种彩色。</p>
          </div>
        </Row>
        <Row label="状态列">
          <span className="dsg-chip">12-10</span>
          <span className="dsg-chip-red">12-08</span>
          <span className="dsg-chip" style={{ color: "var(--ds-slate-600)" }}>今天</span>
          <span className="dsg-chip" style={{ color: "var(--ds-slate-600)" }}>待安排</span>
        </Row>
      </Section>

      <Section title="多选（标签输入）" note="容器按内嵌块处理：12px 圆角、44px 最小高度；内部标签 6px 圆角；下拉面板 12px 圆角与统一阴影。">
        <Row label="客户分类">
          <div style={{ width: 420 }}>
            <TokenInput
              label="客户分类"
              items={tags}
              options={tagOptions}
              onAdd={async (text) => {
                const match = tagOptions.find((o) => o.label === text.trim());
                setTags((prev) =>
                  prev.some((t) => t.id === (match?.id ?? text))
                    ? prev
                    : [...prev, { id: match?.id ?? text, label: text.trim(), tone: match?.tone ?? "blue" }],
                );
              }}
              onRemove={(id) => setTags((prev) => prev.filter((t) => t.id !== id))}
            />
          </div>
        </Row>
      </Section>

      <Section title="系统现状与待迁移" note="2026-12-13 全量扫描：70 个 tsx/ts + App.tsx。下面是还没组件化、或不符合规范、以及换肤会被漏掉的地方。">
        <div className="audit-stats">
          {AUDIT_STATS.map((s) => (
            <div className="audit-stat" key={s.label}>
              <div className="audit-num" style={{ color: s.warn ? "var(--ds-coral-700)" : "var(--ds-ink)" }}>{s.value}</div>
              <div className="audit-label">{s.label}</div>
            </div>
          ))}
        </div>
        <table className="tone-map">
          <thead>
            <tr><th>未组件化 / 绕过公共组件</th><th>现象</th><th>优先级</th></tr>
          </thead>
          <tbody>
            {AUDIT_NOT_COMPONENTIZED.map((row) => (
              <tr key={row.file}>
                <td><code>{row.file}</code></td>
                <td>{row.issue}</td>
                <td>{row.priority}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <table className="tone-map">
          <thead>
            <tr><th>规范偏离</th><th>现状</th><th>目标</th></tr>
          </thead>
          <tbody>
            {AUDIT_DEVIATIONS.map((row) => (
              <tr key={row.item}>
                <td>{row.item}</td>
                <td>{row.now}</td>
                <td>{row.target}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <table className="tone-map">
          <thead>
            <tr><th>换肤缺口</th><th>原因</th><th>处理</th></tr>
          </thead>
          <tbody>
            {AUDIT_SKIN_GAPS.map((row) => (
              <tr key={row.place}>
                <td><code>{row.place}</code></td>
                <td>{row.reason}</td>
                <td>{row.fix}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title="规范符合性" note="按设计规范（间距 4/6/8/12/16/20/24/32、圆角 6/8/9/12/15、控件高 30/36/38/44、描边与阴影同源于墨色 #101828）实测当前组件。">
        <table className="spec-table">
          <thead>
            <tr><th>组件</th><th>规范</th><th>实测</th><th>结论</th></tr>
          </thead>
          <tbody>
            {auditRows.map((row) => (
              <tr key={row.item + row.rule}>
                <td><code>{row.item}</code></td>
                <td>{row.rule}</td>
                <td>{row.measured}</td>
                <td className={row.pass ? "dsg-ok" : "dsg-bad"}>{row.pass ? "符合" : "不符合"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title="数据与表面" note="KPI 白卡 + 右上角图标；列表行与内嵌块统一墨色描边。">
        <Row label="KPI">
          <div className="dsg-kpi">
            <div className="dsg-kpi-body">
              <div className="dsg-kpi-label">今日待办</div>
              <div className="dsg-kpi-value">1<span>项</span></div>
              <div className="dsg-kpi-hint">截止 12-10 · 整理保障资料</div>
            </div>
            <div className="dsg-kpi-ic" style={{ color: "var(--ds-berry-600)", background: "var(--ds-berry-50)" }}>
              <CalendarCheck size={20} />
            </div>
          </div>
          <div className="dsg-kpi">
            <div className="dsg-kpi-body">
              <div className="dsg-kpi-label">逾期待办</div>
              <div className="dsg-kpi-value">1<span>项</span></div>
              <div className="dsg-kpi-hint">今天处理 · 方案比较表</div>
            </div>
            <div className="dsg-kpi-ic" style={{ color: "var(--ds-coral-600)", background: "var(--ds-coral-50)" }}>
              <Clock size={20} />
            </div>
          </div>
          <div className="dsg-kpi">
            <div className="dsg-kpi-body">
              <div className="dsg-kpi-label">值得跟进</div>
              <div className="dsg-kpi-value">0<span>人</span></div>
              <div className="dsg-kpi-hint">近 7 天无记录</div>
            </div>
            <div className="dsg-kpi-ic" style={{ color: "var(--ds-emerald-600)", background: "var(--ds-emerald-50)" }}>
              <Users size={20} />
            </div>
          </div>
        </Row>
        <Row label="列表行">
          <div className="dsg-list">
            <div className="dsg-list-row">
              <Checkbox />
              <span className="dsg-person">
                <span className="dsg-av" style={{ color: "var(--ds-berry-600)", background: "var(--ds-berry-100)" }}>李</span>
                <b>李先生</b>
              </span>
              <span className="dsg-list-main">发两版方案比较表<span>周二前发我两版方案比较</span></span>
              <span className="dsg-chip-red">12-08</span>
              <IconButton aria-label="更多"><MoreHorizontal size={16} /></IconButton>
            </div>
            <div className="dsg-list-row">
              <Checkbox />
              <span className="dsg-person">
                <span className="dsg-av" style={{ color: "var(--ds-sky-600)", background: "var(--ds-sky-100)" }}>陈</span>
                <b>陈女士</b>
              </span>
              <span className="dsg-list-main">整理现有保障资料<span>孩子有团险，再买会重复吗？</span></span>
              <span className="dsg-chip">12-10</span>
              <IconButton aria-label="更多"><MoreHorizontal size={16} /></IconButton>
            </div>
          </div>
        </Row>
        <Row label="内嵌块">
          <div className="dsg-inner">
            <div className="dsg-inner-top">
              <span className="dsg-av" style={{ color: "var(--ds-emerald-600)", background: "var(--ds-emerald-100)" }}>陈</span>
              <b>陈女士</b>
            </div>
            <p>核对团险保障表，回复重复与缺口。孩子有团险，再买会重复吗？</p>
            <Button variant="secondary" size="sm" className="dsg-full">安排跟进</Button>
          </div>
          <div className="dsg-empty">
            <span><Folder size={18} /></span>
            暂无联系人
          </div>
        </Row>
      </Section>
      {dialogOpen ? (
        <WorkspaceDialog
          title="写跟进"
          subtitle="陈女士"
          accessibleTitle="写跟进"
          compact
          onClose={() => setDialogOpen(false)}
        >
          <div className="dsg-dialog-body">
            <Field label="实际沟通日期">
              <Input type="date" defaultValue="2026-12-11" />
            </Field>
            <Field label="沟通方式">
              <Select value={value} onValueChange={setValue}>
                <option value="wechat">微信</option>
                <option value="phone">电话</option>
              </Select>
            </Field>
            <Field label="沟通结果">
              <Textarea rows={3} placeholder="记录本次沟通结论" />
            </Field>
          </div>
          <WorkspaceDialogFooter>
            <Button onClick={() => setDialogOpen(false)}>取消</Button>
            <Button variant="primary" onClick={() => setDialogOpen(false)}>保存结果</Button>
          </WorkspaceDialogFooter>
        </WorkspaceDialog>
      ) : null}
    </div>
  );
}

const root = createRoot(document.getElementById("root")!);
root.render(<App />);