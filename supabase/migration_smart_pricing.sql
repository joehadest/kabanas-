-- =====================================================================
-- PRECIFICAÇÃO INTELIGENTE — BAR / ESPETINHO
-- =====================================================================
-- Tabelas dedicadas ao módulo de Precificação Inteligente, vinculadas
-- diretamente ao usuário autenticado (user_id -> auth.users.id).
-- Não altera nenhuma tabela existente do sistema.
-- =====================================================================

-- 1. Configurações financeiras da precificação por usuário
create table if not exists pricing_settings (
  id                         uuid primary key default gen_random_uuid(),
  user_id                    uuid not null unique references auth.users(id) on delete cascade,
  estimated_monthly_revenue  numeric(12, 2) not null default 0 check (estimated_monthly_revenue >= 0),
  card_delivery_fee_pct      numeric(6, 2) not null default 0 check (card_delivery_fee_pct >= 0 and card_delivery_fee_pct < 100),
  min_margin_goal_pct        numeric(6, 2) not null default 25 check (min_margin_goal_pct >= 0 and min_margin_goal_pct < 100),
  default_foam_loss_pct      numeric(6, 2) not null default 10 check (default_foam_loss_pct >= 0 and default_foam_loss_pct < 95),
  seeded_at                  timestamptz,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now()
);

-- 2. Insumos (incluindo barris de chopp com litragem)
create table if not exists pricing_ingredients (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users(id) on delete cascade,
  name               text not null,
  unit               text not null check (unit in ('kg', 'g', 'L', 'ml', 'un', 'barril')),
  purchase_price     numeric(12, 2) not null default 0 check (purchase_price >= 0),
  purchase_quantity  numeric(12, 3) not null default 1 check (purchase_quantity > 0),
  keg_liters         numeric(10, 2) check (keg_liters is null or keg_liters > 0),
  cost_group         text not null default 'ingredient' check (cost_group in ('ingredient', 'packaging', 'fuel')),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists idx_pricing_ingredients_user on pricing_ingredients(user_id, name);

-- 3. Equipamentos (gás, energia, carvão)
create table if not exists pricing_equipments (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  name           text not null,
  energy_type    text not null check (energy_type in ('gas', 'energia', 'carvao')),
  cost_per_hour  numeric(10, 2) not null default 0 check (cost_per_hour >= 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists idx_pricing_equipments_user on pricing_equipments(user_id, name);

-- 4. Funções de mão de obra
create table if not exists pricing_labor_roles (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  name            text not null,
  monthly_salary  numeric(12, 2) not null default 0 check (monthly_salary >= 0),
  monthly_hours   numeric(8, 2) not null default 220 check (monthly_hours > 0),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists idx_pricing_labor_roles_user on pricing_labor_roles(user_id, name);

-- 5. Custos fixos mensais
create table if not exists pricing_fixed_costs (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  name            text not null,
  monthly_amount  numeric(12, 2) not null default 0 check (monthly_amount >= 0),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists idx_pricing_fixed_costs_user on pricing_fixed_costs(user_id, name);

-- 6. Produtos precificados + ficha técnica
create table if not exists pricing_products (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null references auth.users(id) on delete cascade,
  name                 text not null,
  category             text not null check (category in ('chopp', 'espetinho', 'petisco', 'porcao')),
  current_price        numeric(12, 2) not null default 0 check (current_price >= 0),
  foam_loss_pct        numeric(6, 2) not null default 10 check (foam_loss_pct >= 0 and foam_loss_pct < 95),
  meat_weight_g        numeric(10, 2) check (meat_weight_g is null or meat_weight_g >= 0),
  side_weight_g        numeric(10, 2) check (side_weight_g is null or side_weight_g >= 0),
  portion_weight_g     numeric(10, 2) check (portion_weight_g is null or portion_weight_g >= 0),
  serves_people        integer check (serves_people is null or serves_people > 0),
  extra_charcoal_cost  numeric(10, 2) not null default 0 check (extra_charcoal_cost >= 0),
  extra_ice_cost       numeric(10, 2) not null default 0 check (extra_ice_cost >= 0),
  extra_packaging_cost numeric(10, 2) not null default 0 check (extra_packaging_cost >= 0),
  prep_method          text not null default '',
  prep_time_minutes    numeric(8, 2) not null default 0 check (prep_time_minutes >= 0),
  grill_time_minutes   numeric(8, 2) check (grill_time_minutes is null or grill_time_minutes >= 0),
  doneness_point       text,
  chopp_volume_ml      integer check (chopp_volume_ml is null or chopp_volume_ml > 0),
  ideal_temp           text,
  cup_type             text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index if not exists idx_pricing_products_user on pricing_products(user_id, category, name);

-- 7. Insumos de cada produto
create table if not exists pricing_product_ingredients (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  product_id     uuid not null references pricing_products(id) on delete cascade,
  ingredient_id  uuid not null references pricing_ingredients(id) on delete cascade,
  quantity       numeric(12, 4) not null default 0 check (quantity >= 0),
  unit           text not null check (unit in ('kg', 'g', 'L', 'ml', 'un')),
  sort_order     integer not null default 0
);
create index if not exists idx_pricing_product_ingredients_product on pricing_product_ingredients(product_id);
create index if not exists idx_pricing_product_ingredients_user on pricing_product_ingredients(user_id);

-- 8. Equipamentos usados em cada produto
create table if not exists pricing_product_equipments (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  product_id     uuid not null references pricing_products(id) on delete cascade,
  equipment_id   uuid not null references pricing_equipments(id) on delete cascade,
  usage_minutes  numeric(10, 2) not null default 0 check (usage_minutes >= 0)
);
create index if not exists idx_pricing_product_equipments_product on pricing_product_equipments(product_id);
create index if not exists idx_pricing_product_equipments_user on pricing_product_equipments(user_id);

-- 9. Mão de obra aplicada em cada produto
create table if not exists pricing_product_labor (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  product_id     uuid not null references pricing_products(id) on delete cascade,
  labor_role_id  uuid not null references pricing_labor_roles(id) on delete cascade,
  minutes        numeric(10, 2) not null default 0 check (minutes >= 0)
);
create index if not exists idx_pricing_product_labor_product on pricing_product_labor(product_id);
create index if not exists idx_pricing_product_labor_user on pricing_product_labor(user_id);

-- Triggers de updated_at (reutiliza set_updated_at() existente ou cria se ausente)
create or replace function set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_pricing_settings_updated_at on pricing_settings;
create trigger trg_pricing_settings_updated_at before update on pricing_settings for each row execute function set_updated_at();

drop trigger if exists trg_pricing_ingredients_updated_at on pricing_ingredients;
create trigger trg_pricing_ingredients_updated_at before update on pricing_ingredients for each row execute function set_updated_at();

drop trigger if exists trg_pricing_equipments_updated_at on pricing_equipments;
create trigger trg_pricing_equipments_updated_at before update on pricing_equipments for each row execute function set_updated_at();

drop trigger if exists trg_pricing_labor_roles_updated_at on pricing_labor_roles;
create trigger trg_pricing_labor_roles_updated_at before update on pricing_labor_roles for each row execute function set_updated_at();

drop trigger if exists trg_pricing_fixed_costs_updated_at on pricing_fixed_costs;
create trigger trg_pricing_fixed_costs_updated_at before update on pricing_fixed_costs for each row execute function set_updated_at();

drop trigger if exists trg_pricing_products_updated_at on pricing_products;
create trigger trg_pricing_products_updated_at before update on pricing_products for each row execute function set_updated_at();

-- Row Level Security: cada usuário autenticado (admin/restaurant) gerencia apenas seus próprios dados
alter table pricing_settings enable row level security;
alter table pricing_ingredients enable row level security;
alter table pricing_equipments enable row level security;
alter table pricing_labor_roles enable row level security;
alter table pricing_fixed_costs enable row level security;
alter table pricing_products enable row level security;
alter table pricing_product_ingredients enable row level security;
alter table pricing_product_equipments enable row level security;
alter table pricing_product_labor enable row level security;

drop policy if exists "pricing_settings_owner_all" on pricing_settings;
create policy "pricing_settings_owner_all" on pricing_settings
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "pricing_ingredients_owner_all" on pricing_ingredients;
create policy "pricing_ingredients_owner_all" on pricing_ingredients
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "pricing_equipments_owner_all" on pricing_equipments;
create policy "pricing_equipments_owner_all" on pricing_equipments
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "pricing_labor_roles_owner_all" on pricing_labor_roles;
create policy "pricing_labor_roles_owner_all" on pricing_labor_roles
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "pricing_fixed_costs_owner_all" on pricing_fixed_costs;
create policy "pricing_fixed_costs_owner_all" on pricing_fixed_costs
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "pricing_products_owner_all" on pricing_products;
create policy "pricing_products_owner_all" on pricing_products
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "pricing_product_ingredients_owner_all" on pricing_product_ingredients;
create policy "pricing_product_ingredients_owner_all" on pricing_product_ingredients
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "pricing_product_equipments_owner_all" on pricing_product_equipments;
create policy "pricing_product_equipments_owner_all" on pricing_product_equipments
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "pricing_product_labor_owner_all" on pricing_product_labor;
create policy "pricing_product_labor_owner_all" on pricing_product_labor
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
