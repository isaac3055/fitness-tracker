"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { configured, supabase } from "@/lib/supabase";
import { displayInteger as fmt, recentDates, dailySummary, defaultPlans, emptyData, localDate, schemas, bodyHistory, latestBody, intakeFeedback, type Data, type Row, type Table } from "@/lib/domain";
import { demoData } from "@/lib/demo";
import PhotoMeal from "./PhotoMeal";
import BodyTrends from "./BodyTrends";
import Icon, { type IconName } from "./Icon";

type Field = { key: string; label: string; type?: string; options?: string[]; optional?: boolean; min?: number; max?: number; };
const fields: Record<Table, Field[]> = {
 profiles: [{key:"height_cm",label:"身高 cm",min:50,max:250},{key:"goal_weight_kg",label:"目标体重 kg",min:20,max:400},{key:"goal_waist_cm",label:"目标腰围 cm",optional:true,min:20,max:250},{key:"goal_body_fat_percent",label:"目标体脂率 %",optional:true,min:1,max:75},{key:"calorie_target",label:"每日摄入目标 kcal",min:500,max:10000},{key:"protein_target",label:"每日蛋白质目标 g",min:0,max:500},{key:"timezone",label:"时区",type:"text"}],
 body_measurements: [{key:"logged_on",label:"日期",type:"date"},{key:"weight_kg",label:"体重 kg",min:20,max:400},{key:"body_fat_percent",label:"体脂 %",optional:true,min:1,max:75},{key:"waist_cm",label:"腰围 cm",optional:true,min:20,max:250}],
 training_plans: [{key:"day_of_week",label:"星期（0 周日，1 周一 … 6 周六）",min:0,max:6},{key:"name",label:"计划名称",type:"text"},{key:"exercises",label:"动作、组数与次数",type:"textarea"}],
 workout_logs: [{key:"logged_on",label:"日期",type:"date"},{key:"name",label:"训练名称",type:"text"},{key:"duration_minutes",label:"时长 min",min:1,max:1440},{key:"calories",label:"训练活动热量 kcal",min:0,max:15000}],
 food_entries: [{key:"logged_on",label:"日期",type:"date"},{key:"meal",label:"餐次",options:["早餐","午餐","晚餐","加餐"]},{key:"name",label:"食物与份量",type:"text"},{key:"calories",label:"热量 kcal",min:0,max:15000},{key:"protein",label:"蛋白质 g",min:0,max:1000},{key:"carbs",label:"碳水 g",min:0,max:2000},{key:"fat",label:"脂肪 g",min:0,max:1000}],
 daily_energy: [{key:"logged_on",label:"日期",type:"date"},{key:"active_kcal",label:"全天活动消耗 kcal",min:0,max:15000},{key:"resting_kcal",label:"全天静息消耗 kcal",min:0,max:10000}]
};
const titles: Record<Table,string> = { profiles:"身体与目标设置",body_measurements:"身体记录",training_plans:"训练计划",workout_logs:"训练打卡",food_entries:"饮食记录",daily_energy:"全天能量消耗" };
const tabs: [string,string,IconName][] = [["today","概览","home"],["training","训练计划","calendar"],["food","饮食记录","utensils"],["settings","设置与同步","settings"]];
const defaults: Record<string,string> = { height_cm:"175",goal_weight_kg:"70",calorie_target:"2100",protein_target:"120",timezone:"Asia/Shanghai",day_of_week:"2",meal:"早餐",calories:"0",protein:"0",carbs:"0",fat:"0" };

export default function Tracker() {
 const generation=useRef(0);
 const [session,setSession] = useState<Session|null>(null);
 const [ready,setReady] = useState(false);
 const [demo,setDemo] = useState(false);
 const [recovery,setRecovery] = useState(false);
 const [tab,setTab] = useState("today");
 const [historyDays,setHistoryDays] = useState(30);
 useEffect(()=>{window.scrollTo(0,0);},[tab]);
 const [showBodyRecords,setShowBodyRecords] = useState(false);
 const [date,setDate] = useState(localDate());
 const [data,setData] = useState<Data>(emptyData);
 const [busy,setBusy] = useState(false);
 const [message,setMessage] = useState("");
 const [editing,setEditing] = useState<{table:Table;row?:Row;draft?:Record<string,unknown>;scope?:"body"|"nutrition"}|null>(null);
 const [authMode,setAuthMode] = useState<"login"|"register"|"reset">("login");
 useEffect(()=>{
   if (!supabase) { setReady(true); return; }
   supabase.auth.getSession().then(({data,error})=>{ if(error)setMessage(error.message);generation.current++;setSession(data.session);setReady(true); });
   const {data:{subscription}} = supabase.auth.onAuthStateChange((event,current)=>{
     generation.current++;setSession(current); setData(emptyData()); setEditing(null);setShowBodyRecords(false);
     if(event==="PASSWORD_RECOVERY")setRecovery(true);
   });
   return ()=>subscription.unsubscribe();
 },[]);
 const load = useCallback(async()=>{
   if (demo) { setData(demoData()); return; }
   if (!supabase || !session) return;
   const uid = session.user.id;
   const ticket=++generation.current;
   const result = emptyData();
   for (const table of Object.keys(result) as (keyof Data)[]) {
     // Page through every row; no silent PostgREST 1,000-row truncation.
     for(let offset=0;;offset+=500) {
       const {data:rows,error} = await supabase.from(table).select("*").eq("user_id",uid).order("id").range(offset,offset+499);
       if(error)throw new Error(error.message);
       result[table].push(...rows);
       if(rows.length<500)break;
     }
   }
   if(ticket===generation.current)setData(result);
 },[session,demo]);
 useEffect(()=>{ load().catch(e=>setMessage(String(e))); },[load]);
 const run = async(action:()=>Promise<void>)=>{
   if(busy)return; setBusy(true);setMessage("");
   try { await action(); } catch(e) { setMessage(e instanceof Error?e.message:String(e)); }
   finally { setBusy(false); }
 };
 async function auth(form:FormData) {
   if(!supabase)throw new Error("请先配置 Supabase，或进入演示模式。");
   const email=String(form.get("email")).trim(), password=String(form.get("password")??"");
   if(authMode==="reset"){
     const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:location.origin});
     if(error)throw error;setMessage("如该邮箱已注册，将收到密码重置邮件。");return;
   }
   const {data:result,error}=authMode==="login"
     ? await supabase.auth.signInWithPassword({email,password})
     : await supabase.auth.signUp({email,password,options:{emailRedirectTo:location.origin}});
   if(error)throw error;
   if(!result.session)setMessage("注册成功，请前往邮箱确认后登录。");
 }
 async function save(form:FormData) {
   if(!editing || !supabase || !session || demo)return;
   const submitted=Object.fromEntries(form.entries());
   const raw=editing.table==="profiles"?{...defaults,...profile,...submitted}:submitted;
   const parsed=schemas[editing.table].safeParse(raw);
   if(!parsed.success)throw new Error(parsed.error.issues.map(i=>i.path.join(".")+": "+i.message).join("；"));
   const table=editing.table;
   const payload: Record<string,unknown>={...parsed.data,user_id:session.user.id,...(editing.row?{id:editing.row.id}:{})};
   const conflict=table==="profiles"?"user_id":table==="body_measurements"||table==="daily_energy"?"user_id,logged_on":undefined;
   const query=editing.row
     ? supabase.from(table).update(parsed.data).eq("id",editing.row.id).eq("user_id",session.user.id)
     : conflict ? supabase.from(table).upsert(payload,{onConflict:conflict}) : supabase.from(table).insert(payload);
   const {error}=await query;
   if(error)throw error;
   setEditing(null);await load();setMessage("已保存");
 }
 async function remove(table:Table,row:Row) {
   if(!supabase||demo||!session||!window.confirm("确认删除这条记录？"))return;
   const {error}=await supabase.from(table).delete().eq("id",row.id).eq("user_id",session.user.id);
   if(error)throw error;await load();
 }
 const profile=data.profiles[0];
 useEffect(()=>{ if(typeof profile?.timezone==="string") { try {setDate(localDate(new Date(),profile.timezone));} catch {setMessage("个人资料中的时区无效，请在概览中编辑身体目标并修正。");} } },[profile?.timezone]);
 const summary=dailySummary(data,date);
 const history=bodyHistory(data);
 const bodyMetrics=[{title:"体重",key:"weight_kg",goal:"goal_weight_kg",unit:"kg"},{title:"腰围",key:"waist_cm",goal:"goal_waist_cm",unit:"cm"},{title:"体脂率",key:"body_fat_percent",goal:"goal_body_fat_percent",unit:"%"}] as const;
 const goalValue=(key:string)=>profile?.[key]==null||profile[key]===""?null:Number(profile[key]);
 const nutritionKeys=new Set(["calorie_target","protein_target"]);
 const editFields=editing?fields[editing.table].filter(f=>editing.table!=="profiles"||!editing.scope||(editing.scope==="nutrition"?nutritionKeys.has(f.key):!nutritionKeys.has(f.key))):[];
 const shown=(table:keyof Data)=>data[table].filter(r=>!r.logged_on || r.logged_on===date);
 function add(table:Table,row?:Row){if(table==="body_measurements")setShowBodyRecords(true);setEditing({table,row});setMessage("");}
 function list(table:Table,rows:Row[]) {
   return <div className="records">{rows.length===0?<div className="empty">还没有记录，从第一条开始吧。</div>:rows.map(row=><article className="record" key={row.id}><div>
     <strong>{String(row.name??(table==="body_measurements"?fmt(row.weight_kg)+" kg":table==="daily_energy"?"活动 "+fmt(row.active_kcal)+" · 静息 "+fmt(row.resting_kcal):"目标设置"))}</strong>
     <p>{table==="training_plans"?["周日","周一","周二","周三","周四","周五","周六"][Number(row.day_of_week)]:String(row.logged_on??"")}</p>
     {table==="training_plans"&&<p className="multiline">{String(row.exercises)}</p>}
     {table==="food_entries"&&<p>{String(row.meal)} · {fmt(row.calories)} kcal · 蛋白质 {fmt(row.protein)} g</p>}
     {table==="workout_logs"&&<p>{fmt(row.duration_minutes)} min · {fmt(row.calories)} kcal</p>}
     {table==="body_measurements"&&<p>体脂 {fmt(row.body_fat_percent)}% · 腰围 {fmt(row.waist_cm)} cm</p>}
   </div>{!demo&&<div className="row-actions"><button disabled={busy} onClick={()=>add(table,row)}>编辑</button><button disabled={busy} onClick={()=>run(()=>remove(table,row))}>删除</button></div>}</article>)}</div>;
 }
 if(!ready)return <main className="auth"><p>正在载入…</p></main>;
 if(!session&&!demo)return <main className="auth"><div className="auth-brand">◈ FITNESS TRACKER <small>V1.0</small></div><div className="auth-card"><span className="eyebrow">健康有迹可循</span><h1>每一点改变，<br/>都值得被看见。</h1><p className="muted">记录身体、训练和饮食，让坚持有方向。</p>
   {!configured&&<div className="notice">尚未配置 Supabase。正式注册登录需完成 README 中的部署配置；可先查看演示。</div>}
   <form onSubmit={e=>{e.preventDefault();const form=new FormData(e.currentTarget);void run(()=>auth(form));}}>
     <label>邮箱<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>
     {authMode!=="reset"&&<label>密码<input name="password" type="password" autoComplete={authMode==="register"?"new-password":"current-password"} minLength={12} required maxLength={128}/><small>至少 12 位</small></label>}
     <button className="primary" disabled={busy||!configured}>{busy?"处理中…":authMode==="register"?"创建账号":authMode==="reset"?"发送重置邮件":"登录"}</button>
   </form>
   <div className="auth-links">{(["login","register","reset"] as const).filter(m=>m!==authMode).map(m=><button key={m} onClick={()=>{setAuthMode(m);setMessage("");}}>{m==="login"?"已有账号？登录":m==="register"?"创建新账号":"忘记密码"}</button>)}</div>
   <button className="demo-button" onClick={()=>{setDemo(true);setMessage("");}}>查看演示 · 仅虚构数据 →</button>
   {message&&<p role="status" className="notice">{message}</p>}
 </div><p className="auth-foot">你的健康记录，仅属于你。</p></main>;
 return <div className="app-shell">
   <aside className="sidebar"><a className="brand" href="/" aria-label="Fitness Tracker 首页"><span>FITNESS<br/>TRACKER</span></a><nav>{tabs.map(([key,label,icon])=><button key={key} className={tab===key?"nav-item active":"nav-item"} onClick={()=>{setTab(key);setEditing(null);}}><Icon name={icon}/>{label}</button>)}</nav><div className="sidebar-foot"><span className="avatar"><Icon name="user"/></span><div><strong>{demo?"演示访客":"我的账户"}</strong><small>{demo?"虚构数据 · 只读":"数据按账号隔离"}</small></div></div></aside>
   <main className={"workspace page-"+tab}><header className="topbar"><span>个人健康管理 / {tabs.find(t=>t[0]===tab)?.[1]}</span><button disabled={busy} onClick={()=>run(async()=>{generation.current++;setData(emptyData());setEditing(null);if(demo){setDemo(false);return;}const {error}=await supabase!.auth.signOut();if(error)throw error;})}>退出{demo?"演示":"登录"}</button></header>
   {demo&&<div className="demo-banner">演示模式 · 所有数据均为虚构，仅供体验界面，无法保存或同步。</div>}
   <div className="page-heading"><div><h1>{tabs.find(t=>t[0]===tab)?.[1]}</h1><p className="muted heading-note">坚持记录，慢慢变好的自己！</p></div><label className="date-picker"><Icon name="calendar"/><span className="sr-only">记录日期</span><input aria-label="记录日期" type="date" value={date} onChange={e=>setDate(e.target.value||localDate())}/></label></div>
   {message&&<div role="status" className="notice">{message}</div>}
   {recovery&&<section className="panel"><h2>设置新密码</h2><form onSubmit={e=>{e.preventDefault();const password=String(new FormData(e.currentTarget).get("newPassword"));void run(async()=>{const {error}=await supabase!.auth.updateUser({password});if(error)throw error;setRecovery(false);setMessage("密码已更新");});}}><label>新密码<input name="newPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required/></label><button className="primary" disabled={busy}>更新密码</button></form></section>}
   {tab==="today"&&<>
     <BodyTrends data={data}/>
     <section className="panel body-panel"><div className="spread"><h2>身体数据</h2><div className="actions"><button aria-label={profile?"编辑身体目标":"设置身体目标"} disabled={demo||busy} onClick={()=>setEditing({table:"profiles",row:profile,scope:"body"})}>{profile?"编辑目标":"设置目标"}</button><button className="primary" aria-label="记录身体数据" disabled={demo||busy} onClick={()=>add("body_measurements")}>记录数据</button></div></div>
      <div className="goal-grid" aria-label="身体目标对比">{bodyMetrics.map(m=>{const point=latestBody(history,m.key);return <GoalComparison key={m.key} title={m.title} current={point?.[m.key]??null} target={goalValue(m.goal)} unit={m.unit} note={point?"最近记录："+point.date:"尚无该项测量记录"}/>;})}</div>
      <details className="body-record-details" open={showBodyRecords} onToggle={e=>setShowBodyRecords(e.currentTarget.open)}><summary>身体记录与测量明细 <small>{data.body_measurements.length+data.health_measurements.length} 条</small><Icon name="chevron"/></summary>
      <p className="muted goal-footnote">各项使用最近一次有效记录，日期可能不同；目标由你自行设定。</p>
      <h3>手动记录</h3>{list("body_measurements",[...data.body_measurements].sort((a,b)=>String(b.logged_on).localeCompare(String(a.logged_on))))}
      <h3>Apple Health 测量</h3>{data.health_measurements.length?data.health_measurements.map(r=><p key={r.id}>{String(r.logged_on)} · {r.weight_kg!=null?fmt(r.weight_kg)+" kg":""} {r.body_fat_percent!=null?"体脂 "+fmt(r.body_fat_percent)+"%":""}</p>):<p className="muted">尚未从 iPhone 同步测量。</p>}</details></section>
     <div className="stat-grid overview-energy"><Stat icon="flame" label="今日摄入" value={summary.intakeRecorded?summary.intake:"—"} unit="kcal" note={summary.intakeRecorded?(profile?"目标 "+fmt(profile.calorie_target)+" kcal":"先设置个人目标"):"尚未记录饮食"}/><Stat icon="activity" label="全天总消耗" value={summary.expenditure??"—"} unit="kcal" note="活动 + 静息 · 截至同步时刻"/><Stat icon="balance" label="热量差额" value={summary.deficit??"—"} unit="kcal" note={!summary.intakeRecorded?"尚未记录饮食，暂不计算":summary.expenditure===null?"消耗数据不完整":"总消耗 − 已记录摄入；正数为缺口"}/></div>
     <section className="panel energy-breakdown" aria-label="消耗分项">
      <div className="spread"><h2>消耗分项 · {date}</h2><button onClick={()=>setTab("training")}>查看每日明细 ↗</button></div>
      <div className="energy-components"><p><span>活动消耗（对照红环）</span><strong>{fmt(summary.active)} <small>kcal</small></strong></p><p><span>静息消耗</span><strong>{fmt(summary.resting)} <small>kcal</small></strong></p></div>
      <p className="muted">来源：{summary.source}{summary.timezone?" · 日界线："+summary.timezone:""}{summary.syncedAt?" · 同步于 "+new Date(summary.syncedAt).toLocaleString():""}。红色活动圆环不包含静息消耗；请核对相同日期，数据以最近同步为准。</p>
      {(summary.active===null||summary.resting===null)&&<p className="muted">部分能量尚无可读记录。请检查 iPhone 健康 App 中的活动能量、静息能量以及读取权限，再在手机 App 同步。</p>}
     </section>

   </>}
   {tab==="training"&&<><section className="panel"><div className="spread"><h2>每周训练计划</h2><div className="actions"><button disabled={demo||busy||data.training_plans.length>0} onClick={()=>run(async()=>{const {error}=await supabase!.from("training_plans").insert(defaultPlans.map(p=>({...p,user_id:session!.user.id})));if(error)throw error;await load();})}>载入默认计划</button><button className="primary" disabled={demo||busy} onClick={()=>add("training_plans")}><Icon name="plus"/>添加计划</button></div></div><p className="muted">默认周一、周五休息；其余日程可自由编辑。</p>{list("training_plans",[...data.training_plans].sort((a,b)=>Number(a.day_of_week)-Number(b.day_of_week)))}</section><section className="panel"><div className="spread"><h2>当日训练打卡</h2><button disabled={demo||busy} onClick={()=>add("workout_logs")}><Icon name="plus"/>记录训练</button></div>{list("workout_logs",shown("workout_logs"))}<h3>Apple Health 训练</h3>{shown("health_workouts").map(r=><p key={r.id}>类型 {String(r.activity_type)} · {fmt(r.duration_minutes)} min · {fmt(r.calories)} kcal</p>)}<p className="muted">手动打卡与 Apple Health 训练分别显示；两者均不会重复增加全天消耗。</p></section><section className="panel">
    <div className="spread"><h2>每日热量明细</h2><label className="history-range">显示范围<select value={historyDays} onChange={e=>setHistoryDays(Number(e.target.value))}>{[7,30,90].map(n=><option key={n} value={n}>最近 {n} 天</option>)}</select></label></div>
    <p className="muted">截至 {date}，按日期从新到旧排列。活动消耗可与同日红色活动圆环对照。</p>
    <div className="table-scroll"><table><thead><tr><th>日期</th><th>活动 kcal</th><th>静息 kcal</th><th>总消耗 kcal</th><th>摄入 kcal</th><th>差额 kcal</th><th>蛋白质 g</th><th>来源</th></tr></thead><tbody>{recentDates(date,historyDays).map(day=>{
     const s=dailySummary(data,day);
     return <tr key={day}><td>{day}</td><td>{fmt(s.active)}</td><td>{fmt(s.resting)}</td><td>{fmt(s.expenditure)}</td><td>{s.intakeRecorded?fmt(s.intake):"未记录"}</td><td>{fmt(s.deficit)}</td><td>{s.intakeRecorded?fmt(s.protein):"—"}</td><td>{s.source}</td></tr>;
    })}</tbody></table></div>
    <p className="muted">总消耗 = 活动 + 静息，不再叠加训练热量。缺失数据以“—”表示；没有饮食记录时不计算差额。有饮食记录仍可能未记完整，差额仅反映已记录数据。HealthKit 每次同步重算最近 90 天的每日汇总。</p>
   </section></>}
   {tab==="food"&&<><section className="panel goal-panel" aria-label="饮食目标对比">
     <div className="spread"><div><span className="eyebrow">DAILY NUTRITION</span><h2>饮食目标对比</h2></div><button className="primary" disabled={demo||busy} onClick={()=>setEditing({table:"profiles",row:profile,scope:"nutrition"})}>{profile?"编辑饮食目标":"设置饮食目标"}</button></div>
     <div className="goal-grid nutrition-goals"><GoalComparison title="热量摄入" current={summary.intakeRecorded?summary.intake:null} target={goalValue("calorie_target")} unit="kcal" note={date+" · 已记录摄入"} feedback={intakeFeedback("calories",summary.intakeRecorded?summary.intake:null,goalValue("calorie_target"))}/>
     <GoalComparison title="蛋白质摄入" current={summary.intakeRecorded?summary.protein:null} target={goalValue("protein_target")} unit="g" note={date+" · 已记录摄入"} feedback={intakeFeedback("protein",summary.intakeRecorded?summary.protein:null,goalValue("protein_target"))}/></div>
     <p className="muted goal-footnote">反馈仅对照你设定的目标与所选日期已保存的饮食，未记录不等于未摄入。热量的 90%–110% 作为“接近目标”的显示范围，不代表医学评估。</p>
    </section><div className="stat-grid nutrition-macros"><Stat label="碳水化合物" value={fmt(shown("food_entries").reduce((s,r)=>s+Number(r.carbs),0))} unit="g"/><Stat label="脂肪" value={fmt(shown("food_entries").reduce((s,r)=>s+Number(r.fat),0))} unit="g"/></div><section className="panel"><div className="spread"><h2>今天吃了什么</h2><button className="primary" disabled={demo||busy} onClick={()=>add("food_entries")}><Icon name="plus"/>记录饮食</button></div><p className="muted">可手动填写，或使用下方照片估算。保存前请检查份量与营养数据。</p>{list("food_entries",shown("food_entries"))}</section>{!demo&&!editing&&<PhotoMeal key={session?.user.id+date} onUse={draft=>{setMessage("");setEditing({table:"food_entries",draft});}}/>}</>}

   {tab==="settings"&&<><section className="panel sync-panel"><span className="section-symbol"><Icon name="sync"/></span><span className="eyebrow">APPLE HEALTH</span><h2>在 iPhone 上授权，一处查看健康记录。</h2><p>使用配套 iOS App 登录同一账号，授权后主动同步。网页无法直接读取 HealthKit。</p><p>同步范围：活动与静息能量、步数、运动时长与类型、心率、体重和体脂。腰围手动记录。</p><button disabled={busy} onClick={()=>run(load)}>刷新同步数据</button><p className="muted">最近同步：{data.health_daily.length?new Date(Math.max(...data.health_daily.map(r=>new Date(String(r.synced_at)).getTime()))).toLocaleString():"尚未同步"}。拒绝读取权限时系统可能返回空数据，不能据此判断授权状态。</p></section><section className="panel privacy-panel"><span className="section-symbol"><Icon name="shield"/></span><h2>数据与隐私</h2><p>支持导出全部记录与删除账号。账号删除会同时删除全部健康记录，无法恢复。</p><div className="actions"><button disabled={demo||busy} onClick={()=>{const json=JSON.stringify(data,null,2);const native=(window as unknown as {webkit?:{messageHandlers?:{fitnessExport?:{postMessage:(value:string)=>void}}}}).webkit?.messageHandlers?.fitnessExport;if(native){native.postMessage(json);return;}const blob=new Blob([json],{type:"application/json"});const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="fitness-data.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}}>导出我的数据</button><button className="danger" disabled={demo||busy} onClick={()=>{if(window.prompt("此操作永久删除账号及全部记录。输入 DELETE 确认")!=="DELETE")return;void run(async()=>{const {error}=await supabase!.rpc("delete_my_account");if(error)throw error;await supabase!.auth.signOut({scope:"local"});setSession(null);setData(emptyData());});}}>删除账号与全部数据</button></div></section></>}
   {editing&&!demo&&<div className="modal-backdrop"><section className="modal" role="dialog" aria-modal="true" aria-label={titles[editing.table]}><div className="spread"><h2>{editing.row?"编辑":"添加"}{titles[editing.table]}</h2><button aria-label="关闭编辑" disabled={busy} onClick={()=>setEditing(null)}>✕</button></div><form key={editing.table+(editing.row?.id??"new")} onSubmit={e=>{e.preventDefault();const form=new FormData(e.currentTarget);void run(()=>save(form));}}><div className="form-grid">{editFields.map(field=><label key={field.key}>{field.label}{field.optional?"（可选）":""}{field.options?<select name={field.key} defaultValue={String((editing.row??editing.draft)?.[field.key]??defaults[field.key]??"")}>{field.options.map(o=><option key={o}>{o}</option>)}</select>:field.type==="textarea"?<textarea name={field.key} required maxLength={4000} defaultValue={String((editing.row??editing.draft)?.[field.key]??"")}/>:<input name={field.key} type={field.type??"number"} step={field.key==="day_of_week"?"1":"any"} min={field.min} max={field.max} required={!field.optional} maxLength={field.type==="text"?100:undefined} defaultValue={String((editing.row??editing.draft)?.[field.key]??(field.type==="date"?date:defaults[field.key]??""))}/>}</label>)}</div><div className="actions"><button className="primary" disabled={busy}>{busy?"保存中…":"保存记录"}</button><button type="button" disabled={busy} onClick={()=>setEditing(null)}>取消</button></div>{message&&<p role="status" className="notice">{message}</p>}</form></section></div>}
   <footer>FITNESS TRACKER V1.0 · 按自己的节奏，持续向前。</footer></main>
 </div>;
}
function Stat({label,value,unit,note,icon}:{label:string;value:string|number;unit:string;note?:string;icon?:IconName}) {
 return <article className={"stat"+(icon==="balance"?" balance-stat":"")}><span className="stat-label">{icon&&<Icon name={icon}/>}<span>{label}</span></span><div><strong>{fmt(value)}</strong><small>{unit}</small></div>{note&&<p>{note}</p>}</article>;
}

function GoalComparison({title,current,target,unit,note,feedback}:{title:string;current:number|null;target:number|null;unit:string;note:string;feedback?:{tone:string;text:string}}) {
 const delta=current!==null&&target!==null?current-target:null;
 const difference=delta===null?(target===null?"尚未设置目标":"尚无记录"):
  delta===0?"与目标一致":(delta>0?"高于目标 ":"低于目标 ")+(Math.abs(delta)<1?"不足 1":fmt(Math.abs(delta)))+" "+unit;
 return <article className={"goal-card"+(!feedback?" body-goal":"")} aria-label={title+"目标对比"}>
  <h3><Icon name={title==="体重"?"scale":title==="腰围"?"ruler":title==="体脂率"?"percent":title==="热量摄入"?"flame":"utensils"}/>{title}</h3>
  {feedback?<><dl><div><dt>已记录</dt><dd>{fmt(current)} <small>{unit}</small></dd></div><div><dt>目标</dt><dd>{fmt(target)} <small>{unit}</small></dd></div></dl>
   <p className="goal-difference">{difference}</p><p className="muted">{note}</p>
   <p className={"goal-feedback "+feedback.tone}><span>{feedback.tone==="positive"?"✓ ":feedback.tone==="caution"?"提示：":"待完善："}</span>{feedback.text}</p></>:
   <><div className="body-current"><strong>{fmt(current)}</strong><small>{unit}</small></div><p className="body-target">目标：{fmt(target)} {unit}</p><p className="sr-only">{difference}；{note}</p></>}
 </article>;
}
