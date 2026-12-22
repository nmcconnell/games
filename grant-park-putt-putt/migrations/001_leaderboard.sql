create table if not exists rounds (
  id bigserial primary key,
  name text not null,
  name_key text not null,
  mode text not null,
  challenge_date date not null,
  total integer not null,
  to_par integer not null,
  scores integer[] not null,
  created_at timestamptz not null default now(),
  unique (name_key, mode, challenge_date)
);

create index if not exists rounds_board on rounds (mode, challenge_date, total, created_at);
