-- ============================================================
-- PsychDesk — Supabase Schema
-- Cole este SQL no editor do Supabase (SQL Editor → New Query)
-- ============================================================

-- Extensão para UUIDs
create extension if not exists "uuid-ossp";

-- ── PACIENTES ──────────────────────────────────────────────
create table pacientes (
  id            uuid primary key default uuid_generate_v4(),
  psicologo_id  uuid references auth.users(id) on delete cascade not null,

  -- Identificação
  nome          text not null,
  data_nasc     date,
  genero        text,
  profissao     text,
  estado_civil  text,
  nif           text,

  -- Contacto
  telemovel     text,
  email         text,
  morada        text,
  contacto_emerg_nome text,
  contacto_emerg_tel  text,

  -- Clínico
  motivo        text,
  diagnostico   text,
  cid10         text,
  medicacao     text,
  abordagem     text,
  antecedentes  text,
  estado        text default 'ativo', -- ativo | pausa | alta | inativo

  created_at    timestamptz default now(),
  updated_at    timestamptz default now()
);

-- ── SESSÕES ────────────────────────────────────────────────
create table sessoes (
  id            uuid primary key default uuid_generate_v4(),
  psicologo_id  uuid references auth.users(id) on delete cascade not null,
  paciente_id   uuid references pacientes(id) on delete cascade not null,

  data_hora     timestamptz not null,
  duracao_min   int default 50,
  modalidade    text default 'presencial', -- presencial | online
  tipo          text default 'sessao',     -- sessao | primeira_consulta | avaliacao
  estado        text default 'agendada',   -- agendada | confirmada | realizada | cancelada | falta
  notas         text,
  numero_sessao int,

  created_at    timestamptz default now()
);

-- ── NOTAS CLÍNICAS ─────────────────────────────────────────
create table notas (
  id            uuid primary key default uuid_generate_v4(),
  psicologo_id  uuid references auth.users(id) on delete cascade not null,
  paciente_id   uuid references pacientes(id) on delete cascade not null,
  sessao_id     uuid references sessoes(id) on delete set null,

  conteudo      text not null,
  tags          text[],
  privada       boolean default true,

  created_at    timestamptz default now(),
  updated_at    timestamptz default now()
);

-- ── FATURAÇÃO ──────────────────────────────────────────────
create table faturas (
  id            uuid primary key default uuid_generate_v4(),
  psicologo_id  uuid references auth.users(id) on delete cascade not null,
  paciente_id   uuid references pacientes(id) on delete cascade not null,
  sessao_id     uuid references sessoes(id) on delete set null,

  valor         numeric(8,2) not null,
  estado        text default 'pendente', -- pendente | pago | cancelado
  metodo_pag    text,                    -- mb | transferencia | numerario | mbway
  data_emissao  date default current_date,
  data_pag      date,
  descricao     text,

  created_at    timestamptz default now()
);

-- ── OBJETIVOS ──────────────────────────────────────────────
create table objetivos (
  id            uuid primary key default uuid_generate_v4(),
  psicologo_id  uuid references auth.users(id) on delete cascade not null,
  paciente_id   uuid references pacientes(id) on delete cascade not null,

  descricao     text not null,
  progresso     int default 0 check (progresso between 0 and 100),
  ativo         boolean default true,

  created_at    timestamptz default now(),
  updated_at    timestamptz default now()
);

-- ── MENSAGENS ──────────────────────────────────────────────
create table mensagens (
  id            uuid primary key default uuid_generate_v4(),
  psicologo_id  uuid references auth.users(id) on delete cascade not null,
  paciente_id   uuid references pacientes(id) on delete cascade not null,

  remetente     text not null, -- 'psicologo' | 'paciente'
  conteudo      text not null,
  lida          boolean default false,

  created_at    timestamptz default now()
);

-- ── ROW LEVEL SECURITY (cada psicólogo só vê os seus dados) ─
alter table pacientes  enable row level security;
alter table sessoes    enable row level security;
alter table notas      enable row level security;
alter table faturas    enable row level security;
alter table objetivos  enable row level security;
alter table mensagens  enable row level security;

-- Policies
create policy "Psicólogo acede aos seus pacientes"
  on pacientes for all using (auth.uid() = psicologo_id);

create policy "Psicólogo acede às suas sessões"
  on sessoes for all using (auth.uid() = psicologo_id);

create policy "Psicólogo acede às suas notas"
  on notas for all using (auth.uid() = psicologo_id);

create policy "Psicólogo acede às suas faturas"
  on faturas for all using (auth.uid() = psicologo_id);

create policy "Psicólogo acede aos seus objetivos"
  on objetivos for all using (auth.uid() = psicologo_id);

create policy "Psicólogo acede às suas mensagens"
  on mensagens for all using (auth.uid() = psicologo_id);

-- ── TRIGGER: updated_at automático ─────────────────────────
create or replace function set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger trg_pacientes_updated_at
  before update on pacientes
  for each row execute function set_updated_at();

create trigger trg_notas_updated_at
  before update on notas
  for each row execute function set_updated_at();

create trigger trg_objetivos_updated_at
  before update on objetivos
  for each row execute function set_updated_at();
