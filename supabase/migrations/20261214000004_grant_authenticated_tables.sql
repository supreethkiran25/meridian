-- Grant DML privileges on public financial tables to authenticated users (enforced by per-row RLS policies)
grant usage on schema public to authenticated, anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to service_role;
