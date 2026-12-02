"use client";
import { useEffect } from "react";
import { supabase } from "../lib/supabase";
export default function NativeSessionBridge() {
 useEffect(()=>{
  const handler=(window as unknown as {webkit?:{messageHandlers?:{fitnessSession?:{postMessage:(v:unknown)=>void}}}}).webkit?.messageHandlers?.fitnessSession;
  if(!handler||!supabase)return;
  const send=(session:unknown)=>handler.postMessage({session});
  // Subscribe before reading the session, and discard a stale initial read.
  let revision=0,alive=true;
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{revision++;if(alive)send(session);});
  const initial=revision;
  void supabase.auth.getSession().then(({data,error})=>{if(alive&&revision===initial)send(error?null:data.session);});
  const refresh=()=>{const ticket=++revision;void supabase!.auth.getSession().then(({data,error})=>{if(alive&&revision===ticket)send(error?null:data.session);});};
  window.addEventListener("fitness-native-ready",refresh);
  return ()=>{alive=false;subscription.unsubscribe();window.removeEventListener("fitness-native-ready",refresh);};
 },[]);
 return null;
}
