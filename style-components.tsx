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

const HUES = [
  { key: "berry", name: "莓果粉", c: "var(--ds-berry-600)", bg: "var(--ds-berry-50)" },
  { key: "coral", name: "珊瑚", c: "var(--ds-coral-600)", bg: "var(--ds-coral-50)" },
  { key: "sky", name: "天青", c: "var(--ds-sky-600)", bg: "var(--ds-sky-50)" },
  { key: "teal", name: "深青", c: "var(--ds-teal-600)", bg: "var(--ds-teal-50)" },
  { key: "emerald", name: "翡翠", c: "var(--ds-emerald-600)", bg: "var(--ds-emerald-50)" },
  { key: "lime", name: "苔绿", c: "var(--ds-lime-600)", bg: "var(--ds-lime-50)" },
  { key: "indigo", name: "靛蓝", c: "var(--ds-indigo-600)", bg: "var(--ds-indigo-50)" },
  { key: "slate", name: "石墨", c: "var(--ds-slate-600)", bg: "var(--ds-slate-100)" },
];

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
    out.push(probe(".btn-primary", "底色 #111318 / 圆角 9px / 高 36px", (el, cs) => ({
      measured: `${cs.backgroundColor} · r${px(cs.borderTopLeftRadius)} · h${px(cs.height)}`,
      pass: cs.backgroundColor === "rgb(17, 19, 24)" && px(cs.borderTopLeftRadius) === 9 && px(cs.height) === 36,
    })));
    out.push(probe(".btn-secondary", "描边 rgba(16,24,40,.09) / 高 36px", (el, cs) => ({
      measured: `${cs.borderTopColor} · h${px(cs.height)}`,
      pass: cs.borderTopColor === "rgba(16, 24, 40, 0.09)" && px(cs.height) === 36,
    })));
    out.push({ item: ".btn-primary / .btn-secondary", rule: "有 hover 反馈", measured: hasHoverRule(".btn-primary") && hasHoverRule(".btn-secondary") ? "已定义 :hover" : "缺少 :hover", pass: hasHoverRule(".btn-primary") && hasHoverRule(".btn-secondary") });
    out.push(probe(".input", "高 38px / 圆角 9px / 描边 .16", (el, cs) => ({
      measured: `h${px(cs.height)} · r${px(cs.borderTopLeftRadius)} · ${cs.borderTopColor}`,
      pass: px(cs.height) === 38 && px(cs.borderTopLeftRadius) === 9,
    })));
    out.push(probe("textarea.input", "上下 10px / 左右 12px", (el, cs) => ({
      measured: `${cs.paddingTop}/${cs.paddingBottom} · ${cs.paddingLeft}/${cs.paddingRight}`,
      pass: px(cs.paddingTop) === 10 && px(cs.paddingBottom) === 10 && px(cs.paddingLeft) === 12,
    })));
    out.push(probe(".ui-field", "标签与控件间距 6px", (el, cs) => ({
      measured: `gap ${cs.rowGap}`,
      pass: px(cs.rowGap) === 6,
    })));
    out.push(probe(".ui-select-trigger", "高 38px / 圆角 9px", (el, cs) => ({
      measured: `h${px(cs.height)} · r${px(cs.borderTopLeftRadius)}`,
      pass: px(cs.height) === 38 && px(cs.borderTopLeftRadius) === 9,
    })));
    out.push(probe(".ui-checkbox", "16 × 16", (el, cs) => ({
      measured: `${px(cs.width)} × ${px(cs.height)}`,
      pass: px(cs.width) === 16 && px(cs.height) === 16,
    })));
    out.push(probe(".ui-tag", "高 22px / 圆角 6px", (el, cs) => ({
      measured: `h${px(cs.height)} · r${px(cs.borderTopLeftRadius)}`,
      pass: px(cs.height) === 22 && px(cs.borderTopLeftRadius) === 6,
    })));
    out.push(probe(".ui-segmented-item[aria-pressed=\"true\"], .ui-segmented-item[aria-selected=\"true\"]", "白底选中 / 圆角 7px", (el, cs) => ({
      measured: `${cs.backgroundColor} · r${px(cs.borderTopLeftRadius)}`,
      pass: cs.backgroundColor === "rgb(255, 255, 255)" && px(cs.borderTopLeftRadius) === 7,
    })));
    out.push(probe(".ui-tabs-item[aria-selected=true]", "选中下划线 2px", (el, cs) => ({
      measured: `after ${getComputedStyle(el, "::after").height}`,
      pass: px(getComputedStyle(el, "::after").height) === 2,
    })));
    out.push({ item: ".workspace-dialog [data-dialog-body]", rule: "内容内边距 ≤ 20px", measured: "打开弹窗后校验", pass: false });
    out.push(probe(".dsg-kpi", "白卡 / 描边 .09 / 圆角 15px", (el, cs) => ({
      measured: `${cs.backgroundColor} · r${px(cs.borderTopLeftRadius)}`,
      pass: cs.backgroundColor === "rgb(255, 255, 255)" && px(cs.borderTopLeftRadius) === 15,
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
  const auditRows = useAudit();

  return (
    <div className="dsg-page">
      <header className="dsg-head">
        <h1>保宝 · 组件预览</h1>
        <p>
          用真实组件（components/ui）套用新版设计样式：中性三级表面、墨色统一描边与阴影、纯黑主操作、分类色只用于图标块与标签。
        </p>
      </header>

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