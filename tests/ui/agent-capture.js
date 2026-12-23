async page => {
 const errors=[];const first=page.getByRole('dialog').first(); await first.waitFor();await page.keyboard.press('Escape');await first.waitFor({state:'hidden'});
 await page.route('**/rest/v1/rpc/bb_agent_keys_v1',r=>r.fulfill({json:[]}));
 await page.getByRole('button',{name:'账号设置',exact:true}).click();
 await page.getByRole('menuitem',{name:'Agent 连接'}).click();const d=page.getByRole('dialog',{name:'Agent 连接',exact:true});
 await d.getByRole('region',{name:'第一步 选择助手'}).waitFor();
 if(!await d.getByRole('checkbox',{name:'查询',exact:true}).isChecked())errors.push('查询未默认勾选');
 await d.getByRole('button',{name:'下一步',exact:true}).click();await d.getByRole('region',{name:'第二步 创建授权'}).waitFor();
 if(await d.getByRole('region',{name:'第一步 选择助手'}).count())errors.push('多步骤同时呈现');
 await d.getByRole('button',{name:'已授权管理'}).click();await d.getByText('暂无授权').waitFor();
 await page.keyboard.press('Escape');await page.getByRole('button',{name:/跟进工作台/}).first().click();await page.getByRole('button',{name:'我的日程'}).click();
 const a=page.getByRole('dialog',{name:'我的日程',exact:true});await a.getByText('暂无即将到来的日程').waitFor();await a.getByRole('button',{name:'历史日程'}).click();await a.getByText('暂无历史日程').waitFor();
 await page.keyboard.press('Escape');return {errors};
}
