import { z } from "zod";
export const dateSchema = z.iso.date();
const number = (min: number, max: number) => z.coerce.number().finite().min(min).max(max);
export const schemas = {
  profiles: z.object({
    height_cm: number(50, 250), goal_weight_kg: number(20, 400),
    goal_waist_cm: z.preprocess(v => v === "" || v === undefined ? null : v, number(20, 250).nullable()),
    goal_body_fat_percent: z.preprocess(v => v === "" || v === undefined ? null : v, number(1, 75).nullable()),
    calorie_target: number(500, 10000), protein_target: number(0, 500),
    timezone: z.string().refine(v => { try { new Intl.DateTimeFormat("en", {timeZone:v}); return true; } catch { return false; } }, "请输入有效时区")
  }),
  body_measurements: z.object({
    logged_on: dateSchema, weight_kg: number(20, 400),
    body_fat_percent: z.preprocess(v => v === "" ? null : v, number(1, 75).nullable()),
    waist_cm: z.preprocess(v => v === "" ? null : v, number(20, 250).nullable())
  }),
  training_plans: z.object({
    day_of_week: number(0, 6).int(), name: z.string().trim().min(1).max(100),
    exercises: z.string().trim().min(1).max(4000)
  }),
  workout_logs: z.object({
    logged_on: dateSchema, name: z.string().trim().min(1).max(100),
    duration_minutes: number(1, 1440), calories: number(0, 15000)
  }),
  food_entries: z.object({
    logged_on: dateSchema, meal: z.enum(["早餐", "午餐", "晚餐", "加餐"]),
    name: z.string().trim().min(1).max(100), calories: number(0, 15000),
    protein: number(0, 1000), carbs: number(0, 2000), fat: number(0, 1000)
  }),
  daily_energy: z.object({
    logged_on: dateSchema, active_kcal: number(0, 15000), resting_kcal: number(0, 10000)
  })
};
export type Table = keyof typeof schemas;
export type Row = { id: string; user_id?: string; [key: string]: unknown };
export type Data = Record<Table | "health_daily" | "health_workouts" | "health_measurements", Row[]>;
export const emptyData = (): Data => ({
  profiles: [], body_measurements: [], training_plans: [], workout_logs: [],
  food_entries: [], daily_energy: [], health_daily: [], health_workouts: [], health_measurements: []
});
export function localDate(date = new Date(), timezone?: string): string {
  if (timezone) return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,"0"), String(date.getDate()).padStart(2,"0")].join("-");
}
export function dayOfWeek(date: string) { return new Date(date + "T12:00:00Z").getUTCDay(); }
export function energyBalance(intake: number, active: number | null, resting: number | null) {
  if (active === null || resting === null) return { expenditure: null, deficit: null };
  const expenditure = active + resting;
  return { expenditure, deficit: expenditure - intake };
}
export function dailySummary(data: Data, date: string) {
  const food = data.food_entries.filter(r => r.logged_on === date);
  const health = data.health_daily.find(r => r.logged_on === date);
  const manual = data.daily_energy.find(r => r.logged_on === date);
  // Imported daily energy already includes workouts; never add workout calories again.
  // Do not combine a partial HealthKit total with manual energy for the same day.
  const source = health ?? manual;
  const value = (key: string) => {
    if(source?.[key] == null || source[key] === "")return null;
    const n=Number(source[key]);return Number.isFinite(n)?n:null;
  };
  const intake = food.reduce((sum,r) => sum + Number(r.calories), 0);
  const protein = food.reduce((sum,r) => sum + Number(r.protein), 0);
  const active=value("active_kcal"),resting=value("resting_kcal");
  const balance=energyBalance(intake,active,resting);
  return { intake, protein, active, resting, intakeRecorded:food.length>0,
    ...balance, deficit:food.length?balance.deficit:null,
    syncedAt:health?.synced_at == null?null:String(health.synced_at),
    timezone:health?.timezone == null?null:String(health.timezone),
    source: health ? "Apple Health" : manual ? "手动" : "尚无消耗数据",
    steps: health?.steps ?? null };
}
export function weightTrend(data: Data) {
  const byDay = new Map<string, number>();
  for (const r of [...data.health_measurements].sort((a,b) => String(a.measured_at).localeCompare(String(b.measured_at))))
    if (r.weight_kg != null) byDay.set(String(r.logged_on), Number(r.weight_kg));
  // A deliberate manual measurement overrides the imported measurement for that date.
  for (const r of data.body_measurements) byDay.set(String(r.logged_on), Number(r.weight_kg));
  return [...byDay].sort(([a],[b]) => a.localeCompare(b)).map(([date,weight]) => ({date,weight}));
}
export const defaultPlans = [
  { day_of_week: 2, name: "全身力量 A", exercises: "坐姿推胸/自由卧推 4×8\n高位下拉 4×8\n坐姿推肩 4×8\n腿举 4×8" },
  { day_of_week: 3, name: "有氧爬坡", exercises: "按个人耐受调整坡度和时长，记录实际完成情况" },
  { day_of_week: 4, name: "全身力量 B", exercises: "坐姿推胸/自由卧推 4×8\n高位下拉 4×8\n飞鸟 4×8\n腿弯举 4×8" },
  { day_of_week: 6, name: "全身力量 A", exercises: "坐姿推胸/自由卧推 4×8\n高位下拉 4×8\n坐姿推肩 4×8\n腿举 4×8" },
  { day_of_week: 0, name: "有氧爬坡", exercises: "按个人耐受调整，轻松恢复" }
];

// Display only: preserve full-precision stored values and calculation inputs.
export function displayInteger(value:unknown):string {
  if(value==null || value==="" || typeof value==="boolean")return "—";
  const number=typeof value==="number"?value:typeof value==="string"?Number(value):NaN;
  if(!Number.isFinite(number))return "—";
  return String(Math.round(number)||0);
}
// Calendar dates, independent of the browser timezone or daylight-saving changes.
export function recentDates(end:string,count:number):string[] {
  dateSchema.parse(end);
  if(!Number.isInteger(count)||count<1||count>90)throw new Error("Date range must be 1–90 days");
  const date=new Date(end+"T12:00:00Z");
  return Array.from({length:count},(_,i)=>{
    const d=new Date(date);d.setUTCDate(d.getUTCDate()-i);return d.toISOString().slice(0,10);
  });
}

export type BodyMetric = "weight_kg" | "waist_cm" | "body_fat_percent";
export type BodyPoint = { date:string; weight_kg:number|null; waist_cm:number|null; body_fat_percent:number|null };
export function bodyHistory(data:Data):BodyPoint[] {
  const byDay=new Map<string,BodyPoint>();
  const accept=(row:Row)=>{
    const date=String(row.logged_on);
    if(!dateSchema.safeParse(date).success)return;
    const point=byDay.get(date)??{date,weight_kg:null,waist_cm:null,body_fat_percent:null};
    for(const key of ["weight_kg","waist_cm","body_fat_percent"] as const){
      const raw=row[key];
      if(raw!==null&&raw!==undefined&&raw!==""&&Number.isFinite(Number(raw)))point[key]=Number(raw);
    }
    byDay.set(date,point);
  };
  for(const row of [...data.health_measurements].sort((a,b)=>String(a.measured_at).localeCompare(String(b.measured_at))||a.id.localeCompare(b.id)))accept(row);
  // Manual non-empty fields override imports for that date, independently per metric.
  for(const row of data.body_measurements)accept(row);
  return [...byDay.values()].filter(p=>p.weight_kg!==null||p.waist_cm!==null||p.body_fat_percent!==null).sort((a,b)=>a.date.localeCompare(b.date));
}
export function latestBody(history:BodyPoint[],metric:BodyMetric){
  return [...history].reverse().find(p=>p[metric]!==null)??null;
}
export function intakeFeedback(kind:"calories"|"protein",current:number|null,target:number|null){
  if(current===null)return {tone:"neutral",text:"尚未记录饮食，记录后再查看反馈。"};
  if(target===null||!Number.isFinite(target)||target<=0)return {tone:"neutral",text:"尚未设置有效目标，请先设置饮食目标。"};
  const ratio=current/target;
  if(kind==="calories"){
    if(ratio<0.9)return {tone:"caution",text:"已记录摄入低于目标，请确认是否记全，并按计划安排后续饮食。"};
    if(ratio<=1.1)return {tone:"positive",text:"已记录摄入接近目标，继续保持规律记录。"};
    return {tone:"caution",text:"已记录摄入超过目标，可复盘份量；无需用不吃下一餐补偿。"};
  }
  if(ratio<1)return {tone:"caution",text:"已记录蛋白质尚未达到目标，可在后续饮食中安排蛋白质食物。"};
  return {tone:"positive",text:"已记录蛋白质达到目标，无需为了更高数值继续追加。"};
}
