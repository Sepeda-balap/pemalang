-- Run manually in Supabase SQL Editor only after creating this Auth user:
-- Authentication > Users > Add user
-- Email: bagren2024@gmail.com
-- Set a strong temporary password, then run this script.

do $$
declare
  target_user_id uuid;
begin
  select id into target_user_id
  from auth.users
  where lower(email) = lower('bagren2024@gmail.com');

  if target_user_id is null then
    raise exception 'Auth user bagren2024@gmail.com does not exist. Create it in Authentication > Users first.';
  end if;

  insert into public.profiles (user_id, full_name, role, is_active)
  values (target_user_id, 'Owner', 'admin', true)
  on conflict (user_id) do update
    set full_name = excluded.full_name,
        role = 'admin',
        is_active = true,
        updated_at = now();
end $$;

-- Verify the role assignment:
select u.email, p.full_name, p.role, p.is_active
from auth.users u
join public.profiles p on p.user_id = u.id
where lower(u.email) = lower('bagren2024@gmail.com');
