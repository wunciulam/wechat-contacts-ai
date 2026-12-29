async (page) => {
  page.setDefaultTimeout(10000);
  page.setDefaultNavigationTimeout(30000);
  await page.clock.setFixedTime(new Date("2026-11-23T04:00:00Z"));
  await page.unrouteAll({ behavior: "wait" });
  await page.route("https://fonts.googleapis.com/**",r=>r.fulfill({contentType:"text/css",body:""}));
  await page.route("https://fonts.gstatic.com/**",r=>r.fulfill({contentType:"font/woff2",body:""}));
  const policies = [
    "正式保单",
    "终止保单",
    "撤单",
    "终止保单-满期终止",
    "撤单中",
    "中止保单",
  ].map((status, i) => ({
    id: "p" + i,
    policyNumber: "P7X26310921000000004682-" + i,
    productName: "测试长名称医疗保险（互联网版）与重大疾病保障计划",
    company: "示例公司",
    premium: "8235",
    effectiveDate: "2023-05-18",
    status,
    applicant: "示例客户",
    insured: "示例客户、其他被保人",
    paymentFrequency: "期交-年",
    paymentYears: "30年",
    paymentBank: "示例银行",
    paymentAccount: "6222 0000 0000 0000",
    payments: [],
    applicantId: "c1",
    insuredId: "c1",
    mingya: {
      mappingVersion: 2,
      key: "test" + i,
      capturedAt: "2026-11-21T01:00:00Z",
      nextPayDate: "2027-05-18",
      nextPremium: "8235",
      nextPremiumIsReference: true,
      currency: "CNY",
    },
  }));
  const c = {
    id: "c1",
    remarkName: "示例客户",
    nickname: "示例客户",
    wxid: "",
    remarkInfo: "保留备注",
    tags: ["成交客户"],
    addedAt: 1,
    dealProducts: [],
    intentProducts: [],
    policies,
    followUpStatus: "following",
    progressHistory: [
      { id: "r0", date: "2026-11-20", content: "原有记录", completed: false },
    ],
  };
  const other = {
    ...c,
    progressHistory: structuredClone(c.progressHistory),
    id: "c2",
    remarkName: "其他客户",
    nickname: "其他客户",
    policies: [
      {
        ...policies[0],
        id: "other",
        applicantId: "c2",
        insuredId: "c2",
        policyNumber: "OTHER",
        mingya: { ...policies[0].mingya, key: "other" },
      },
    ],
  };
  const closed = {
    ...c,
    progressHistory: structuredClone(c.progressHistory),
    id: "c3",
    remarkName: "仅终止客户",
    nickname: "仅终止客户",
    policies: [
      {
        ...policies[1],
        id: "closed",
        applicantId: "c3",
        insuredId: "c3",
        policyNumber: "CLOSED",
        mingya: { ...policies[1].mingya, key: "closed" },
      },
    ],
  };
  const s = {
    contacts: [c, other, closed],
    renewal: {
      policies: [...policies, ...other.policies, ...closed.policies],
      settings: { email: "", time: "09:00", enabled: false },
      imports: [],
    },
    fail: false,
    standaloneTasks: [],
    standaloneFail: false,
    profileFail: false,
    policyMarkDelay: {},
    policyMarkFail: {},
    policyMarkCalls: [],
    profileWrites: [],
    tagGroupFail: false,
    delay: 600,
    requests: [],
  };
  page._follow = s;
  page._openCustomerBoard = async () => {
    const board = page.getByRole("tab", { name: "跟进看板", exact: true });
    await board.click();
    await page.getByRole("tabpanel", {name: "跟进看板", exact: true}).waitFor();
    if (await board.getAttribute("aria-selected") !== "true") throw Error("board tab inactive");
  };
  page.removeAllListeners("dialog");page._dialogs=[];page.on("dialog",async d=>{page._dialogs.push(d.message());if(d.type()==="beforeunload")await d.accept();else if(page._autoDismissDialogs!==false)await d.dismiss();});
  await page.route("**/api/followup-ai", r => r.fulfill({json:{configured:false}}));
  await page.route("**/api/renewal-email", (r) =>
    r.fulfill({ json: { configured: false } }),
  );
  await page.route("**/auth/v1/user", route => route.fulfill({json:{id:"u1",aud:"authenticated",role:"authenticated",email:"fixture@example.com",app_metadata:{provider:"email"},user_metadata:{}}}));
  await page.route(/\/rest\/v1\//, async (route) => {
    const req = route.request(),
      u = new URL(req.url()),
      type = u.searchParams.get("data_type") || "";
    if (u.pathname.endsWith("/user_spaces"))
      return route.fulfill({json:{app_id:"app_yp9dq7mofjm"}});
    if (u.pathname.endsWith("/rpc/ensure_user_space"))
      return route.fulfill({ json: "app_yp9dq7mofjm" });
    const row = (data_type, data) => ({
      id: "test",
      app_id: "app_yp9dq7mofjm",
      data_type,
      data,
      updated_at: "2026-11-22T01:00:00Z",
    });
    if (u.pathname.endsWith("/standalone_tasks")) {
      await new Promise((resolve) => setTimeout(resolve, s.delay));
      const method = req.method();
      if (method === "GET") return route.fulfill({ json: s.standaloneTasks });
      if (s.standaloneFail) return route.fulfill({ status: 500, json: { message: "测试待办未保存" } });
      const id = method === "POST" ? req.postDataJSON().id : u.searchParams.get("id").slice(3);
      const current = s.standaloneTasks.find(task => task.id === id);
      if (method === "POST" && current) return route.fulfill({ status: 409, json: { code: "23505" } });
      if (method !== "POST" && (!current || u.searchParams.get("updated_at") !== "eq." + current.updated_at))
        return route.fulfill({ json: null });
      s.standaloneTasks = s.standaloneTasks.filter(task => task.id !== id);
      if (method !== "DELETE") {
        const row = req.postDataJSON();
        s.standaloneTasks.push({ ...row, id, updated_at: new Date(Date.now()).toISOString() });
      }
      return route.fulfill({ json: { id } });
    }
    if (req.method() === "GET")
      return route.fulfill({
        json: type.startsWith("in.")
          ? [row("contacts", s.contacts), row("renewal_v1", s.renewal)]
          : type === "eq.tag_groups_v1"
            ? s.tagGroups ? row("tag_groups_v1", s.tagGroups) : null
            : type === "eq.contacts"
            ? row("contacts", s.contacts)
            : type === "eq.renewal_v1"
              ? (u.searchParams.get("select")==="policies:data->policies" ? {policies:s.renewal.policies} : row("renewal_v1", s.renewal))
              : row("categories", s.categories || []),
      });
    s.requests.push({
      path: u.pathname,
      bytes: Buffer.byteLength(req.postData() || ""),
    });
    const b = req.postDataJSON();
    if (u.pathname.endsWith("/rpc/delete_selected_policies_v1")) {
      await new Promise((r) => setTimeout(r, 500));
      s.deletes ||= [];
      s.deletes.push(b);
      if (s.fail)
        return route.fulfill({
          status: 500,
          json: { message: "测试删除失败，请重试。" },
        });
      const ids = b.p_policy_ids;
      s.renewal.policies = s.renewal.policies.filter(
        (p) => !ids.includes(p.id),
      );
      s.contacts = s.contacts.map((c) => ({
        ...c,
        policies: c.policies.filter((p) => !ids.includes(p.id)),
      }));
      return route.fulfill({ json: { deletedIds: ids } });
    }
    if(u.pathname.endsWith("/rpc/save_followup_bundle_v1")) {
      await new Promise(r=>setTimeout(r,s.delay));
      if(s.fail)return route.fulfill({status:500,json:{message:"测试保存失败，输入已保留"}});
      const c=s.contacts.find(c=>c.id===b.p_contact_id);
      for(const {record} of b.p_bundle.writes){const index=c.progressHistory.findIndex(r=>r.id===record.id);const saved={...record,updatedAt:"2026-11-23T04:00:00.000Z"};if(index<0)c.progressHistory.unshift(saved);else c.progressHistory[index]=saved;}
      if(b.p_bundle.analysis)c.followupAnalysis=b.p_bundle.analysis;
      if(b.p_bundle.snoozedUntil!==undefined)c.followupSnoozedUntil=b.p_bundle.snoozedUntil;
      return route.fulfill({json:c});
    }
    if (u.pathname.endsWith("/rpc/save_followup_v1")) {
      await new Promise((r) => setTimeout(r, s.delay));
      if (s.fail)
        return route.fulfill({
          status: 500,
          json: { message: "测试保存失败，输入已保留" },
        });
      let c = s.contacts.find((c) => c.id === b.p_contact_id);
      if (!c) {
        c = { ...b.p_new_contact, progressHistory: [] };
        s.contacts.push(c);
      }
      const record = { ...b.p_record, updatedAt: "2026-11-22T04:00:00.000Z" };
      if (b.p_kind === "delete"){
        c.progressHistory = c.progressHistory.filter((r) => r.id !== record.id);
        c.progressDeletedIds=[...(c.progressDeletedIds||[]),record.id];
      }
      else if (b.p_kind === "edit")
        c.progressHistory = c.progressHistory.map((r) =>
          r.id === record.id ? record : r,
        );
      else if (!c.progressHistory.some((r) => r.id === record.id))
        c.progressHistory.unshift(record);
      c.lastDate = record.date;
      c.followUpStatus = "following";
      return route.fulfill({ json: c });
    }
    if (u.pathname.endsWith("/rpc/save_customer_profile_v1")) {
      s.profileWrites.push(b);
      if (s.profileFail)
        return route.fulfill({
          status: 409,
          json: { message: "客户资料已在另一页面修改，请刷新后重试" },
        });
      let index = s.contacts.findIndex((c) => c.id === b.p_contact.id);
      const before = s.contacts[index];
      const c = before
        ? { ...before, ...b.p_contact, progressHistory: before.progressHistory }
        : b.p_contact;
      if (index < 0) s.contacts.push(c);
      else s.contacts[index] = c;
      return route.fulfill({ json: c });
    }
    if (req.method() === "PATCH" && type === "eq.contacts") s.contacts = b.data;
    if (req.method() === "PATCH" && type === "eq.categories") s.categories = b.data;
    if (req.method() === "POST" && Array.isArray(b)) {
      if (s.tagGroupFail && b.some((item) => item.data_type === "tag_groups_v1"))
        return route.fulfill({ status: 409, json: { message: "测试标签保存失败，请重试" } });
      for (const item of b) {
        if (item.data_type === "categories") s.categories = item.data;
        if (item.data_type === "contacts") s.contacts = item.data;
        if (item.data_type === "renewal_v1") s.renewal = item.data;
        if (item.data_type === "tag_groups_v1") s.tagGroups = item.data;
      }
    }
    if (u.pathname.endsWith("/rpc/mark_policy_installment_v1")) {
      s.policyMarkCalls.push(b);
      if (s.policyMarkDelay[b.p_policy_id]) await new Promise(resolve => setTimeout(resolve, s.policyMarkDelay[b.p_policy_id]));
      if (s.policyMarkFail[b.p_policy_id]) return route.fulfill({ status: 409, json: { message: "联系记录未保存，请重试。" } });
      const policy = s.renewal.policies.find((p) => p.id === b.p_policy_id) ||
        s.contacts.flatMap((c) => c.policies || []).find((p) => p.id === b.p_policy_id);
      if (!policy) return route.fulfill({ status: 409, json: { message: "保单已变化，请刷新后重试" } });
      const payments = structuredClone(policy.payments || []);
      let renewed = Boolean(policy.renewed);
      let renewedAtExpiryDate = policy.renewedAtExpiryDate;
      let renewalConfirmedAt = policy.renewalConfirmedAt;
      let renewalHistory = structuredClone(policy.renewalHistory || []);
      let reminderContacted = policy.reminderContacted;
      let nonRenewal = policy.nonRenewal;
      if (b.p_kind === "non_renewal") {
        nonRenewal = b.p_target === null ? null : {note: b.p_target, at:"2026-11-23T04:00:00.000Z"};
      }
      else if (b.p_kind === "renewal") {
        if (b.p_date !== policy.expiryDate) return route.fulfill({ status:409, json:{message:"保障到期日已变化"} });
        if (renewed && (renewedAtExpiryDate == null || renewedAtExpiryDate === b.p_date) && b.p_target !== true) return route.fulfill({status:409,json:{message:"确认状态已变化"}});
        renewed = b.p_target === true;
        renewedAtExpiryDate = b.p_date;
        renewalConfirmedAt = "2026-11-23T04:00:00.000Z";
        if (renewed && !renewalHistory.some(r => r.date === b.p_date)) renewalHistory.push({date:b.p_date,at:renewalConfirmedAt});
      }
      else if (b.p_kind === "expiry_contact") {
        if (policy.expiryDate !== b.p_date) return route.fulfill({ status: 409, json: {message: "保障到期日已变化"} });
        reminderContacted = {date: b.p_date, at: "2026-11-23T04:00:00.000Z"};
      }
      else {
        let payment = payments.find((p) => p.date === b.p_date);
        if (!payment) {
          payment = { date: b.p_date, amount: b.p_seed?.amount || "", status: b.p_seed?.status || "未缴费", ...(b.p_seed?.estimated ? {estimated:true} : {}) };
          payments.push(payment);
        }
        if (b.p_kind === "contact") payment.contactedAt = "2026-11-23T04:00:00.000Z";
        else {
          payment.status = b.p_target;
          payment.confirmedAt = "2026-11-23T04:00:00.000Z";
          payment.paidAt = b.p_target === "已缴费" ? "2026-11-23" : null;
        }
      }
      const apply = (p) => p.id === policy.id ? { ...p, payments, renewed, renewedAtExpiryDate, renewalConfirmedAt, renewalHistory, reminderContacted, nonRenewal } : p;
      s.renewal.policies = s.renewal.policies.map(apply);
      s.contacts = s.contacts.map((c) => ({ ...c, policies: (c.policies || []).map(apply) }));
      return route.fulfill({ json: { payments, renewed, renewedAtExpiryDate, renewalConfirmedAt, renewalHistory, reminderContacted, nonRenewal } });
    }
    if (req.method() === "POST" && Array.isArray(b))
      return route.fulfill({
        json: b
          .filter((x) => ["contacts", "renewal_v1", "tag_groups_v1"].includes(x.data_type))
          .map((x) => ({ data_type: x.data_type, data: x.data })),
      });
    return route.fulfill({ json: [] });
  });
  // 预置测试登录会话：账号体系上线后所有界面回归都以此进入主应用
  await page.addInitScript(() => {
    const existing = localStorage.getItem("auth_last_user_id");
    if (existing && existing !== "u1") return; // 账号切换场景由专用测试处理
    localStorage.setItem(
      "sb-ulgqiixqaxxgodyowrep-auth-token",
      JSON.stringify({
        access_token: "fixture-access-token",
        refresh_token: "fixture-refresh-token",
        token_type: "bearer",
        expires_in: 604800,
        expires_at: 1900000000,
        user: {
          id: "u1",
          aud: "authenticated",
          role: "authenticated",
          email: "fixture@example.com",
          app_metadata: { provider: "email" },
          user_metadata: {},
          created_at: "2026-01-01T00:00:00Z",
        },
      }),
    );
  });
  await page.setViewportSize({ width: 1304, height: 880 });
  await page.goto("__BASE_URL__/");
  await page.getByRole("heading", { name: "示例客户", exact: true }).click();
  return { loaded: true };
};
