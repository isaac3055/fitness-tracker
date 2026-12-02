\set ON_ERROR_STOP on
begin;
insert into auth.users(id,email) values
 ('31000000-0000-0000-0000-000000000001','goal-a@example.invalid'),
 ('32000000-0000-0000-0000-000000000002','goal-b@example.invalid');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"31000000-0000-0000-0000-000000000001","role":"authenticated"}',true);
insert into public.profiles(user_id,height_cm,goal_weight_kg,goal_waist_cm,goal_body_fat_percent,calorie_target,protein_target)
 values ('31000000-0000-0000-0000-000000000001',175,75,83.5,21.5,2100,120);
do $$ begin
 if (select goal_waist_cm from public.profiles)<>83.5 then raise exception 'Waist precision lost'; end if;
 begin
  update public.profiles set goal_body_fat_percent=101;
  raise exception 'Invalid body fat goal accepted';
 exception when check_violation then null; end;
 begin
  update public.profiles set goal_waist_cm=0;
  raise exception 'Invalid waist goal accepted';
 exception when check_violation then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"32000000-0000-0000-0000-000000000002","role":"authenticated"}',true);
do $$ begin
 if exists(select 1 from public.profiles) then raise exception 'Cross-account goal read'; end if;
end $$;
update public.profiles set goal_waist_cm=100;
select set_config('request.jwt.claims','{"sub":"31000000-0000-0000-0000-000000000001","role":"authenticated"}',true);
do $$ begin
 if (select goal_waist_cm from public.profiles)<>83.5 then raise exception 'Cross-account goal mutation'; end if;
end $$;
update public.profiles set goal_waist_cm=null,goal_body_fat_percent=null;
rollback;
