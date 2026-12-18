const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

function loadTsModule(relPath, mocks = {}) {
  const fullPath = path.join(__dirname, '..', relPath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const mod = { exports: {} };
  const localRequire = (specifier) => {
    if (mocks[specifier]) return mocks[specifier];
    if (specifier.startsWith('./')) {
      const target = path.join(path.dirname(relPath), `${specifier.slice(2)}.ts`);
      return loadTsModule(target, mocks);
    }
    if (specifier.startsWith('@/')) {
      const target = path.join('src', `${specifier.slice(2)}.ts`);
      return loadTsModule(target, mocks);
    }
    return require(specifier);
  };
  new Function('exports', 'require', 'module', outputText)(mod.exports, localRequire, mod);
  return mod.exports;
}

const calc = loadTsModule('src/lib/pricing/calculations.ts');
const seedMod = loadTsModule('src/lib/pricing/seed-data.ts');
const pdfMod = loadTsModule('src/lib/pricing/pdf-export.ts');

test('regra do barril de chopp 50L com 10% de perda de espuma', () => {
  const dataset = seedMod.buildInitialSeedDataset('user-test-1');
  const barril50 = dataset.ingredients.find((i) => i.name === 'Barril de Chopp 50L');
  assert.ok(barril50, 'Barril de Chopp 50L deve existir no seed');

  const basePerLiter = calc.getIngredientBaseUnitCost(barril50);
  const sellableLiters = calc.getKegSellableLiters(50, 10);
  const realPerLiter = calc.getKegRealCostPerLiter(barril50, 10);

  assert.equal(Number(basePerLiter.toFixed(2)), 13.0);
  assert.equal(sellableLiters, 45);
  assert.equal(Number(realPerLiter.toFixed(2)), 14.44);

  // Chopp 300ml puro = 0,3 * 14,4444 = R$ 4,33
  const line = calc.calculateRecipeLine(
    { id: 'l1', ingredient_id: barril50.id, quantity: 300, unit: 'ml', sort_order: 0 },
    barril50,
    10
  );
  assert.equal(Number(line.totalCost.toFixed(2)), 4.33);
});

test('espetinho de carne seed fica na faixa esperada de custo e preço ideal', () => {
  const dataset = seedMod.buildInitialSeedDataset('user-test-2');
  const ctx = calc.buildCalculationContext(
    dataset.ingredients,
    dataset.equipments,
    dataset.laborRoles,
    dataset.fixedCosts,
    dataset.settings
  );

  const espetinhoCarne = dataset.products.find((p) => p.name === 'Espetinho de Carne');
  assert.ok(espetinhoCarne, 'Espetinho de Carne deve existir no seed');

  const breakdown = calc.calculateProductPricing(espetinhoCarne, ctx);
  assert.ok(
    breakdown.productionCost >= 6.5 && breakdown.productionCost <= 8.0,
    `Custo direto esperado entre 6.50 e 8.00, obtido ${breakdown.productionCost.toFixed(2)}`
  );

  const idealTier = breakdown.tiers.find((t) => t.id === 'ideal');
  assert.ok(idealTier && idealTier.viable && idealTier.suggestedPrice !== null);
  assert.ok(
    idealTier.suggestedPrice >= 12.0 && idealTier.suggestedPrice <= 14.0,
    `Preço ideal esperado entre 12.00 e 14.00, obtido ${idealTier.suggestedPrice.toFixed(2)}`
  );
});

test('fórmula Quanto Cobrar entrega margem exata para 15%, 25% e 35%', () => {
  const dataset = seedMod.buildInitialSeedDataset('user-test-3');
  const ctx = calc.buildCalculationContext(
    dataset.ingredients,
    dataset.equipments,
    dataset.laborRoles,
    dataset.fixedCosts,
    dataset.settings
  );

  const chopp300 = dataset.products.find((p) => p.name === 'Chopp 300ml');
  const initial = calc.calculateProductPricing(chopp300, ctx);

  for (const tier of initial.tiers) {
    assert.equal(tier.viable, true);
    assert.ok(tier.suggestedPrice && tier.suggestedPrice > 0);
    const simulated = calc.calculateProductPricing(chopp300, ctx, tier.suggestedPrice);
    assert.equal(
      Number(simulated.marginPct.toFixed(2)),
      tier.targetMarginPct,
      `Margem no preço sugerido de ${tier.label} deve bater ${tier.targetMarginPct}%`
    );
    assert.equal(
      Number(simulated.profit.toFixed(2)),
      Number(tier.profit.toFixed(2)),
      `Lucro no preço sugerido de ${tier.label} deve bater`
    );
  }
});

test('alterar preço do insumo recalcula automaticamente todos os produtos dependentes', () => {
  const dataset = seedMod.buildInitialSeedDataset('user-test-4');
  const ctxBefore = calc.buildCalculationContext(
    dataset.ingredients,
    dataset.equipments,
    dataset.laborRoles,
    dataset.fixedCosts,
    dataset.settings
  );

  const chopp300 = dataset.products.find((p) => p.name === 'Chopp 300ml');
  const chopp500 = dataset.products.find((p) => p.name === 'Chopp 500ml');
  const before300 = calc.calculateProductPricing(chopp300, ctxBefore);
  const before500 = calc.calculateProductPricing(chopp500, ctxBefore);

  // Aumenta preço do barril de 650 para 780 (+20%)
  const updatedIngredients = dataset.ingredients.map((i) =>
    i.name === 'Barril de Chopp 50L' ? { ...i, purchase_price: 780 } : i
  );
  const ctxAfter = calc.buildCalculationContext(
    updatedIngredients,
    dataset.equipments,
    dataset.laborRoles,
    dataset.fixedCosts,
    dataset.settings
  );

  const after300 = calc.calculateProductPricing(chopp300, ctxAfter);
  const after500 = calc.calculateProductPricing(chopp500, ctxAfter);

  assert.ok(after300.productionCost > before300.productionCost);
  assert.ok(after500.productionCost > before500.productionCost);
  assert.ok(after300.marginPct < before300.marginPct);
  assert.ok(after500.marginPct < before500.marginPct);
});

test('custo por minuto de mão de obra e proteção contra denominador inviável', () => {
  const role = { id: 'r1', user_id: 'u', name: 'Churrasqueiro', monthly_salary: 2640, monthly_hours: 220 };
  assert.equal(Number(calc.getLaborCostPerMinute(role).toFixed(4)), 0.2);

  // 70% custo fixo + 10% cartão + 35% margem = 115% -> inviável para Alta Margem, sem NaN/Infinity
  const tiers = calc.calculateSuggestedPriceTiers(10, 10, 70);
  assert.equal(tiers.find((t) => t.id === 'min').viable, true);
  assert.equal(tiers.find((t) => t.id === 'ideal').viable, false);
  assert.equal(tiers.find((t) => t.id === 'high').viable, false);
  assert.equal(tiers.find((t) => t.id === 'high').suggestedPrice, null);
});

test('seed inicial cria os 6 produtos esperados e overview detecta alertas abaixo da meta', () => {
  const dataset = seedMod.buildInitialSeedDataset('user-test-5');
  const names = dataset.products.map((p) => p.name);
  for (const expected of [
    'Chopp 300ml',
    'Chopp 500ml',
    'Espetinho de Carne',
    'Espetinho de Queijo Coalho',
    'Porção de Calabresa',
    'Batata Frita',
  ]) {
    assert.ok(names.includes(expected), `Produto de exemplo ausente: ${expected}`);
  }

  const ctx = calc.buildCalculationContext(
    dataset.ingredients,
    dataset.equipments,
    dataset.laborRoles,
    dataset.fixedCosts,
    dataset.settings
  );
  const items = dataset.products.map((product) => ({
    product,
    breakdown: calc.calculateProductPricing(product, ctx),
  }));
  const overview = calc.calculateOverviewSummary(items);
  assert.equal(overview.totalProducts, 6);
  assert.ok(overview.belowGoal.length >= 1, 'Deve haver ao menos 1 produto abaixo da meta no seed para demonstrar alerta');
});

test('exportação de PDF da ficha técnica gera documento PDF 1.4 válido', () => {
  const dataset = seedMod.buildInitialSeedDataset('user-test-6');
  const ctx = calc.buildCalculationContext(
    dataset.ingredients,
    dataset.equipments,
    dataset.laborRoles,
    dataset.fixedCosts,
    dataset.settings
  );
  const espetinho = dataset.products.find((p) => p.name === 'Espetinho de Carne');
  const breakdown = calc.calculateProductPricing(espetinho, ctx);

  const bytes = pdfMod.buildTechSheetPdfBytes(espetinho, breakdown, 'Kabanas Boteco');
  assert.ok(bytes instanceof Uint8Array);
  assert.ok(bytes.length > 500);
  const text = Buffer.from(bytes).toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4\n'));
  assert.ok(text.includes('Espetinho de Carne'));
  assert.ok(text.includes('Carne bovina'));
  assert.ok(text.endsWith('%%EOF'));
});

test('dataset inicial para novos clientes começa completamente vazio', () => {
  const empty = seedMod.buildEmptyDataset('user-clean-1');
  assert.equal(empty.ingredients.length, 0);
  assert.equal(empty.equipments.length, 0);
  assert.equal(empty.laborRoles.length, 0);
  assert.equal(empty.fixedCosts.length, 0);
  assert.equal(empty.products.length, 0);
  assert.equal(empty.settings.estimated_monthly_revenue, 0);
  assert.equal(empty.settings.card_delivery_fee_pct, 0);
  assert.equal(empty.settings.min_margin_goal_pct, 25);
  assert.equal(empty.settings.default_foam_loss_pct, 10);
});

test('arredondar preço sugerido para cima no centavo garante atingir a meta de margem sem ficar em 24,98%', () => {
  const dataset = seedMod.buildInitialSeedDataset('user-round-1');
  const ctx = calc.buildCalculationContext(
    dataset.ingredients,
    dataset.equipments,
    dataset.laborRoles,
    dataset.fixedCosts,
    dataset.settings
  );

  for (const product of dataset.products) {
    const initial = calc.calculateProductPricing(product, ctx);
    const ideal = initial.tiers.find((t) => t.id === 'ideal');
    assert.ok(ideal && ideal.viable && ideal.suggestedPrice !== null);
    const appliedPrice = Math.ceil(ideal.suggestedPrice * 100 - 1e-9) / 100;
    const after = calc.calculateProductPricing(product, ctx, appliedPrice);
    assert.equal(
      after.isBelowGoal,
      false,
      `${product.name}: aplicar preço ideal arredondado (${appliedPrice}) deve zerar alerta abaixo da meta (margem=${after.marginPct.toFixed(4)}%)`
    );
    assert.equal(after.status, 'green');
  }
});
