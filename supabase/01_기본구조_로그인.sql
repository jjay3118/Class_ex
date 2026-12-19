-- ============================================================
-- 금융경제교실 2단계: 기본 테이블, 원장, 로그인
-- Supabase > SQL Editor 에 전체를 붙여넣고 한 번 실행합니다.
--
-- 보안 원칙
--  * 테이블은 브라우저에서 직접 읽거나 쓸 수 없습니다.
--  * 모든 작업은 아래 teacher_* / student_* 함수로만 합니다.
--  * 교사는 Supabase 이메일 로그인, 학생은 학급코드+번호+PIN 을 씁니다.
-- ============================================================

begin;

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create schema private;
revoke all on schema private from public, anon, authenticated;

-- ---------- 테이블 ----------

create table public.classrooms (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 50),
  class_code text not null unique,
  currency_unit text not null default '포인트' check (length(currency_unit) between 1 and 10),
  initial_capital bigint not null default 1000 check (initial_capital >= 0),
  income_tax_rate int not null default 10 check (income_tax_rate between 0 and 50),
  vat_rate int not null default 10 check (vat_rate between 0 and 50),
  p2p_daily_limit bigint not null default 500 check (p2p_daily_limit >= 0),
  allow_negative_on_fine boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.classrooms (teacher_id);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classrooms (id) on delete cascade,
  title text not null check (length(title) between 1 and 50),
  description text not null default '',
  salary bigint not null check (salary > 0),
  cycle text not null default 'weekly' check (cycle in ('weekly', 'monthly'))
);
create index on public.jobs (class_id);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classrooms (id) on delete cascade,
  number int not null check (number between 1 and 999),
  nickname text not null check (length(nickname) between 1 and 20),
  pin_hash text not null,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  job_id uuid references public.jobs (id) on delete set null,
  credit_score int not null default 700 check (credit_score between 300 and 1000),
  created_at timestamptz not null default now(),
  unique (class_id, number)
);
create index on public.students (job_id);

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classrooms (id) on delete cascade,
  kind text not null check (kind in ('treasury', 'checking', 'group')),
  student_id uuid unique references public.students (id) on delete cascade,
  balance bigint not null default 0,
  check ((kind = 'checking') = (student_id is not null))
);
create unique index accounts_one_treasury on public.accounts (class_id) where kind = 'treasury';
create index on public.accounts (class_id);

-- from/to 가 null 이면 중앙은행(발행/소각)
create table public.transactions (
  id bigint generated always as identity primary key,
  class_id uuid not null references public.classrooms (id) on delete cascade,
  from_account uuid references public.accounts (id) on delete set null,
  to_account uuid references public.accounts (id) on delete set null,
  amount bigint not null check (amount > 0),
  type text not null,
  memo text not null default '',
  balance_after_from bigint,
  balance_after_to bigint,
  created_at timestamptz not null default now()
);
create index on public.transactions (class_id, id desc);
create index on public.transactions (from_account, id desc);
create index on public.transactions (to_account, id desc);

-- 로그인 토큰은 원문이 아니라 해시만 저장
create table private.student_sessions (
  token_hash text primary key,
  student_id uuid not null references public.students (id) on delete cascade,
  expires_at timestamptz not null
);
create index on private.student_sessions (student_id);

-- ---------- 직접 접근 차단 ----------

alter table public.classrooms enable row level security;
alter table public.jobs enable row level security;
alter table public.students enable row level security;
alter table public.accounts enable row level security;
alter table public.transactions enable row level security;
alter table private.student_sessions enable row level security;

revoke all on public.classrooms, public.jobs, public.students,
  public.accounts, public.transactions from public, anon, authenticated;

-- ---------- 내부 함수 ----------

create function private.hash_token(p_token text) returns text
language sql immutable set search_path = ''
as $$ select encode(extensions.digest(p_token, 'sha256'), 'hex') $$;

create function private.check_pin(p_pin text) returns void
language plpgsql set search_path = ''
as $$
begin
  if p_pin is null or p_pin !~ '^[0-9]{4,6}$' then
    raise exception 'PIN은 숫자 4~6자리여야 합니다.';
  end if;
end $$;

-- 로그인한 교사 본인의 학급인지 확인
create function private.require_class(p_class_id uuid) returns public.classrooms
language plpgsql stable set search_path = ''
as $$
declare c public.classrooms;
begin
  select * into c from public.classrooms
   where id = p_class_id and teacher_id = auth.uid();
  if not found then raise exception '학급을 찾을 수 없거나 권한이 없습니다.'; end if;
  return c;
end $$;

-- 토큰으로 학생 확인
create function private.require_student(p_token text) returns public.students
language plpgsql stable set search_path = ''
as $$
declare s public.students;
begin
  select st.* into s
    from private.student_sessions ss
    join public.students st on st.id = ss.student_id
   where ss.token_hash = private.hash_token(p_token) and ss.expires_at > now();
  if not found then raise exception '로그인이 만료되었습니다. 다시 로그인해 주세요.'; end if;
  return s;
end $$;

-- 모든 돈의 이동은 이 함수로만 처리
create function private.move_money(
  p_class_id uuid, p_from uuid, p_to uuid, p_amount bigint,
  p_type text, p_memo text default '', p_allow_negative boolean default false
) returns bigint
language plpgsql set search_path = ''
as $$
declare
  v_from_balance bigint;
  v_to_balance bigint;
  v_id bigint;
begin
  if p_amount is null or p_amount <= 0 then raise exception '금액은 0보다 커야 합니다.'; end if;
  if p_from is null and p_to is null then raise exception '계좌를 확인해 주세요.'; end if;
  if p_from = p_to then raise exception '같은 계좌로는 보낼 수 없습니다.'; end if;

  -- 항상 같은 순서로 잠가 동시 요청과 교착 상태를 방지
  perform 1 from public.accounts
    where id in (p_from, p_to) and class_id = p_class_id order by id for update;

  if p_from is not null then
    select balance into v_from_balance from public.accounts where id = p_from and class_id = p_class_id;
    if not found then raise exception '출금 계좌를 찾을 수 없습니다.'; end if;
    if v_from_balance < p_amount and not p_allow_negative then raise exception '잔액이 부족합니다.'; end if;
    update public.accounts set balance = balance - p_amount where id = p_from returning balance into v_from_balance;
  end if;

  if p_to is not null then
    update public.accounts set balance = balance + p_amount
      where id = p_to and class_id = p_class_id returning balance into v_to_balance;
    if not found then raise exception '입금 계좌를 찾을 수 없습니다.'; end if;
  end if;

  insert into public.transactions
    (class_id, from_account, to_account, amount, type, memo, balance_after_from, balance_after_to)
  values (p_class_id, p_from, p_to, p_amount, p_type, coalesce(p_memo, ''), v_from_balance, v_to_balance)
  returning id into v_id;
  return v_id;
end $$;

-- ---------- 교사 함수 ----------

create function public.teacher_create_class(
  p_name text, p_currency_unit text default '포인트', p_initial_capital bigint default 1000
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_code text;
  v_id uuid;
begin
  if auth.uid() is null then raise exception '교사 로그인이 필요합니다.'; end if;
  loop
    -- 헷갈리는 글자(0,O,1,I,L)를 뺀 6자리 코드
    select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789',
             1 + get_byte(extensions.gen_random_bytes(1), 0) % 31, 1), '')
      into v_code from generate_series(1, 6);
    insert into public.classrooms (teacher_id, name, class_code, currency_unit, initial_capital)
    values (auth.uid(), trim(p_name), v_code, trim(p_currency_unit), p_initial_capital)
    on conflict (class_code) do nothing
    returning id into v_id;
    exit when v_id is not null;
  end loop;
  insert into public.accounts (class_id, kind) values (v_id, 'treasury');
  return jsonb_build_object('id', v_id, 'class_code', v_code);
end $$;

create function public.teacher_get_classes() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(
    to_jsonb(c) - 'teacher_id' || jsonb_build_object(
      'treasury', (select a.balance from public.accounts a where a.class_id = c.id and a.kind = 'treasury'),
      'students', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', s.id, 'number', s.number, 'nickname', s.nickname, 'job_id', s.job_id,
          'credit_score', s.credit_score, 'balance', a.balance,
          'locked', coalesce(s.locked_until > now(), false)) order by s.number), '[]'::jsonb)
        from public.students s join public.accounts a on a.student_id = s.id
        where s.class_id = c.id)
    ) order by c.created_at), '[]'::jsonb)
  from public.classrooms c where c.teacher_id = auth.uid()
$$;

-- p_students 예: [{"number":1,"nickname":"새싹","pin":"4821"}]
create function public.teacher_add_students(p_class_id uuid, p_students jsonb) returns int
language plpgsql security definer set search_path = ''
as $$
declare
  c public.classrooms := private.require_class(p_class_id);
  r record;
  v_student uuid;
  v_account uuid;
  v_count int := 0;
begin
  if jsonb_typeof(p_students) is distinct from 'array' then raise exception '학생 명단 형식이 올바르지 않습니다.'; end if;
  if jsonb_array_length(p_students) > 60 then raise exception '한 번에 60명까지 등록할 수 있습니다.'; end if;

  for r in select * from jsonb_to_recordset(p_students) as x(number int, nickname text, pin text) loop
    perform private.check_pin(r.pin);
    insert into public.students (class_id, number, nickname, pin_hash)
    values (c.id, r.number, trim(r.nickname), extensions.crypt(r.pin, extensions.gen_salt('bf', 8)))
    on conflict (class_id, number) do nothing
    returning id into v_student;
    if v_student is null then raise exception '%번은 이미 등록된 번호입니다.', r.number; end if;

    insert into public.accounts (class_id, kind, student_id)
    values (c.id, 'checking', v_student) returning id into v_account;
    if c.initial_capital > 0 then
      perform private.move_money(c.id, null, v_account, c.initial_capital, '초기화', '초기 자본금');
    end if;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- PIN을 새로 정하고, 잠금 해제 및 기존 로그인 종료
create function public.teacher_reset_pin(p_student_id uuid, p_new_pin text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.check_pin(p_new_pin);
  update public.students s
     set pin_hash = extensions.crypt(p_new_pin, extensions.gen_salt('bf', 8)),
         failed_attempts = 0, locked_until = null
    from public.classrooms c
   where s.id = p_student_id and c.id = s.class_id and c.teacher_id = auth.uid();
  if not found then raise exception '학생을 찾을 수 없거나 권한이 없습니다.'; end if;
  delete from private.student_sessions where student_id = p_student_id;
end $$;

-- ---------- 학생 함수 ----------

-- 실패 횟수가 저장되어야 하므로 오류를 던지지 않고 ok:false 를 돌려줌
create function public.student_login(p_class_code text, p_number int, p_pin text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  s public.students;
  v_token text;
  v_wrong constant jsonb := jsonb_build_object('ok', false, 'error', '학급 코드, 번호 또는 PIN이 올바르지 않습니다.');
begin
  select st.* into s
    from public.students st join public.classrooms c on c.id = st.class_id
   where c.class_code = upper(trim(p_class_code)) and st.number = p_number
   for update of st;
  if not found then return v_wrong; end if;

  if s.locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'PIN을 여러 번 틀려 잠겼습니다. 10분 뒤 다시 시도하거나 선생님께 말씀하세요.');
  end if;

  if s.pin_hash is distinct from extensions.crypt(coalesce(p_pin, ''), s.pin_hash) then
    update public.students set
      failed_attempts = case when s.failed_attempts >= 4 then 0 else s.failed_attempts + 1 end,
      locked_until = case when s.failed_attempts >= 4 then now() + interval '10 minutes' end
    where id = s.id;
    return v_wrong;
  end if;

  update public.students set failed_attempts = 0, locked_until = null where id = s.id;
  delete from private.student_sessions where expires_at <= now();
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into private.student_sessions (token_hash, student_id, expires_at)
  values (private.hash_token(v_token), s.id, now() + interval '8 hours');
  return jsonb_build_object('ok', true, 'token', v_token);
end $$;

create function public.student_get_me(p_token text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  s public.students := private.require_student(p_token);
  a public.accounts;
begin
  select * into a from public.accounts where student_id = s.id;
  return (
    select jsonb_build_object(
      'number', s.number, 'nickname', s.nickname, 'credit_score', s.credit_score,
      'balance', a.balance, 'class_name', c.name, 'currency_unit', c.currency_unit,
      'job', (select jsonb_build_object('title', j.title, 'salary', j.salary) from public.jobs j where j.id = s.job_id),
      'transactions', (select coalesce(jsonb_agg(jsonb_build_object(
          'type', t.type, 'memo', t.memo, 'created_at', t.created_at,
          'amount', case when t.to_account = a.id then t.amount else -t.amount end,
          'balance', case when t.to_account = a.id then t.balance_after_to else t.balance_after_from end
        ) order by t.id desc), '[]'::jsonb)
        from (select * from public.transactions
               where from_account = a.id or to_account = a.id order by id desc limit 15) t))
    from public.classrooms c where c.id = s.class_id);
end $$;

create function public.student_logout(p_token text) returns void
language sql security definer set search_path = ''
as $$ delete from private.student_sessions where token_hash = private.hash_token(p_token) $$;

-- ---------- 실행 권한 ----------

revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function
  public.teacher_create_class(text, text, bigint), public.teacher_get_classes(),
  public.teacher_add_students(uuid, jsonb), public.teacher_reset_pin(uuid, text),
  public.student_login(text, int, text), public.student_get_me(text), public.student_logout(text)
from public, anon, authenticated;

grant execute on function
  public.teacher_create_class(text, text, bigint), public.teacher_get_classes(),
  public.teacher_add_students(uuid, jsonb), public.teacher_reset_pin(uuid, text)
to authenticated;

grant execute on function
  public.student_login(text, int, text), public.student_get_me(text), public.student_logout(text)
to anon, authenticated;

commit;
