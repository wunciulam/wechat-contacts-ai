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

function App() {
  const [tab, setTab] = useState("clues");
  const [seg, setSeg] = useState("all");
  const [segMd, setSegMd] = useState("a");
  const [checked, setChecked] = useState(true);
  const [indeterminate, setIndeterminate] = useState(true);
  const [value, setValue] = useState("wechat");
  const [dialogOpen, setDialogOpen] = useState(false);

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
