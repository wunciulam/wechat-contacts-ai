(function (root) {
  'use strict';
  const name = (v) => (v && (v.zh_HK || v.en_US)) || String(v || '');
  const number = (v) => (v == null || v === '') ? '' : Number(v);
  const currency = (v) => {
    const raw = String(v || '').replace(/\s/g, '').toUpperCase();
    if (/^(USD|US\$|美元|美金)/.test(raw)) return 'USD';
    if (/^(HKD|HK\$|港幣|港币|港元)/.test(raw)) return 'HKD';
    if (/^(CNY|RMB|人民币|人民幣|元)/.test(raw)) return 'CNY';
    return raw || String(v || '');
  };
  const term = (v) => {
    const raw = String(v || '').trim();
    if (!raw) return '';
    const hit = raw.match(/(\d{1,3})\s*(?:年|years?|yrs?|pay|pays?|期)/i);
    return hit ? `${Number(hit[1])}年` : raw;
  };
  const termFromName = (v) => {
    const hit = String(v || '').match(/(\d{1,3})\s*(?:pay|年\s*供|年\s*繳|年\s*缴)/i);
    return hit ? `${Number(hit[1])}年` : '';
  };
  function rows(payload) {
    const summary = [], all = [];
    for (const entry of payload.records) {
      const c = entry.customer || {}, k = entry.coverage || {}, d = entry.detail || {};
      const info = d.info || d;
      const policy = {
        保单号: k.policy_id || k.policy_number || '',
        产品名称: name(k.coverage_name?.name || k.policy_plan?.name || k.plan?.name || k.productName),
        保险公司: 'FWD',
        币种: currency(k.coverage_currency || info.currency || ''),
        保费: number(k.coverage_premium ?? k.modal_premium ?? k.total_modal_premium_with_levy ?? ''),
        生效日期: k.inforce_date || k.coverage_issue_date || k.issue_date || '',
        保障到期日: k.mat_or_exp_date || k.coverage_term_date || info.mat_or_exp_date || '',
        保单状态: name(k.coverage_status?.name || k.policy_status?.name || info.status?.name) || '',
        投保人: name((k.policy_owner?.[0] || c)?.name) || c.print_label_name || '',
        被保人: name((k.coverage_insured || k.policy_insured?.[0])?.name) || '',
        保额: number(k.coverage_sum_insured ?? k.sum_insured ?? ''),
        缴费方式: k.payment_mode || info.payment_mode || '',
        缴费年限: term(k.payment_term || k.payment_period || k.payment_years || '') || termFromName(name(k.coverage_name?.name || k.policy_plan?.name || k.plan?.name)),
        客户ID: c.customer_internal_id || '',
        电话: c.mobile_phone_number?.phone_number || c.home_phone_number?.phone_number || '',
        出生日期: c.date_of_birth || '',
        地址: k.policy_address || d.address || '',
        保险征费: (() => {
          const explicit = info.insurance_levy ?? info.current_premium_levy ?? k.current_premium_levy ?? k.insurance_levy;
          if (explicit != null && explicit !== '') return String(explicit);
          const base = Number(k.coverage_premium), total = Number(k.total_modal_premium_with_levy);
          return Number.isFinite(base) && Number.isFinite(total) && total > base ? String(Math.round((total - base) * 100) / 100) : '';
        })(),
        详情采集: entry.detail ? '成功' : '未取得',
      };
      summary.push(policy);
      const flat = (value, path) => {
        if (value && typeof value === 'object') {
          const entries = Object.entries(value);
          if (!entries.length) all.push({ 保单号: policy.保单号, 字段: path, 值: Array.isArray(value) ? '[]' : '{}' });
          else for (const [k2, v2] of entries) flat(v2, path ? path + '.' + k2 : k2);
        } else {
          all.push({ 保单号: policy.保单号, 字段: path, 值: value == null ? '' : String(value) });
        }
      };
      flat(entry.customer, '客户');
      flat(entry.coverage, '保单');
      if (entry.detail) flat(entry.detail, '详情');
    }
    return {
      保单汇总: summary,
      全部字段: all,
      采集结果: [{
        账号: payload.status.agentId || '',
        完整: payload.status.complete ? '是' : '否',
        客户总数: payload.status.total ?? '',
        正式保单数: payload.status.count,
        详情成功: payload.status.detailDone,
        详情失败: payload.status.failed,
        开始时间: payload.status.startedAt,
        结束时间: payload.status.finishedAt,
        结果: payload.status.message,
      }],
      失败清单: payload.failures,
    };
  }
  function workbook(payload, XLSX) {
    const book = XLSX.utils.book_new();
    for (const [name, rowsList] of Object.entries(rows(payload))) {
      if (!rowsList.length) continue;
      const sheet = XLSX.utils.json_to_sheet(rowsList);
      sheet['!cols'] = Object.keys(rowsList[0]).map(k => ({ wch: k === '字段' ? 42 : k === '值' ? 55 : 22 }));
      if (sheet['!ref']) sheet['!autofilter'] = { ref: sheet['!ref'] };
      XLSX.utils.book_append_sheet(book, sheet, name);
    }
    return book;
  }
  root.FwdFile = { rows, workbook };
})(typeof globalThis !== 'undefined' ? globalThis : this);
