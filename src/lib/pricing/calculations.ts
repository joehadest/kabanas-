import type {
  EquipmentLineBreakdown,
  LaborLineBreakdown,
  MarginStatus,
  PricingEquipment,
  PricingFixedCost,
  PricingIngredient,
  PricingLaborRole,
  PricingProduct,
  PricingSettings,
  PricingTierSuggestion,
  ProductCostBreakdown,
  ProductEquipmentInput,
  ProductIngredientInput,
  ProductLaborInput,
  RecipeLineBreakdown,
} from './types';

function safeNumber(value: number | null | undefined, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return value;
}

export function clampFoamLoss(pct: number): number {
  return Math.min(94.9, Math.max(0, safeNumber(pct, 10)));
}

/**
 * Custo base por unidade de compra do insumo.
 * Para barril, retorna o custo por LITRO (preço do barril / litros do barril).
 */
export function getIngredientBaseUnitCost(ingredient: PricingIngredient): number {
  const price = Math.max(0, safeNumber(ingredient.purchase_price));
  if (ingredient.unit === 'barril') {
    const liters = Math.max(0, safeNumber(ingredient.keg_liters ?? ingredient.purchase_quantity));
    return liters > 0 ? price / liters : 0;
  }
  const qty = Math.max(0, safeNumber(ingredient.purchase_quantity));
  return qty > 0 ? price / qty : 0;
}

/**
 * Litros vendáveis de um barril após descontar a perda de espuma.
 * Ex.: Barril 50L com 10% de perda = 45L vendáveis.
 */
export function getKegSellableLiters(liters: number, foamLossPct: number): number {
  const safeLiters = Math.max(0, safeNumber(liters));
  const loss = clampFoamLoss(foamLossPct) / 100;
  return safeLiters * (1 - loss);
}

/**
 * Custo real por litro do barril considerando a perda de espuma.
 * Ex.: R$ 650 / 50L = R$ 13,00/L. Com 10% de perda: 13 / 0.90 = R$ 14,4444.../L.
 */
export function getKegRealCostPerLiter(ingredient: PricingIngredient, foamLossPct: number): number {
  const basePerLiter = getIngredientBaseUnitCost(ingredient);
  const loss = clampFoamLoss(foamLossPct) / 100;
  const factor = 1 - loss;
  return factor > 0 ? basePerLiter / factor : basePerLiter;
}

export function getIngredientUnitCostDisplayLabel(ingredient: PricingIngredient): string {
  return ingredient.unit === 'barril' ? 'L' : ingredient.unit;
}

export function getEquipmentCostPerMinute(equipment: PricingEquipment): number {
  return Math.max(0, safeNumber(equipment.cost_per_hour)) / 60;
}

export function getLaborCostPerMinute(role: PricingLaborRole): number {
  const salary = Math.max(0, safeNumber(role.monthly_salary));
  const hours = Math.max(0, safeNumber(role.monthly_hours));
  if (hours <= 0) return 0;
  return salary / (hours * 60);
}

export function getTotalFixedCosts(fixedCosts: PricingFixedCost[]): number {
  return fixedCosts.reduce((sum, item) => sum + Math.max(0, safeNumber(item.monthly_amount)), 0);
}

export function getFixedCostPct(fixedCosts: PricingFixedCost[], estimatedMonthlyRevenue: number): number {
  const revenue = Math.max(0, safeNumber(estimatedMonthlyRevenue));
  if (revenue <= 0) return 0;
  return (getTotalFixedCosts(fixedCosts) / revenue) * 100;
}

export function calculateRecipeLine(
  line: ProductIngredientInput,
  ingredient: PricingIngredient,
  foamLossPct: number
): RecipeLineBreakdown {
  const qty = Math.max(0, safeNumber(line.quantity));
  const baseUnitCost = getIngredientBaseUnitCost(ingredient);

  let totalCost = 0;
  let unitCostApplied = baseUnitCost;
  let unitCostLabel = getIngredientUnitCostDisplayLabel(ingredient);
  let foamLossAppliedPct: number | null = null;

  if (ingredient.unit === 'barril') {
    const clampedLoss = clampFoamLoss(foamLossPct);
    const realPerLiter = getKegRealCostPerLiter(ingredient, clampedLoss);
    const litersUsed = line.unit === 'ml' ? qty / 1000 : qty;
    totalCost = litersUsed * realPerLiter;
    unitCostApplied = realPerLiter;
    unitCostLabel = 'L (real)';
    foamLossAppliedPct = clampedLoss;
  } else if (ingredient.unit === 'kg') {
    const kgUsed = line.unit === 'g' ? qty / 1000 : qty;
    totalCost = kgUsed * baseUnitCost;
  } else if (ingredient.unit === 'g') {
    const gUsed = line.unit === 'kg' ? qty * 1000 : qty;
    totalCost = gUsed * baseUnitCost;
  } else if (ingredient.unit === 'L') {
    const litersUsed = line.unit === 'ml' ? qty / 1000 : qty;
    totalCost = litersUsed * baseUnitCost;
  } else if (ingredient.unit === 'ml') {
    const mlUsed = line.unit === 'L' ? qty * 1000 : qty;
    totalCost = mlUsed * baseUnitCost;
  } else {
    totalCost = qty * baseUnitCost;
  }

  return {
    id: line.id,
    ingredientId: ingredient.id,
    ingredientName: ingredient.name,
    ingredientUnit: ingredient.unit,
    costGroup: ingredient.cost_group,
    quantity: qty,
    unit: line.unit,
    unitCostApplied,
    unitCostLabel,
    foamLossAppliedPct,
    totalCost,
  };
}

export function calculateEquipmentLine(
  line: ProductEquipmentInput,
  equipment: PricingEquipment
): EquipmentLineBreakdown {
  const minutes = Math.max(0, safeNumber(line.usage_minutes));
  const costPerHour = Math.max(0, safeNumber(equipment.cost_per_hour));
  return {
    id: line.id,
    equipmentId: equipment.id,
    equipmentName: equipment.name,
    energyType: equipment.energy_type,
    usageMinutes: minutes,
    costPerHour,
    totalCost: (minutes / 60) * costPerHour,
  };
}

export function calculateLaborLine(
  line: ProductLaborInput,
  role: PricingLaborRole
): LaborLineBreakdown {
  const minutes = Math.max(0, safeNumber(line.minutes));
  const costPerMinute = getLaborCostPerMinute(role);
  return {
    id: line.id,
    laborRoleId: role.id,
    roleName: role.name,
    minutes,
    costPerMinute,
    totalCost: minutes * costPerMinute,
  };
}

export function getMarginStatus(marginPct: number, minMarginGoalPct: number): MarginStatus {
  const goal = Math.max(0, safeNumber(minMarginGoalPct, 25));
  const warningFloor = Math.max(0, Math.min(15, goal - 5));
  if (marginPct >= goal) return 'green';
  if (marginPct >= warningFloor) return 'yellow';
  return 'red';
}

/**
 * Fórmula da calculadora "Quanto Cobrar":
 * preço = custo direto / (1 - margem desejada - taxa cartão - % custo fixo)
 */
export function calculateSuggestedPriceTiers(
  productionCost: number,
  cardFeePct: number,
  fixedCostPct: number,
  minMarginGoalPct = 25
): PricingTierSuggestion[] {
  const cardRate = Math.max(0, safeNumber(cardFeePct)) / 100;
  const fixedRate = Math.max(0, safeNumber(fixedCostPct)) / 100;
  const idealTarget = Math.max(5, Math.min(85, safeNumber(minMarginGoalPct, 25)));
  const minTarget = Math.max(5, Math.min(15, idealTarget - 5));
  const highTarget = Math.min(90, Math.max(35, idealTarget + 10));

  const specs: Array<{
    id: PricingTierSuggestion['id'];
    label: string;
    subtitle: string;
    targetMarginPct: number;
  }> = [
    {
      id: 'min',
      label: 'Preço Mínimo',
      subtitle: 'Margem de segurança mínima',
      targetMarginPct: minTarget,
    },
    {
      id: 'ideal',
      label: 'Preço Ideal',
      subtitle: idealTarget === 25 ? 'Padrão recomendado para bar' : `Alinhado à meta de ${idealTarget}%`,
      targetMarginPct: idealTarget,
    },
    {
      id: 'high',
      label: 'Alta Margem',
      subtitle: 'Maior rentabilidade por unidade',
      targetMarginPct: highTarget,
    },
  ];

  return specs.map((spec) => {
    const denominator = 1 - spec.targetMarginPct / 100 - cardRate - fixedRate;
    if (denominator <= 0.001) {
      return {
        ...spec,
        viable: false,
        suggestedPrice: null,
        profit: null,
      };
    }
    const suggestedPrice = productionCost / denominator;
    const profit = suggestedPrice * (spec.targetMarginPct / 100);
    return {
      ...spec,
      viable: true,
      suggestedPrice,
      profit,
    };
  });
}

export interface CalculationContext {
  ingredientsById: Map<string, PricingIngredient>;
  equipmentsById: Map<string, PricingEquipment>;
  laborRolesById: Map<string, PricingLaborRole>;
  fixedCosts: PricingFixedCost[];
  settings: PricingSettings;
}

export function buildCalculationContext(
  ingredients: PricingIngredient[],
  equipments: PricingEquipment[],
  laborRoles: PricingLaborRole[],
  fixedCosts: PricingFixedCost[],
  settings: PricingSettings
): CalculationContext {
  return {
    ingredientsById: new Map(ingredients.map((item) => [item.id, item])),
    equipmentsById: new Map(equipments.map((item) => [item.id, item])),
    laborRolesById: new Map(laborRoles.map((item) => [item.id, item])),
    fixedCosts,
    settings,
  };
}

export function calculateProductPricing(
  product: PricingProduct,
  context: CalculationContext,
  overridePrice?: number
): ProductCostBreakdown {
  const foamLossPct = clampFoamLoss(product.foam_loss_pct);

  const recipeLines: RecipeLineBreakdown[] = [];
  for (const line of product.ingredients) {
    const ingredient = context.ingredientsById.get(line.ingredient_id);
    if (!ingredient) continue;
    recipeLines.push(calculateRecipeLine(line, ingredient, foamLossPct));
  }

  const equipmentLines: EquipmentLineBreakdown[] = [];
  for (const line of product.equipments) {
    const equipment = context.equipmentsById.get(line.equipment_id);
    if (!equipment) continue;
    equipmentLines.push(calculateEquipmentLine(line, equipment));
  }

  const laborLines: LaborLineBreakdown[] = [];
  for (const line of product.labor) {
    const role = context.laborRolesById.get(line.labor_role_id);
    if (!role) continue;
    laborLines.push(calculateLaborLine(line, role));
  }

  const foodIngredientsCost = recipeLines
    .filter((line) => line.costGroup === 'ingredient')
    .reduce((sum, line) => sum + line.totalCost, 0);

  const fuelIngredientsCost = recipeLines
    .filter((line) => line.costGroup === 'fuel')
    .reduce((sum, line) => sum + line.totalCost, 0);

  const packagingIngredientsCost = recipeLines
    .filter((line) => line.costGroup === 'packaging')
    .reduce((sum, line) => sum + line.totalCost, 0);

  const equipmentsCost = equipmentLines.reduce((sum, line) => sum + line.totalCost, 0);
  const laborCost = laborLines.reduce((sum, line) => sum + line.totalCost, 0);

  const extraCharcoal = Math.max(0, safeNumber(product.extra_charcoal_cost));
  const extraIce = Math.max(0, safeNumber(product.extra_ice_cost));
  const extraPackaging = Math.max(0, safeNumber(product.extra_packaging_cost));

  const ingredientsCost = foodIngredientsCost + extraIce;
  const energyCharcoalCost = equipmentsCost + fuelIngredientsCost + extraCharcoal;
  const packagingCupCo2Cost = packagingIngredientsCost + extraPackaging;

  const productionCost = ingredientsCost + energyCharcoalCost + laborCost + packagingCupCo2Cost;

  const cardFeePct = Math.max(0, safeNumber(context.settings.card_delivery_fee_pct));
  const fixedCostPct = getFixedCostPct(context.fixedCosts, context.settings.estimated_monthly_revenue);

  const price = Math.max(0, safeNumber(overridePrice ?? product.current_price));
  const cardFeeCost = price * (cardFeePct / 100);
  const fixedOverheadCost = price * (fixedCostPct / 100);
  const realTotalCost = productionCost + cardFeeCost + fixedOverheadCost;

  const profit = price - realTotalCost;
  const marginPct = price > 0 ? (profit / price) * 100 : 0;
  const minGoal = Math.max(0, safeNumber(context.settings.min_margin_goal_pct, 25));

  return {
    recipeLines,
    equipmentLines,
    laborLines,
    ingredientsCost,
    energyCharcoalCost,
    laborCost,
    packagingCupCo2Cost,
    productionCost,
    cardFeePct,
    fixedCostPct,
    cardFeeCost,
    fixedOverheadCost,
    realTotalCost,
    price,
    profit,
    marginPct,
    status: getMarginStatus(marginPct, minGoal),
    isBelowGoal: marginPct < minGoal,
    tiers: calculateSuggestedPriceTiers(productionCost, cardFeePct, fixedCostPct, minGoal),
  };
}

export interface ProductWithPricing {
  product: PricingProduct;
  breakdown: ProductCostBreakdown;
}

export interface OverviewSummary {
  totalProducts: number;
  averagePrice: number;
  averageCost: number;
  averageMarginPct: number;
  highestMargin: ProductWithPricing[];
  lowestMargin: ProductWithPricing[];
  belowGoal: ProductWithPricing[];
}

export function calculateOverviewSummary(items: ProductWithPricing[]): OverviewSummary {
  const totalProducts = items.length;
  if (totalProducts === 0) {
    return {
      totalProducts: 0,
      averagePrice: 0,
      averageCost: 0,
      averageMarginPct: 0,
      highestMargin: [],
      lowestMargin: [],
      belowGoal: [],
    };
  }

  const averagePrice = items.reduce((sum, item) => sum + item.breakdown.price, 0) / totalProducts;
  const averageCost = items.reduce((sum, item) => sum + item.breakdown.realTotalCost, 0) / totalProducts;
  const averageMarginPct = items.reduce((sum, item) => sum + item.breakdown.marginPct, 0) / totalProducts;

  const byDesc = [...items].sort((a, b) => b.breakdown.marginPct - a.breakdown.marginPct);
  const byAsc = [...items].sort((a, b) => a.breakdown.marginPct - b.breakdown.marginPct);

  return {
    totalProducts,
    averagePrice,
    averageCost,
    averageMarginPct,
    highestMargin: byDesc.slice(0, 5),
    lowestMargin: byAsc.slice(0, 5),
    belowGoal: byAsc.filter((item) => item.breakdown.isBelowGoal),
  };
}
