create table ops_directories (
  scope text primary key,
  teams jsonb not null default '[]'
);

create table ops_sessions (
  scope text not null references ops_directories(scope),
  owner_id text not null,
  id text not null,
  updated bigint not null,
  app_id text not null,
  title text not null,
  mode text not null check (mode in ('Ask', 'Plan', 'Agent')),
  messages jsonb not null,
  run_id text,
  primary key (scope, owner_id, id)
);
create index ops_recent on ops_sessions (scope, owner_id, updated desc);
