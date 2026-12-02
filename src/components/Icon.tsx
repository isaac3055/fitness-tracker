import type { SVGProps } from "react";
const paths={
 home:"M3 10 12 3l9 7M5 9v12h5v-7h4v7h5V9",
 dumbbell:"M3 8v8m3-10v12m12-12v12m3-10v8M6 12h12",
 utensils:"M4 3v6a3 3 0 0 0 6 0V3M7 3v18M18 3c-3 3-3 8 0 8h2M20 3v18",
 settings:"M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1 1-3Zm7 9a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
 calendar:"M5 5h14a2 2 0 0 1 2 2v13H3V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18",
 user:"M20 21v-2a8 8 0 0 0-16 0v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
 flame:"M13 3c1 5-4 5-3 9 2 0 3-2 3-3 6 5 6 12-1 12C3 21 3 13 7 9c0 4 1 4 2 4-1-5 2-6 4-10Z",
 activity:"M3 12h4l3-8 4 16 3-8h4",
 balance:"M12 3v18M6 21h12M4 7h16M6 7l-4 8h8L6 7Zm12 0-4 8h8l-4-8Z",
 scale:"M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 4c3-2 7-2 10 0l-2 4H9L7 7Zm5-1v3",
 ruler:"M3 8h18v9H3V8Zm4 0v4m4-4v3m4-3v4m4-4v3",
 percent:"M5 19 19 5M9 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0m12 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
 sync:"M3 10a9 9 0 0 1 16-5l2 3M21 3v5h-5M21 14A9 9 0 0 1 5 19l-2-3M3 21v-5h5",
 shield:"M12 3 3 6v6c0 5 9 9 9 9s9-4 9-9V6l-9-3Zm-4 9 3 3 5-6",
 camera:"M8 5 6 8H3v12h18V8h-3l-2-3H8Zm8 9a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
 chevron:"m9 5 7 7-7 7",
 plus:"M12 5v14M5 12h14"
};
export type IconName=keyof typeof paths;
export default function Icon({name,...props}:SVGProps<SVGSVGElement>&{name:IconName}){
 return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}><path d={paths[name]}/></svg>;
}
