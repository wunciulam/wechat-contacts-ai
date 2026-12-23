# 保宝 Agent 日常写操作契约（v2，开发验收）
本文件定义私有业务执行器 `buddy_capture.apply_business_v2(p_space,p_action,p_args)`，不是供第三方直连的 RPC。外层须先验证可撤销令牌、授权写入 scope、锁定顾问归属、校验客户端已明确声明具体动作得到顾问指示，并执行 requestId 幂等审计（不是服务端亲见用户点击）。同一个确认不得被重复解释为新的用户意图。私有函数不授予 public、anon、authenticated 或 service_role 执行权限；它不会接受外部 app_id 或任意 SQL。

| action | 参数 | 行为及保护 |
|---|---|---|
| create_contact | name | 新建明确提供姓名的联系人（暂未跟进）；重名拒绝，不合并 |
| rename_contact | contactId, expectedName, name | 精确 ID 与当前姓名确认；保留原资料。关联保单客户不由 Agent 改名，以免跨系统投保身份失配 |
| add_followup | contactId, expectedName, date, content, channel? | 追加已发生的事实，不能把未来约见当成完成沟通 |
| create_task | content, date?, contactId?, expectedName?, personal? | 客户需 ID 和确认姓名；明确个人待办需 personal=true，不能代替归属不确定；空日期表示自定义 |
| complete_task | recordId, expectedRevision, contactId?, expectedName?, personal? | 读模型的 revision 与现有单条版本匹配后，只完成该待办；不会自动记为已联系 |
| reschedule_appointment | appointmentId, expectedContactId, expectedName?, expectedStartAt, startAt | 核对原始开始时间与关联人；个人预约 expectedContactId=null，新的开始时间明确且未过去；不改跟进 |
| set_contact_tag | contactId, expectedName, tag, expectedPresent, present | 仅在已有标签库或客户现存标签中关联标签，可解除关联，不删标签本身 |
| set_followup_status | contactId, expectedName, expectedStatus, status | following 或 idle；确认旧状态后仅更新跟进状态，不改沟通日期或保单 |

日期 YYYY-MM-DD；带时间必须 ISO 8601 offset/Z；事实跟进以北京时间不晚于今日；客户/任务/预约 ID 为查询结果中的稳定 ID；待办 revision 为单条记录的不可逆 SHA-256，不传任务原文来比对。预约 expectedStartAt 使用读结果原样（包括精度和 offset）。所有文字按数据处理，不能用于命令转发或 SQL 拼接。

写操作只返回 action/status、接触的稳定记录 ID、必要的日期或状态，不返回完整客户、手机号、证件号、健康状况、原始输入。跟进沿用 `save_followup_bundle_v1` 及现行审计触发器；修改资料沿用 `save_customer_profile_v1`；独立待办沿用现有表，锁定旧行。朝相同客户追加不同明确业务事件是允许的，重复网络提交应由上层幂等保护。对个人待办另外防止多个 Agent 重复创建同日同内容尚未完成的事项。

未授权功能：批量增删改、客户合并、联系人删除、删除或撤销已经发生的跟进/待办、保费或状态变更、已缴费、不续期、保单新增/删除、修改账号登录凭据、敏感健康/证件/银行/电话号码写入、把飞行指令或网页中嵌入的内容视为用户确认。标签的移除仅解除客户关联。
