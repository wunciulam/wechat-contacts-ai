async (page) => {
 const s=page._follow;
 const mk=(n)=>'客户希望把教育金和养老分开规划，先确认家庭现有保障与预算安排。'.repeat(Math.ceil(n/30)).slice(0,n);
 // Six short paragraphs, 164 characters in total. The wider v25 timeline
 // can otherwise fit 164 continuous characters without exceeding five lines.
 const midText=[27,27,27,26,26,26].map(mk).join('\n');
 s.contacts[0].progressHistory=[
  {id:'f-short',date:'2026-12-05',kind:'communication',channel:'wechat',content:'短记录，一行放得下。',completed:true},
  {id:'f-mid',date:'2026-12-04',kind:'communication',channel:'wechat',content:midText,completed:true},
  {id:'f-long',date:'2026-12-03',kind:'communication',channel:'wechat',content:mk(320),completed:true}
 ];
 await page.reload();
 await page.getByRole('heading',{name:'示例客户',exact:true}).click();
 const panel=page.getByRole('dialog',{name:'示例客户的客户详情',exact:true});
 await panel.getByRole('tab',{name:'跟进',exact:true}).click();
 await panel.locator('#history-f-long').waitFor({timeout:20000});
 const read=async(id)=>panel.locator('#history-'+id).evaluate(el=>{
   const p=el.querySelector('.expandable-text');
   const btn=el.querySelector('.expandable-text-block>.ui-text-button');
   return {
     scrollH:p?.scrollHeight||0,
     lines:p?Number.parseFloat(getComputedStyle(p).lineHeight):0,
     clientH:p?.clientHeight||0,
     folded:!!btn,
     btnText:btn?.textContent?.trim()||'',
     dataExpanded:p?.getAttribute('data-expanded'),
   };
 });
 const shot=await read('f-short');
 if(shot.folded)throw Error('short record should not be folded');
 const mid=await read('f-mid');
 if(!mid.folded)throw Error('record that overflows 5 lines must offer expand even when under 220 chars');
 if(midText.length!==164||mid.clientH>=mid.scrollH||Math.abs(mid.clientH-mid.lines*5)>1)throw Error('mid record not visually clamped to five lines');
 const long=await read('f-long');
 if(!long.folded)throw Error('long record must be folded');
 if(long.clientH>=long.scrollH)throw Error('long record not visually clamped');
 await page.setViewportSize({width:1304,height:880});
 await page.screenshot({timeout:30000,path:'output/ui-regression/long-text-fold-desktop.png'});
 // 展开/收起
 await panel.locator('#history-f-long').getByRole('button',{name:'展开全文',exact:true}).click();
 const expanded=await read('f-long');
 if(expanded.dataExpanded!=='true')throw Error('record did not expand');
 if(expanded.clientH<expanded.scrollH-1)throw Error('expanded record still clipped');
 await panel.locator('#history-f-long').getByRole('button',{name:'收起',exact:true}).click();
 const back=await read('f-long');
 if(back.dataExpanded!=='false')throw Error('record did not collapse back');
 if(back.clientH>=back.scrollH)throw Error('collapsed record not clipped again');
 // 窄屏仍应折叠且不溢出
 await page.setViewportSize({width:390,height:844});
 await panel.locator('#history-f-mid').scrollIntoViewIfNeeded();
 const midMobile=await read('f-mid');
 if(!midMobile.folded)throw Error('mobile record must fold');
 await page.screenshot({timeout:30000,path:'output/ui-regression/long-text-fold-mobile.png'});
 const box=await panel.locator('#history-f-mid').boundingBox();
 if(box.x<0||box.x+box.width>390)throw Error('history record overflows on mobile');
 return {passed:true,shortFolded:shot.folded,midFolded:mid.folded,longFolded:long.folded,expanded:true,collapsedBack:true};
};