-- School vs school, checked against a real Postgres.
--
-- Run on a scratch database that has every migration applied (never the live
-- one — this inserts players):
--
--   psql -v ON_ERROR_STOP=1 -f test/schools.test.sql
--
-- Everything happens in one transaction that is rolled back at the end.

begin;

do $$
declare
  s1 text := 'uni-ufhb';
  s2 text := 'uni-uao';
  a uuid; b uuid; c uuid; d uuid; e uuid; f uuid;
  r record;
  n int;
begin
  insert into players (handle, device_id, school_id) values ('Ama',  'dev-ama-0001', s1) returning id into a;
  insert into players (handle, device_id, school_id) values ('Bema', 'dev-bema-001', s1) returning id into b;
  insert into players (handle, device_id, school_id) values ('Coffi','dev-coffi-01', s2) returning id into c;
  insert into players (handle, device_id, school_id) values ('Dje',  'dev-dje-0001', 'free-agents') returning id into d;
  insert into players (handle, device_id)            values ('Esso', 'dev-esso-001') returning id into e;
  insert into players (handle, device_id, school_id, created_at)
    values ('Fanta', 'dev-fanta-01', s2, now() - interval '4 months') returning id into f;

  -- three matches each on Skilled: A rates 80, B 60, C 70, D 99 (free agent)
  insert into matches (player_id, level, pawns, rounds_to_win, result, accuracy, decisions, points, moves, fingerprint)
  select pid, 'normal', 9, 2, 'win', 50, 10, pts, '[]'::jsonb, pid::text || '-' || g
  from (values (a, 80), (b, 60), (c, 70), (d, 99)) as t(pid, pts), generate_series(1, 3) g;

  -- one school's own board holds only its players
  select count(*) into n from school_leaderboard(s1, 'normal');
  assert n = 2, 'UFHB board should hold Ama and Bema, has ' || n;
  select * into r from school_leaderboard(s1, 'normal') limit 1;
  assert r.handle = 'Ama' and r.rank = 1, 'Ama should top the UFHB board';

  -- school vs school: average of ranked players, free agents never rank
  select count(*) into n from schools_leaderboard('normal');
  assert n = 2, 'two schools should rank, got ' || n;
  select * into r from schools_leaderboard('normal') where school_id = s1;
  assert r.rating = 70.00 and r.players = 2, 'UFHB should average 70 over 2 players, got ' || r.rating || '/' || r.players;
  select count(*) into n from schools_leaderboard('normal') where rank = 1;
  assert n = 2, 'UFHB (80+60)/2 ties UAO (70), so both rank 1; got ' || n;
  assert not exists (select 1 from schools_leaderboard('normal') where school_id = 'free-agents'),
    'Free agents must not rank as a school';

  -- choosing and changing school
  select * into r from set_school('Esso', 'dev-esso-001', s2);
  assert r.status = 'ok', 'first choice should always be allowed, got ' || r.status;
  assert (select school_id from players where id = e) = s2, 'Esso should now be at UAO';

  select * into r from set_school('Ama', 'dev-ama-0001', s2);
  assert r.status = 'too_soon', 'a change inside three months must wait, got ' || r.status;
  assert (select school_id from players where id = a) = s1, 'Ama must still be at UFHB';

  select * into r from set_school('Ama', 'dev-ama-0001', s1);
  assert r.status = 'ok', 'confirming the same school is not a change';

  select * into r from set_school('Fanta', 'dev-fanta-01', 'free-agents');
  assert r.status = 'ok', 'after three months a change is allowed, got ' || r.status;

  select * into r from set_school('Ama', 'someone-else', s2);
  assert r.status = 'unknown_player', 'only the owning device may choose, got ' || r.status;

  select * into r from set_school('Ama', 'dev-ama-0001', 'no-such-school');
  assert r.status = 'unknown_school', 'an unknown school is refused, got ' || r.status;

  select * into r from my_school('ama');
  assert r.school_id = s1 and r.changeable_at > now(), 'my_school should report UFHB and a future change date';

  -- the percentage ranking: every school starts at the 1,000-student placeholder
  assert (select students from schools where id = s1) = 1000, 'schools start at the 1000 placeholder';
  assert (select students from schools where id = 'free-agents') is null, 'Free agents has no student count';
  select * into r from schools_stars('all') where school_id = s1;
  assert r.signups = 2 and r.percent = 0.20,
    'UFHB: 2 sign-ups of 1000 students = 0.20%, got ' || r.signups || ' / ' || r.percent;
  select count(*) into n from schools_stars('all') where rank = 1;
  assert n = 2, 'UFHB and UAO (Coffi, Esso; Fanta left) both have 2 of 1000, so both rank 1; got ' || n;
  assert not exists (select 1 from schools_stars('all') where school_id = 'free-agents'),
    'Free agents must not rank on recruitment';
  update schools set students = 500 where id = s1;
  select * into r from schools_stars('all') where school_id = s1;
  assert r.percent = 0.40, 'a real count replaces the placeholder, got ' || r.percent;

  -- the trimester
  assert 'quarter' = any (supported_periods()), 'quarter should be a supported period';
  assert period_start('quarter') = date_trunc('quarter', now()), 'quarter starts at the start of the quarter';

  -- re-seeding refreshes names but keeps the counts
  update schools set name = 'renamed' where id = s1;
  insert into schools (id, name, city, region, kind, sector)
    values (s1, 'Université Félix Houphouët-Boigny (UFHB)', 'Abidjan (Cocody)', null, 'university', 'public')
  on conflict (id) do update set name = excluded.name, city = excluded.city, region = excluded.region,
    kind = excluded.kind, sector = excluded.sector;
  assert (select students from schools where id = s1) = 500, 're-seeding must not touch student counts';

  -- the list itself
  select count(*) into n from schools;
  assert n = 1641, 'expected 1641 schools, have ' || n;
  assert (select count(*) from schools where kind = 'free_agents') = 1, 'exactly one Free agents';
  assert (select count(*) from schools where id like 'upr-%' and sector = 'private') = 146, 'the 146 MESRS private universities';

  raise notice 'schools: all checks passed';
end $$;

rollback;
