export type IngredientUnit = 'kg' | 'g' | 'L' | 'ml' | 'un' | 'barril';
export type RecipeUnit = 'kg' | 'g' | 'L' | 'ml' | 'un';
export type IngredientCostGroup = 'ingredient' | 'packaging' | 'fuel';
export type EquipmentEnergyType = 'gas' | 'energia' | 'carvao';
export type PricingCategory = 'chopp' | 'espetinho' | 'petisco' | 'porcao';
export type MarginStatus = 'green' | 'yellow' | 'red';

export interface PricingSettings {
  id: string;
  user_id: string;
  estimated_monthly_revenue: number;
  card_delivery_fee_pct: number;
  min_margin_goal_pct: number;
  default_foam_loss_pct: number;
  seeded_at: string | null;
}

export interface PricingIngredient {
  id: string;
  user_id: string;
  name: string;
  unit: IngredientUnit;
  purchase_price: number;
  purchase_quantity: number;
  keg_liters: number | null;
  cost_group: IngredientCostGroup;
}

export interface PricingEquipment {
  id: string;
  user_id: string;
  name: string;
  energy_type: EquipmentEnergyType;
  cost_per_hour: number;
}

export interface PricingLaborRole {
  id: string;
  user_id: string;
  name: string;
  monthly_salary: number;
  monthly_hours: number;
}

export interface PricingFixedCost {
  id: string;
  user_id: string;
  name: string;
  monthly_amount: number;
}

export interface ProductIngredientInput {
  id: string;
  ingredient_id: string;
  quantity: number;
  unit: RecipeUnit;
  sort_order: number;
}

export interface ProductEquipmentInput {
  id: string;
  equipment_id: string;
  usage_minutes: number;
}

export interface ProductLaborInput {
  id: string;
  labor_role_id: string;
  minutes: number;
}

export interface PricingProduct {
  id: string;
  user_id: string;
  name: string;
  category: PricingCategory;
  current_price: number;
  foam_loss_pct: number;
  meat_weight_g: number | null;
  side_weight_g: number | null;
  portion_weight_g: number | null;
  serves_people: number | null;
  extra_charcoal_cost: number;
  extra_ice_cost: number;
  extra_packaging_cost: number;
  prep_method: string;
  prep_time_minutes: number;
  grill_time_minutes: number | null;
  doneness_point: string | null;
  chopp_volume_ml: number | null;
  ideal_temp: string | null;
  cup_type: string | null;
  ingredients: ProductIngredientInput[];
  equipments: ProductEquipmentInput[];
  labor: ProductLaborInput[];
}

export interface SmartPricingDataset {
  settings: PricingSettings;
  ingredients: PricingIngredient[];
  equipments: PricingEquipment[];
  laborRoles: PricingLaborRole[];
  fixedCosts: PricingFixedCost[];
  products: PricingProduct[];
}

export interface PricingTierSuggestion {
  id: 'min' | 'ideal' | 'high';
  label: string;
  subtitle: string;
  targetMarginPct: number;
  viable: boolean;
  suggestedPrice: number | null;
  profit: number | null;
}

export interface RecipeLineBreakdown {
  id: string;
  ingredientId: string;
  ingredientName: string;
  ingredientUnit: IngredientUnit;
  costGroup: IngredientCostGroup;
  quantity: number;
  unit: RecipeUnit;
  unitCostApplied: number;
  unitCostLabel: string;
  foamLossAppliedPct: number | null;
  totalCost: number;
}

export interface EquipmentLineBreakdown {
  id: string;
  equipmentId: string;
  equipmentName: string;
  energyType: EquipmentEnergyType;
  usageMinutes: number;
  costPerHour: number;
  totalCost: number;
}

export interface LaborLineBreakdown {
  id: string;
  laborRoleId: string;
  roleName: string;
  minutes: number;
  costPerMinute: number;
  totalCost: number;
}

export interface ProductCostBreakdown {
  recipeLines: RecipeLineBreakdown[];
  equipmentLines: EquipmentLineBreakdown[];
  laborLines: LaborLineBreakdown[];
  ingredientsCost: number;
  energyCharcoalCost: number;
  laborCost: number;
  packagingCupCo2Cost: number;
  productionCost: number;
  cardFeePct: number;
  fixedCostPct: number;
  cardFeeCost: number;
  fixedOverheadCost: number;
  realTotalCost: number;
  price: number;
  profit: number;
  marginPct: number;
  status: MarginStatus;
  isBelowGoal: boolean;
  tiers: PricingTierSuggestion[];
}

export const CATEGORY_LABELS: Record<PricingCategory, string> = {
  chopp: 'Chopp',
  espetinho: 'Espetinho',
  petisco: 'Petisco',
  porcao: 'Porção',
};

export const CATEGORY_ORDER: PricingCategory[] = ['chopp', 'espetinho', 'petisco', 'porcao'];

export const UNIT_LABELS: Record<IngredientUnit, string> = {
  kg: 'kg',
  g: 'g',
  L: 'L',
  ml: 'ml',
  un: 'un',
  barril: 'barril',
};

export const ENERGY_TYPE_LABELS: Record<EquipmentEnergyType, string> = {
  gas: 'Gás',
  energia: 'Energia',
  carvao: 'Carvão',
};

export const COST_GROUP_LABELS: Record<IngredientCostGroup, string> = {
  ingredient: 'Insumo / Alimento / Bebida',
  packaging: 'Embalagem / Copo / CO2 / Palito',
  fuel: 'Carvão / Gás / Combustível',
};

export function compatibleRecipeUnits(unit: IngredientUnit): RecipeUnit[] {
  if (unit === 'kg' || unit === 'g') return ['g', 'kg'];
  if (unit === 'L' || unit === 'ml' || unit === 'barril') return ['ml', 'L'];
  return ['un'];
}

export function defaultRecipeUnitFor(unit: IngredientUnit): RecipeUnit {
  if (unit === 'kg' || unit === 'g') return 'g';
  if (unit === 'L' || unit === 'ml' || unit === 'barril') return 'ml';
  return 'un';
}
