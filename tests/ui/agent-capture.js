async page => {
 const errors=[];const first=page.getByRole('dialog').first(); await first.waitFor();await page.keyboard.press('Escape');await first.waitFor({state:'hidden'});
 await page.route('**/rest/v1/rpc/bb_agent_keys_v1',r=>r.fulfill({json:[]}));
 await page.getByRole('button',{name:'账号设置',exact:true}).click();
 await page.getByRole('menuitem',{name:'Agent 连接'}).click();const d=page.getByRole('dialog',{name:'Agent 连接',exact:true});
 await d.getByText('暂无授权').waitFor();
 if(!(await d.getByLabel('MCP 地址').inputValue()).endsWith('/api/mcp'))errors.push('错误的连接地址');
 await page.keyboard.press('Escape');await page.getByRole('button',{name:/跟进工作台/}).first().click();await page.getByRole('button',{name:'我的日程'}).click();
 const a=page.getByRole('dialog',{name:'我的日程',exact:true});await a.getByText('暂无即将到来的日程').waitFor();await a.getByRole('button',{name:'历史日程'}).click();await a.getByText('暂无历史日程').waitFor();
 await page.keyboard.press('Escape');return {errors};
}
