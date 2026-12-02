-- Optional body goals; existing measurements and account isolation are unchanged.
begin;
alter table public.profiles
 add column if not exists goal_waist_cm numeric check (goal_waist_cm between 20 and 250),
 add column if not exists goal_body_fat_percent numeric check (goal_body_fat_percent between 1 and 75);
notify pgrst, 'reload schema';
commit;
