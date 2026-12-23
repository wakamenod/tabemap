-- テスト用に、Supabase が用意しているロールと auth スキーマを最小限だけまねる。
-- 本物と同じく postgres はスーパーユーザーではなく、public に作った表や関数には
-- アプリのロールへの広い権限が自動で付く。
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role postgres login createdb createrole bypassrls;
grant anon, authenticated, service_role to postgres;

create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to postgres, anon, authenticated, service_role;
grant all on auth.users to postgres;

do $$ begin execute format('alter database %I owner to postgres', current_database()); end $$;
grant all on schema public to postgres;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  grant all on tables to anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  grant all on functions to anon, authenticated, service_role;
