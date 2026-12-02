import { demoData } from "../src/lib/demo";
import { describe, it, expect, vi } from "vitest";
import { bodyHistory, latestBody, intakeFeedback, displayInteger,recentDates,schemas, emptyData, dailySummary, energyBalance, localDate, dayOfWeek, weightTrend, defaultPlans } from "../src/lib/domain";
describe("energy accounting",()=>{
 it("does not add workout calories twice",()=>{
  const d=emptyData();
  d.food_entries=[{id:"f",logged_on:"2026-01-01",calories:1800,protein:110}];
  d.workout_logs=[{id:"w",logged_on:"2026-01-01",calories:400}];
  d.daily_energy=[{id:"m",logged_on:"2026-01-01",active_kcal:500,resting_kcal:1600}];
  d.health_daily=[{id:"h",logged_on:"2026-01-01",active_kcal:600,resting_kcal:1600}];
  expect(dailySummary(d,"2026-01-01")).toMatchObject({intake:1800,protein:110,expenditure:2200,deficit:400,source:"Apple Health"});
 });
 it("keeps missing/partial burn unknown",()=>{
  expect(energyBalance(1800,null,1600).deficit).toBeNull();
  const d=emptyData();
  d.daily_energy=[{id:"m",logged_on:"2026-01-01",active_kcal:500,resting_kcal:1600}];
  d.health_daily=[{id:"h",logged_on:"2026-01-01",active_kcal:100,resting_kcal:null}];
  expect(dailySummary(d,"2026-01-01").deficit).toBeNull();
 });
 it("retains an explicit zero",()=>expect(energyBalance(0,0,0)).toEqual({expenditure:0,deficit:0}));
});
describe("validation and date boundaries",()=>{
 it("rejects invalid calendar dates, NaN and negative nutrition",()=>{
  expect(schemas.body_measurements.safeParse({logged_on:"2026-02-30",weight_kg:80}).success).toBe(false);
  expect(schemas.daily_energy.safeParse({logged_on:"2026-01-01",active_kcal:NaN,resting_kcal:1500}).success).toBe(false);
  expect(schemas.food_entries.safeParse({logged_on:"2026-01-01",meal:"早餐",name:"egg",calories:-1,protein:0,carbs:0,fat:0}).success).toBe(false);
 });
 it("accepts empty optional body fields",()=>{
  expect(schemas.body_measurements.parse({logged_on:"2026-01-01",weight_kg:80,body_fat_percent:"",waist_cm:""}).waist_cm).toBeNull();
 });
 it("does not derive a Chinese day from UTC",()=>{
  expect(localDate(new Date("2026-01-01T18:00:00Z"),"Asia/Shanghai")).toBe("2026-01-02");
  expect(dayOfWeek("2026-11-23")).toBe(1);
 });
 it("keeps Monday and Friday off",()=>{ const days=defaultPlans.map(p=>p.day_of_week); expect(days).not.toContain(1); expect(days).not.toContain(5); });
});
describe("measurement provenance",()=>{
 it("takes latest imported weight and deliberate manual override",()=>{
  const d=emptyData();
  d.health_measurements=[
   {id:"h2",logged_on:"2026-01-01",measured_at:"2026-01-01T12:00:00Z",weight_kg:79},
   {id:"h1",logged_on:"2026-01-01",measured_at:"2026-01-01T08:00:00Z",weight_kg:80},
   {id:"fat",logged_on:"2026-01-02",measured_at:"2026-01-02T08:00:00Z",body_fat_percent:22}
  ];
  expect(weightTrend(d)).toEqual([{date:"2026-01-01",weight:79}]);
  d.body_measurements=[{id:"m",logged_on:"2026-01-01",weight_kg:78}];
  expect(weightTrend(d)).toEqual([{date:"2026-01-01",weight:78}]);
 });
});

describe("daily display and calendar history",()=>{
 it("shows daily components without counting workout energy twice or mixing partial sources",()=>{
  const d=emptyData();
  d.health_daily=[{id:"h",logged_on:"2026-01-01",active_kcal:600.123,resting_kcal:1600.456,synced_at:"2026-01-01T15:00:00Z",timezone:"Asia/Shanghai"}];
  d.workout_logs=[{id:"w",logged_on:"2026-01-01",calories:400}];
  expect(dailySummary(d,"2026-01-01")).toMatchObject({active:600.123,resting:1600.456,expenditure:expect.closeTo(2200.579,8),intakeRecorded:false,deficit:null,timezone:"Asia/Shanghai"});
  d.food_entries=[{id:"f",logged_on:"2026-01-01",calories:0,protein:0}];
  expect(dailySummary(d,"2026-01-01")).toMatchObject({intakeRecorded:true,deficit:expect.closeTo(2200.579,8)});
  d.health_daily[0].resting_kcal=null;
  d.daily_energy=[{id:"m",logged_on:"2026-01-01",active_kcal:500,resting_kcal:1700}];
  expect(dailySummary(d,"2026-01-01")).toMatchObject({active:600.123,resting:null,expenditure:null,deficit:null});
 });
 it("rounds display values while retaining precision, explicit zero and missing values",()=>{
  for(const [value,expected] of [[1234.56789,"1235"],[68.6,"69"],[0,"0"],[-0.1,"0"],[null,"—"],["","—"],[NaN,"—"],[Infinity,"—"],["600.8","601"]] as const)
   expect(displayInteger(value)).toBe(expected);
  const d=emptyData();d.body_measurements=[{id:"m",logged_on:"2026-01-01",weight_kg:68.56789}];
  expect(weightTrend(d)[0].weight).toBe(68.56789);
 });
 it("keeps history on calendar days across year/leap-day/DST boundaries",()=>{
  expect(recentDates("2026-01-01",3)).toEqual(["2026-01-01","2025-12-31","2025-12-30"]);
  expect(recentDates("2024-03-01",2)).toEqual(["2024-03-01","2024-02-29"]);
  expect(recentDates("2026-03-09",3)).toEqual(["2026-03-09","2026-03-08","2026-03-07"]);
  expect(recentDates("2026-11-29",90)).toHaveLength(90);
  expect(()=>recentDates("2026-02-30",7)).toThrow();
 });
});

it("keeps demo data on the profile day when Shanghai is already tomorrow",()=>{
 vi.useFakeTimers();vi.setSystemTime(new Date("2026-11-29T16:30:00Z"));
 try {
  const demo=demoData(),day=localDate(new Date(),String(demo.profiles[0].timezone));
  expect(day).toBe("2026-11-30");
  expect(demo.food_entries[0].logged_on).toBe(day);
  expect(dailySummary(demo,day)).toMatchObject({intake:520,active:450,resting:1500});
  expect(demo.body_measurements.at(-1)?.logged_on).toBe(day);
 }finally{vi.useRealTimers();}
});

describe("body metrics and separated goals",()=>{
 it("merges same-day imported metrics independently and keeps missing values missing",()=>{
  const d=emptyData();
  d.health_measurements=[
   {id:"weight-2",logged_on:"2026-01-01",measured_at:"2026-01-01T12:00:00Z",weight_kg:82},
   {id:"weight-1",logged_on:"2026-01-01",measured_at:"2026-01-01T08:00:00Z",weight_kg:83},
   {id:"fat",logged_on:"2026-01-01",measured_at:"2026-01-01T10:00:00Z",body_fat_percent:24},
   {id:"fat-2",logged_on:"2026-01-03",measured_at:"2026-01-03T10:00:00Z",body_fat_percent:23}
  ];
  d.body_measurements=[{id:"manual",logged_on:"2026-01-01",weight_kg:81.5,waist_cm:88,body_fat_percent:null}];
  const history=bodyHistory(d);
  expect(history).toEqual([
   {date:"2026-01-01",weight_kg:81.5,waist_cm:88,body_fat_percent:24},
   {date:"2026-01-03",weight_kg:null,waist_cm:null,body_fat_percent:23}
  ]);
  expect(latestBody(history,"weight_kg")?.date).toBe("2026-01-01");
  expect(latestBody(history,"body_fat_percent")?.date).toBe("2026-01-03");
  expect(latestBody([],"waist_cm")).toBeNull();
 });
 it("allows optional goals and validates their ranges without losing precision",()=>{
  const base={height_cm:175,goal_weight_kg:75,calorie_target:2100,protein_target:120,timezone:"Asia/Shanghai"};
  expect(schemas.profiles.parse({...base,goal_waist_cm:"",goal_body_fat_percent:""}).goal_waist_cm).toBeNull();
  expect(schemas.profiles.parse({...base,goal_waist_cm:83.5,goal_body_fat_percent:21.5})).toMatchObject({goal_waist_cm:83.5,goal_body_fat_percent:21.5});
  expect(schemas.profiles.safeParse({...base,goal_waist_cm:0}).success).toBe(false);
  expect(schemas.profiles.safeParse({...base,goal_body_fat_percent:101}).success).toBe(false);
 });
 it("does not reward missing/low calorie intake or invent protein targets",()=>{
  expect(intakeFeedback("calories",null,2000).tone).toBe("neutral");
  expect(intakeFeedback("calories",0,2000).tone).toBe("caution");
  expect(intakeFeedback("calories",1800,2000).tone).toBe("positive");
  expect(intakeFeedback("calories",2200,2000).tone).toBe("positive");
  expect(intakeFeedback("calories",2201,2000).tone).toBe("caution");
  expect(intakeFeedback("protein",80,100).tone).toBe("caution");
  expect(intakeFeedback("protein",100,100).tone).toBe("positive");
  expect(intakeFeedback("protein",100,0).tone).toBe("neutral");
 });
});
