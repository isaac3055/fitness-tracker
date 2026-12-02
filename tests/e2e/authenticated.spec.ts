import { test, expect } from "@playwright/test";
test("registered session can manage records, persist, export and logout",async({page})=>{
 test.skip(process.env.E2E_AUTH!=="1","Requires the synthetic configured build");
 const uid="10000000-0000-0000-0000-000000000001";
 const user={id:uid,email:"fitness@example.invalid",aud:"authenticated",role:"authenticated",app_metadata:{provider:"email",providers:["email"]},user_metadata:{},created_at:"2026-01-01T00:00:00Z"};
 const token=[{alg:"HS256",typ:"JWT"},{sub:uid,role:"authenticated",exp:Math.floor(Date.now()/1000)+3600},{}].map(v=>Buffer.from(JSON.stringify(v)).toString("base64url")).join(".");
 const db:Record<string,Record<string,unknown>[]>={};
 let id=0;
 await page.route("https://fitness-ci.supabase.co/**",async route=>{
  const request=route.request(),url=new URL(request.url());
  const headers={"access-control-allow-origin":"*","access-control-allow-headers":"*","content-type":"application/json"};
  if(request.method()==="OPTIONS"){await route.fulfill({status:200,headers,body:""});return;}
  if(url.pathname==="/auth/v1/token"){
   await route.fulfill({headers,json:{access_token:token,refresh_token:"synthetic-refresh",expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,token_type:"bearer",user}});return;
  }
  if(url.pathname==="/auth/v1/user"){await route.fulfill({headers,json:user});return;}
  if(url.pathname==="/auth/v1/logout"){await route.fulfill({status:204,headers});return;}
  const table=url.pathname.split("/").at(-1)!;
  if(!url.pathname.startsWith("/rest/v1/")){await route.fulfill({status:400,headers,json:{message:"Unexpected fixture request"}});return;}
  if(request.headers().authorization!=="Bearer "+token){await route.fulfill({status:401,headers,json:{message:"Missing session"}});return;}
  db[table]??=[];
  const rowID=url.searchParams.get("id")?.replace("eq.","");
  const method=request.method();
  if(method==="GET"){await route.fulfill({headers,json:db[table]});return;}
  if(method==="DELETE"){db[table]=db[table].filter(r=>r.id!==rowID);await route.fulfill({status:204,headers});return;}
  const body=request.postDataJSON();
  for(const raw of Array.isArray(body)?body:[body]){
   const existing=rowID?db[table].find(r=>r.id===rowID):url.searchParams.has("on_conflict")?db[table].find(r=>r.user_id===raw.user_id&&(table==="profiles"||r.logged_on===raw.logged_on)):undefined;
   if(existing)Object.assign(existing,raw);else db[table].push({...raw,id:String(++id)});
  }
  await route.fulfill({status:201,headers,body:""});
 });
 await page.addInitScript(()=>{
  const state=window as unknown as {webkit:unknown;nativeSessions:unknown[]};
  state.nativeSessions=[];
  state.webkit={messageHandlers:{fitnessSession:{postMessage:(value:unknown)=>state.nativeSessions.push(value)}}};
 });
 await page.goto("/");
 await page.getByLabel("邮箱",{exact:true}).fill("fitness@example.invalid");
 await page.locator('input[name="password"]').fill("synthetic-password-123");
 await page.getByRole("button",{name:"登录",exact:true}).click();
 await expect(page.getByRole("button",{name:"退出登录"})).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>{
  const events=(window as unknown as {nativeSessions:{session?:{user?:{id:string}}}[]}).nativeSessions;
  return events.at(-1)?.session?.user?.id;
 })).toBe(uid);
 // Imported active/resting energy remains precise in storage; display is integral.
 const selectedDay=await page.getByLabel("记录日期",{exact:true}).inputValue();
 const pastDay=new Date(selectedDay+"T12:00:00Z");pastDay.setUTCDate(pastDay.getUTCDate()-1);
 db.health_daily=[
  {id:"synthetic-h-today",user_id:uid,logged_on:selectedDay,active_kcal:600.25,resting_kcal:1600.75,timezone:"Asia/Shanghai",synced_at:new Date().toISOString()},
  {id:"synthetic-h-yesterday",user_id:uid,logged_on:pastDay.toISOString().slice(0,10),active_kcal:500.12,resting_kcal:1500.34,timezone:"Asia/Shanghai",synced_at:new Date().toISOString()}
 ];
 await page.reload();
 const totalCard=page.locator("article.stat").filter({has:page.getByText("全天总消耗",{exact:true})});
 await expect(totalCard.locator("strong")).toHaveText("2201");
 const deficitCard=page.locator("article.stat").filter({has:page.getByText("热量差额",{exact:true})});
 await expect(deficitCard.locator("strong")).toHaveText("—");
 await expect(page.getByText("尚未记录饮食，暂不计算",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:/查看每日明细/}).click();
 await expect(page.getByRole("heading",{name:"训练计划",exact:true})).toBeVisible();
 await expect(page.getByRole("heading",{name:"每日热量明细"})).toBeVisible();
 const todayRow=page.getByRole("row").filter({has:page.getByRole("cell",{name:selectedDay,exact:true})});
 await expect(todayRow.getByRole("cell").nth(1)).toHaveText("600");
 await expect(todayRow.getByRole("cell").nth(2)).toHaveText("1601");
 await expect(todayRow.getByRole("cell").nth(3)).toHaveText("2201");
 await expect(todayRow.getByRole("cell").nth(4)).toHaveText("未记录");
 await expect(todayRow.getByRole("cell").nth(5)).toHaveText("—");
 await page.getByLabel("显示范围").selectOption("7");
 await expect(page.locator("tbody tr")).toHaveCount(7);
 await page.getByLabel("显示范围").selectOption("90");
 await expect(page.locator("tbody tr")).toHaveCount(90);
 await page.getByRole("button",{name:/概览/}).first().click();
 const bodyPanel=page.locator("section.panel").filter({has:page.getByRole("heading",{name:"身体数据",exact:true})});
 await bodyPanel.getByRole("button",{name:"设置身体目标"}).click();
 await page.getByLabel("目标体重 kg",{exact:true}).fill("75");
 await page.getByLabel("目标腰围 cm（可选）",{exact:true}).fill("83.5");
 await page.getByLabel("目标体脂率 %（可选）",{exact:true}).fill("21.5");
 await expect(page.getByLabel("每日摄入目标 kcal",{exact:true})).toHaveCount(0);
 await page.getByRole("button",{name:"保存记录"}).click();
 await expect(bodyPanel.getByRole("button",{name:"编辑身体目标"})).toBeVisible();
 await bodyPanel.getByRole("button",{name:/记录身体数据/}).click();
 await page.getByLabel("体重 kg",{exact:true}).fill("80");
 await page.getByLabel("腰围 cm（可选）",{exact:true}).fill("88");
 await page.getByLabel("体脂 %（可选）",{exact:true}).fill("24");
 await page.getByRole("button",{name:"保存记录"}).click();
 await expect(bodyPanel.locator(".records").getByText("80 kg",{exact:true})).toBeVisible();
 const disclosure=bodyPanel.locator(".body-record-details");
 await disclosure.locator("summary").click();
 await expect(bodyPanel.locator(".records").getByText("80 kg",{exact:true})).toBeHidden();
 await disclosure.locator("summary").click();
 await expect(bodyPanel.locator(".records").getByText("80 kg",{exact:true})).toBeVisible();
 await bodyPanel.getByRole("button",{name:"编辑",exact:true}).click();
 await page.getByLabel("体重 kg",{exact:true}).fill("79.5");
 await page.getByRole("button",{name:"保存记录"}).click();
 await expect(bodyPanel.locator(".records").getByText("80 kg",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:/饮食记录/}).first().click();
 const nutritionPanel=page.getByRole("region",{name:"饮食目标对比",exact:true});
 await expect(nutritionPanel.getByText("尚未记录饮食，记录后再查看反馈。")).toHaveCount(2);
 await nutritionPanel.getByRole("button",{name:"编辑饮食目标"}).click();
 await expect(page.getByLabel("目标体重 kg",{exact:true})).toHaveCount(0);
 await page.getByLabel("每日摄入目标 kcal",{exact:true}).fill("600");
 await page.getByLabel("每日蛋白质目标 g",{exact:true}).fill("40");
 await page.getByRole("button",{name:"保存记录"}).click();
 await expect(nutritionPanel.getByRole("button",{name:"编辑饮食目标"})).toBeVisible();
 expect(db.profiles[0]).toMatchObject({goal_weight_kg:75,goal_waist_cm:83.5,goal_body_fat_percent:21.5});
 await page.getByRole("button",{name:/记录饮食/}).click();
 await page.getByLabel("食物与份量",{exact:true}).fill("虚构测试餐 1 份");
 await page.getByLabel("热量 kcal",{exact:true}).fill("600");
 await page.getByLabel("蛋白质 g",{exact:true}).fill("40");
 await page.getByRole("button",{name:"保存记录"}).click();
 await expect(page.getByText("虚构测试餐 1 份",{exact:true})).toBeVisible();
 await expect(nutritionPanel.locator(".goal-feedback.positive")).toHaveCount(2);
 await page.reload();
 await page.getByRole("button",{name:/饮食记录/}).first().click();
 await expect(nutritionPanel.locator(".goal-feedback.positive")).toHaveCount(2);
 await expect(page.getByText("虚构测试餐 1 份",{exact:true})).toBeVisible();
 page.once("dialog",dialog=>dialog.accept());
 await page.getByRole("button",{name:"删除",exact:true}).click();
 await expect(page.getByText("虚构测试餐 1 份",{exact:true})).toHaveCount(0);
 // Synthetic photo and mocked provider response; no real photos or API credentials.
 let photoCalls=0;
 await page.route("**/api/meal-photo",async route=>{
  photoCalls++;const body=route.request().postDataJSON();
  expect(body.diners).toBe(2);expect(body.consent).toBe(true);
  expect(body.image).toMatch(/^data:image\/jpeg;base64,/);
  await route.fulfill({json:{estimate:{food_detected:true,dishes:[{name:"虚构照片餐",grams:600,calories:1200,protein:60,carbs:150,fat:40}],uncertainty:"仅为虚构测试估算"}}});
 });
 await page.locator('input[type="file"]').last().setInputFiles({
  name:"synthetic.png",mimeType:"image/png",
  buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aMioAAAAASUVORK5CYII=","base64")
 });
 await expect(page.getByAltText("待分析的饮食照片")).toBeVisible();
 await page.getByLabel("几人分食").selectOption("2");
 await expect(page.getByRole("button",{name:"智能分析照片"})).toBeDisabled();
 expect(photoCalls).toBe(0);
 await page.getByRole("checkbox").check();
 await page.getByRole("button",{name:"智能分析照片"}).click();
 await expect(page.getByText("约 600 kcal",{exact:true})).toBeVisible();
 expect(db.food_entries).toHaveLength(0);
 await page.getByRole("button",{name:"填入记录，检查后保存"}).click();
 await expect(page.getByLabel("热量 kcal",{exact:true})).toHaveValue("600");
 await expect(page.getByLabel("蛋白质 g",{exact:true})).toHaveValue("30");
 await page.getByLabel("热量 kcal",{exact:true}).fill("550");
 await page.getByRole("button",{name:"保存记录"}).click();
 await expect(page.getByText("虚构照片餐（照片估算，2人均分）",{exact:true})).toBeVisible();
 expect(photoCalls).toBe(1);
 expect(db.food_entries[0].calories).toBe(550);
 page.once("dialog",dialog=>dialog.accept());
 await page.getByRole("button",{name:"删除",exact:true}).click();
 await expect(page.getByText("虚构照片餐（照片估算，2人均分）",{exact:true})).toHaveCount(0);
 await page.getByRole("button",{name:/设置与同步/}).click();
 const download=page.waitForEvent("download");
 await page.getByRole("button",{name:"导出我的数据"}).click();
 expect((await download).suggestedFilename()).toBe("fitness-data.json");
 await page.getByRole("button",{name:"退出登录"}).click();
 await expect(page.getByRole("heading",{name:/每一点改变/})).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>{
  const events=(window as unknown as {nativeSessions:{session:unknown}[]}).nativeSessions;
  return events.at(-1)?.session;
 })).toBeNull();
 expect(db.body_measurements[0].weight_kg).toBe(79.5);
 expect(db.food_entries).toHaveLength(0);
});
