"use client";
import { useState } from "react";
import { bodyHistory, displayInteger as fmt, type BodyMetric, type Data } from "@/lib/domain";

const metrics:{key:BodyMetric;label:string;unit:string;color:string;dash?:string}[]=[
 {key:"weight_kg",label:"体重",unit:"kg",color:"#0E3472"},
 {key:"waist_cm",label:"腰围",unit:"cm",color:"#BC536E",dash:"8 4"},
 {key:"body_fat_percent",label:"体脂率",unit:"%",color:"#1C152D",dash:"3 4"}
];
export default function BodyTrends({data}:{data:Data}){
 const [visible,setVisible]=useState<BodyMetric[]>(metrics.map(m=>m.key));
 const points=bodyHistory(data).slice(-30);
 const selected=metrics.filter(m=>visible.includes(m.key));
 const start=points.length?Date.parse(points[0].date+"T12:00:00Z"):0;
 const span=points.length?Date.parse(points.at(-1)!.date+"T12:00:00Z")-start:1;
 const x=(date:string)=>span?200+(Date.parse(date+"T12:00:00Z")-start)/span*650:525;
 return <section className="panel body-trends" aria-label="身体变化趋势">
  <div className="spread trend-heading"><h2>身体变化趋势</h2><div className="trend-options" role="group" aria-label="选择趋势曲线">{metrics.map(m=><button key={m.key} type="button" aria-pressed={visible.includes(m.key)} onClick={()=>setVisible(v=>v.includes(m.key)?v.filter(k=>k!==m.key):[...v,m.key])}><span style={{background:m.color}}/>{m.label}</button>)}</div></div>
  <p className="muted chart-note">最近 30 个记录日 · 各曲线使用独立刻度，请按同色坐标读取；曲线高度不可直接比较。空缺值不补零。</p>
  {!selected.length?<div className="empty">请选择至少一条曲线查看趋势。</div>:!points.length?<div className="empty">尚无身体记录，添加记录后显示趋势。</div>:<>
  <div className="body-chart-scroll"><svg className="body-chart" viewBox="0 0 900 310" role="img" aria-label={selected.map(m=>m.label).join("、")+"变化趋势，各自独立刻度"}>
   {[65,125,185,245].map(y=><line key={y} x1="190" y1={y} x2="860" y2={y} stroke="#DCE3EF"/>)}
   {selected.map((m,index)=>{
    const values=points.flatMap(p=>p[m.key]===null?[]:[p[m.key]!]);
    if(!values.length)return <text key={m.key} x={15+index*60} y="35" fill={m.color} fontSize="12">{m.label} 暂无</text>;
    const low=Math.min(...values),high=Math.max(...values),pad=Math.max((high-low)*0.15,1);
    const min=Math.max(0,Math.floor(low-pad)),step=Math.max(1,Math.ceil((high+pad-min)/3)),max=min+step*3;
    const y=(value:number)=>245-(value-min)/(max-min)*180;
    const axis=15+index*60;
    let path="",connected=false;
    for(const p of points){if(p[m.key]===null){connected=false;continue;}path+=(connected?" L ":" M ")+x(p.date)+" "+y(p[m.key]!);connected=true;}
    return <g key={m.key} data-metric={m.key}>
     <text x={axis} y="25" fill={m.color} fontSize="12">{m.label}</text><text x={axis} y="42" fill={m.color} fontSize="11">{m.unit}</text>
     {[0,1,2,3].map(i=><text key={i} x={axis} y={249-i*60} fill={m.color} fontSize="12">{fmt(min+(max-min)*i/3)}</text>)}
     <path d={path} fill="none" stroke={m.color} strokeWidth="3" strokeDasharray={m.dash}/>
     {points.filter(p=>p[m.key]!==null).map(p=><circle key={p.date} cx={x(p.date)} cy={y(p[m.key]!)} r="4" fill={m.color}><title>{p.date+" "+m.label+" "+fmt(p[m.key])+" "+m.unit}</title></circle>)}
    </g>;
   })}
   <text x="200" y="283" fill="#626B80" fontSize="12">{points[0].date}</text><text x="850" y="283" textAnchor="end" fill="#626B80" fontSize="12">{points.at(-1)!.date}</text>
  </svg></div>
  <details className="trend-data"><summary>查看趋势数据</summary><div className="table-scroll"><table><thead><tr><th>日期</th>{selected.map(m=><th key={m.key}>{m.label} {m.unit}</th>)}</tr></thead><tbody>{points.map(p=><tr key={p.date}><td>{p.date}</td>{selected.map(m=><td key={m.key}>{fmt(p[m.key])}</td>)}</tr>)}</tbody></table></div></details>
  {selected.some(m=>points.filter(p=>p[m.key]!==null).length<2)&&<p className="muted chart-note">单个记录显示为点；至少两个有值的记录才能形成曲线，空缺处会断开。</p>}
  </>}
 </section>;
}
