async page=>{
 const root=new URL(page.url()).origin;
 const results=[];
 for(const width of [1366,320]){
  await page.setViewportSize({width,height:740});
  await page.goto(root+'/?budget=40000&time=60');
  await page.locator('.card-main').first().click();
  if(width>767)await page.getByRole('button',{name:'Xem chi tiết',exact:true}).click();
  const d=page.getByRole('dialog');
  await d.getByText(/Số điện thoại/).waitFor({timeout:5000});
  await d.getByRole('button',{name:'Đóng',exact:true}).click();
  await d.waitFor({state:'hidden'});
  const params=new URL(page.url()).searchParams;
  if(params.get('budget')!=='40000'||params.get('time')!=='60')throw Error('Lost filters');
  results.push({width,budget:params.get('budget'),time:params.get('time')});
 }
 return results;
}
