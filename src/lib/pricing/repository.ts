import type { SupabaseClient } from '@supabase/supabase-js';
import { buildEmptyDataset } from './seed-data';
import type {
  PricingEquipment,
  PricingFixedCost,
  PricingIngredient,
  PricingLaborRole,
  PricingProduct,
  PricingSettings,
  ProductEquipmentInput,
  ProductIngredientInput,
  ProductLaborInput,
  SmartPricingDataset,
} from './types';

export interface LoadPricingResult {
  dataset: SmartPricingDataset;
  persistenceMode: 'supabase' | 'local';
  migrationMissing: boolean;
  errorMessage: string | null;
}

export function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const code = error.code ?? '';
  const msg = (error.message ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

function normalizeSettings(row: Record<string, unknown>, userId: string): PricingSettings {
  return {
    id: String(row.id),
    user_id: String(row.user_id ?? userId),
    estimated_monthly_revenue: Number(row.estimated_monthly_revenue ?? 0),
    card_delivery_fee_pct: Number(row.card_delivery_fee_pct ?? 0),
    min_margin_goal_pct: Number(row.min_margin_goal_pct ?? 25),
    default_foam_loss_pct: Number(row.default_foam_loss_pct ?? 10),
    seeded_at: row.seeded_at ? String(row.seeded_at) : null,
  };
}

function normalizeIngredient(row: Record<string, unknown>): PricingIngredient {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    name: String(row.name),
    unit: row.unit as PricingIngredient['unit'],
    purchase_price: Number(row.purchase_price ?? 0),
    purchase_quantity: Number(row.purchase_quantity ?? 1),
    keg_liters: row.keg_liters === null || row.keg_liters === undefined ? null : Number(row.keg_liters),
    cost_group: (row.cost_group as PricingIngredient['cost_group']) ?? 'ingredient',
  };
}

function normalizeEquipment(row: Record<string, unknown>): PricingEquipment {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    name: String(row.name),
    energy_type: row.energy_type as PricingEquipment['energy_type'],
    cost_per_hour: Number(row.cost_per_hour ?? 0),
  };
}

function normalizeLaborRole(row: Record<string, unknown>): PricingLaborRole {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    name: String(row.name),
    monthly_salary: Number(row.monthly_salary ?? 0),
    monthly_hours: Number(row.monthly_hours ?? 220),
  };
}

function normalizeFixedCost(row: Record<string, unknown>): PricingFixedCost {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    name: String(row.name),
    monthly_amount: Number(row.monthly_amount ?? 0),
  };
}

function normalizeProduct(
  row: Record<string, unknown>,
  ingredients: ProductIngredientInput[],
  equipments: ProductEquipmentInput[],
  labor: ProductLaborInput[]
): PricingProduct {
  const numOrNull = (val: unknown) => (val === null || val === undefined ? null : Number(val));
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    name: String(row.name),
    category: row.category as PricingProduct['category'],
    current_price: Number(row.current_price ?? 0),
    foam_loss_pct: Number(row.foam_loss_pct ?? 10),
    meat_weight_g: numOrNull(row.meat_weight_g),
    side_weight_g: numOrNull(row.side_weight_g),
    portion_weight_g: numOrNull(row.portion_weight_g),
    serves_people: numOrNull(row.serves_people),
    extra_charcoal_cost: Number(row.extra_charcoal_cost ?? 0),
    extra_ice_cost: Number(row.extra_ice_cost ?? 0),
    extra_packaging_cost: Number(row.extra_packaging_cost ?? 0),
    prep_method: String(row.prep_method ?? ''),
    prep_time_minutes: Number(row.prep_time_minutes ?? 0),
    grill_time_minutes: numOrNull(row.grill_time_minutes),
    doneness_point: row.doneness_point ? String(row.doneness_point) : null,
    chopp_volume_ml: numOrNull(row.chopp_volume_ml),
    ideal_temp: row.ideal_temp ? String(row.ideal_temp) : null,
    cup_type: row.cup_type ? String(row.cup_type) : null,
    ingredients,
    equipments,
    labor,
  };
}

/**
 * Carrega os dados da Precificação Inteligente para o usuário autenticado (somente leitura).
 * Começa completamente vazio para o cliente cadastrar seus próprios itens.
 * Se a migração SQL ainda não foi executada no Supabase, retorna fallback local vazio.
 */
export async function loadUserPricingDataset(
  supabase: SupabaseClient,
  userId: string
): Promise<LoadPricingResult> {
  const empty = buildEmptyDataset(userId);

  const [settingsRes, ingRes, eqRes, lrRes, fcRes, prodRes, pIngRes, pEqRes, pLabRes] = await Promise.all([
    supabase.from('pricing_settings').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('pricing_ingredients').select('*').eq('user_id', userId).order('name'),
    supabase.from('pricing_equipments').select('*').eq('user_id', userId).order('name'),
    supabase.from('pricing_labor_roles').select('*').eq('user_id', userId).order('name'),
    supabase.from('pricing_fixed_costs').select('*').eq('user_id', userId).order('name'),
    supabase.from('pricing_products').select('*').eq('user_id', userId).order('name'),
    supabase.from('pricing_product_ingredients').select('*').eq('user_id', userId).order('sort_order'),
    supabase.from('pricing_product_equipments').select('*').eq('user_id', userId),
    supabase.from('pricing_product_labor').select('*').eq('user_id', userId),
  ]);

  const firstError =
    settingsRes.error ||
    ingRes.error ||
    eqRes.error ||
    lrRes.error ||
    fcRes.error ||
    prodRes.error ||
    pIngRes.error ||
    pEqRes.error ||
    pLabRes.error;

  if (firstError) {
    return {
      dataset: empty,
      persistenceMode: 'local',
      migrationMissing: isMissingTableError(firstError),
      errorMessage: isMissingTableError(firstError) ? null : firstError.message,
    };
  }

  const ingByProduct = new Map<string, ProductIngredientInput[]>();
  for (const row of (pIngRes.data ?? []) as Record<string, unknown>[]) {
    const productId = String(row.product_id);
    const list = ingByProduct.get(productId) ?? [];
    list.push({
      id: String(row.id),
      ingredient_id: String(row.ingredient_id),
      quantity: Number(row.quantity ?? 0),
      unit: row.unit as ProductIngredientInput['unit'],
      sort_order: Number(row.sort_order ?? 0),
    });
    ingByProduct.set(productId, list);
  }

  const eqByProduct = new Map<string, ProductEquipmentInput[]>();
  for (const row of (pEqRes.data ?? []) as Record<string, unknown>[]) {
    const productId = String(row.product_id);
    const list = eqByProduct.get(productId) ?? [];
    list.push({
      id: String(row.id),
      equipment_id: String(row.equipment_id),
      usage_minutes: Number(row.usage_minutes ?? 0),
    });
    eqByProduct.set(productId, list);
  }

  const laborByProduct = new Map<string, ProductLaborInput[]>();
  for (const row of (pLabRes.data ?? []) as Record<string, unknown>[]) {
    const productId = String(row.product_id);
    const list = laborByProduct.get(productId) ?? [];
    list.push({
      id: String(row.id),
      labor_role_id: String(row.labor_role_id),
      minutes: Number(row.minutes ?? 0),
    });
    laborByProduct.set(productId, list);
  }

  const products = ((prodRes.data ?? []) as Record<string, unknown>[]).map((row) =>
    normalizeProduct(
      row,
      ingByProduct.get(String(row.id)) ?? [],
      eqByProduct.get(String(row.id)) ?? [],
      laborByProduct.get(String(row.id)) ?? []
    )
  );

  return {
    dataset: {
      settings: settingsRes.data
        ? normalizeSettings(settingsRes.data as Record<string, unknown>, userId)
        : empty.settings,
      ingredients: ((ingRes.data ?? []) as Record<string, unknown>[]).map(normalizeIngredient),
      equipments: ((eqRes.data ?? []) as Record<string, unknown>[]).map(normalizeEquipment),
      laborRoles: ((lrRes.data ?? []) as Record<string, unknown>[]).map(normalizeLaborRole),
      fixedCosts: ((fcRes.data ?? []) as Record<string, unknown>[]).map(normalizeFixedCost),
      products,
    },
    persistenceMode: 'supabase',
    migrationMissing: false,
    errorMessage: null,
  };
}

export async function persistSettings(
  supabase: SupabaseClient,
  settings: PricingSettings
): Promise<void> {
  const { error } = await supabase.from('pricing_settings').upsert(
    {
      id: settings.id,
      user_id: settings.user_id,
      estimated_monthly_revenue: settings.estimated_monthly_revenue,
      card_delivery_fee_pct: settings.card_delivery_fee_pct,
      min_margin_goal_pct: settings.min_margin_goal_pct,
      default_foam_loss_pct: settings.default_foam_loss_pct,
      seeded_at: settings.seeded_at,
    },
    { onConflict: 'user_id' }
  );
  if (error) throw error;
}

export async function persistIngredient(
  supabase: SupabaseClient,
  ingredient: PricingIngredient
): Promise<void> {
  const { error } = await supabase.from('pricing_ingredients').upsert(ingredient, { onConflict: 'id' });
  if (error) throw error;
}

export async function deleteIngredientDb(supabase: SupabaseClient, id: string, userId: string): Promise<void> {
  const { error } = await supabase.from('pricing_ingredients').delete().eq('id', id).eq('user_id', userId);
  if (error) throw error;
}

export async function persistEquipment(supabase: SupabaseClient, equipment: PricingEquipment): Promise<void> {
  const { error } = await supabase.from('pricing_equipments').upsert(equipment, { onConflict: 'id' });
  if (error) throw error;
}

export async function deleteEquipmentDb(supabase: SupabaseClient, id: string, userId: string): Promise<void> {
  const { error } = await supabase.from('pricing_equipments').delete().eq('id', id).eq('user_id', userId);
  if (error) throw error;
}

export async function persistLaborRole(supabase: SupabaseClient, role: PricingLaborRole): Promise<void> {
  const { error } = await supabase.from('pricing_labor_roles').upsert(role, { onConflict: 'id' });
  if (error) throw error;
}

export async function deleteLaborRoleDb(supabase: SupabaseClient, id: string, userId: string): Promise<void> {
  const { error } = await supabase.from('pricing_labor_roles').delete().eq('id', id).eq('user_id', userId);
  if (error) throw error;
}

export async function persistFixedCost(supabase: SupabaseClient, cost: PricingFixedCost): Promise<void> {
  const { error } = await supabase.from('pricing_fixed_costs').upsert(cost, { onConflict: 'id' });
  if (error) throw error;
}

export async function deleteFixedCostDb(supabase: SupabaseClient, id: string, userId: string): Promise<void> {
  const { error } = await supabase.from('pricing_fixed_costs').delete().eq('id', id).eq('user_id', userId);
  if (error) throw error;
}

export async function persistProduct(supabase: SupabaseClient, product: PricingProduct): Promise<void> {
  const { ingredients, equipments, labor, ...productRow } = product;

  const { error: prodError } = await supabase
    .from('pricing_products')
    .upsert(productRow, { onConflict: 'id' });
  if (prodError) throw prodError;

  const [delIng, delEq, delLab] = await Promise.all([
    supabase.from('pricing_product_ingredients').delete().eq('product_id', product.id).eq('user_id', product.user_id),
    supabase.from('pricing_product_equipments').delete().eq('product_id', product.id).eq('user_id', product.user_id),
    supabase.from('pricing_product_labor').delete().eq('product_id', product.id).eq('user_id', product.user_id),
  ]);
  if (delIng.error) throw delIng.error;
  if (delEq.error) throw delEq.error;
  if (delLab.error) throw delLab.error;

  if (ingredients.length > 0) {
    const { error } = await supabase.from('pricing_product_ingredients').insert(
      ingredients.map((line, idx) => ({
        id: line.id,
        user_id: product.user_id,
        product_id: product.id,
        ingredient_id: line.ingredient_id,
        quantity: line.quantity,
        unit: line.unit,
        sort_order: idx,
      }))
    );
    if (error) throw error;
  }

  if (equipments.length > 0) {
    const { error } = await supabase.from('pricing_product_equipments').insert(
      equipments.map((line) => ({
        id: line.id,
        user_id: product.user_id,
        product_id: product.id,
        equipment_id: line.equipment_id,
        usage_minutes: line.usage_minutes,
      }))
    );
    if (error) throw error;
  }

  if (labor.length > 0) {
    const { error } = await supabase.from('pricing_product_labor').insert(
      labor.map((line) => ({
        id: line.id,
        user_id: product.user_id,
        product_id: product.id,
        labor_role_id: line.labor_role_id,
        minutes: line.minutes,
      }))
    );
    if (error) throw error;
  }
}

export async function deleteProductDb(supabase: SupabaseClient, id: string, userId: string): Promise<void> {
  const { error } = await supabase.from('pricing_products').delete().eq('id', id).eq('user_id', userId);
  if (error) throw error;
}
