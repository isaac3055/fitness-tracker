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
 const x=(date:string)=>span?80+(Date.parse(date+"T12:00:00Z")-start)/span*820:490;
 return <section className="panel body-trends" aria-label="身体变化趋势">
  <div className="spread trend-heading"><h2>身体变化趋势</h2><div className="trend-options" role="group" aria-label="选择趋势曲线">{metrics.map(m=><button key={m.key} type="button" aria-pressed={visible.includes(m.key)} onClick={()=>setVisible(v=>v.includes(m.key)?v.filter(k=>k!==m.key):[...v,m.key])}><span style={{background:m.color}}/>{m.label}</button>)}</div></div>
  
  {!selected.length?<div className="empty">请选择至少一条曲线查看趋势。</div>:!points.length?<div className="empty">尚无身体记录，添加记录后显示趋势。</div>:<>
  <div className="body-chart-scroll"><svg className="body-chart" viewBox="0 0 1100 240" role="img" aria-label={selected.map(m=>m.label).join("、")+"变化趋势，各自独立刻度"}>
   {[55,87.5,120,152.5,185].map(y=><line key={y} x1="80" y1={y} x2="900" y2={y} stroke="#E7EAF0"/>)}
   {selected.map(m=>{
    const axis=m.key==="weight_kg"?80:m.key==="waist_cm"?950:1040;
    const labelX=m.key==="weight_kg"?18:axis+10;
    const values=points.flatMap(p=>p[m.key]===null?[]:[p[m.key]!]);
    if(!values.length)return <text key={m.key} x={labelX} y="35" fill={m.color} fontSize="13">{m.label} 暂无</text>;
    const low=Math.min(...values),high=Math.max(...values),pad=Math.max((high-low)*0.15,1);
    const min=Math.max(0,Math.floor(low-pad)),step=Math.max(1,Math.ceil((high+pad-min)/4)),max=min+step*4;
    const y=(value:number)=>185-(value-min)/(max-min)*130;
    let path="",connected=false;
    for(const p of points){if(p[m.key]===null){connected=false;continue;}path+=(connected?" L ":" M ")+x(p.date)+" "+y(p[m.key]!);connected=true;}
    return <g key={m.key} data-metric={m.key}>
     <text x={labelX} y="25" fill={m.color} fontSize="13">{m.label}</text><text x={labelX} y="42" fill={m.color} fontSize="12">{m.unit}</text>
     <line x1={axis} y1="55" x2={axis} y2="185" stroke={m.color} opacity=".45"/>
     {[0,1,2,3,4].map(i=><g key={i}><line x1={axis-4} x2={axis+4} y1={185-i*32.5} y2={185-i*32.5} stroke={m.color}/><text x={m.key==="weight_kg"?axis-12:axis+10} y={189-i*32.5} textAnchor={m.key==="weight_kg"?"end":"start"} fill={m.color} fontSize="13">{fmt(min+(max-min)*i/4)}</text></g>)}
     <path d={path} fill="none" stroke={m.color} strokeWidth="3" strokeDasharray={m.dash}/>
     {points.filter(p=>p[m.key]!==null).map(p=><circle key={p.date} cx={x(p.date)} cy={y(p[m.key]!)} r="4" fill={m.color}><title>{p.date+" "+m.label+" "+fmt(p[m.key])+" "+m.unit}</title></circle>)}
    </g>;
   })}
   {points.filter((_,i)=>i%Math.max(1,Math.ceil((points.length-1)/6))===0||i===points.length-1).map(p=><text key={p.date} x={x(p.date)} y="216" textAnchor="middle" fill="#626B80" fontSize="12">{p.date.slice(5).replace("-","/")}</text>)}

  </svg></div>
  <div className="chart-legend">{selected.map(m=><span key={m.key}><svg width="32" height="12" viewBox="0 0 32 12" aria-hidden="true"><path d="M1 6H31" stroke={m.color} strokeWidth="2.5" strokeDasharray={m.dash}/></svg>{m.label} ({m.unit})</span>)}</div>
  <details className="trend-data"><summary>查看趋势数据与说明</summary><p className="muted chart-note">最近 30 个记录日，各曲线使用独立刻度，请按同色坐标读取；曲线高度不可直接比较，空缺值不补零。</p><div className="table-scroll"><table><thead><tr><th>日期</th>{selected.map(m=><th key={m.key}>{m.label} {m.unit}</th>)}</tr></thead><tbody>{points.map(p=><tr key={p.date}><td>{p.date}</td>{selected.map(m=><td key={m.key}>{fmt(p[m.key])}</td>)}</tr>)}</tbody></table></div></details>
  {selected.some(m=>points.filter(p=>p[m.key]!==null).length<2)&&<p className="muted chart-note">单个记录显示为点；至少两个有值的记录才能形成曲线，空缺处会断开。</p>}
  </>}
 </section>;
}
