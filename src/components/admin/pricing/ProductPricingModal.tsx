'use client';

import { FormEvent, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Beer,
  Calculator,
  Check,
  ChevronDown,
  Flame,
  Minus,
  Package,
  Plus,
  Sparkles,
  Trash2,
  Users,
  UtensilsCrossed,
  Wrench,
} from 'lucide-react';
import {
  calculateProductPricing,
  getIngredientBaseUnitCost,
  getKegRealCostPerLiter,
  getKegSellableLiters,
  getLaborCostPerMinute,
  type CalculationContext,
} from '@/lib/pricing/calculations';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  compatibleRecipeUnits,
  defaultRecipeUnitFor,
  ENERGY_TYPE_LABELS,
  type PricingCategory,
  type PricingEquipment,
  type PricingIngredient,
  type PricingLaborRole,
  type PricingProduct,
  type RecipeUnit,
} from '@/lib/pricing/types';
import { formatCurrency, parseDecimal } from '@/lib/utils/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { FieldGroup, Input, Select } from '@/components/ui/input';
import { Modal, ModalAlert, ModalFooter } from '@/components/ui/modal';
import {
  formatDecimalInput,
  formatNumberBR,
  formatPercent,
  getPlainVerdict,
  makeClientId,
  STATUS_STYLES,
} from './status-helpers';

interface Props {
  userId: string;
  product: PricingProduct | null;
  ingredients: PricingIngredient[];
  equipments: PricingEquipment[];
  laborRoles: PricingLaborRole[];
  context: CalculationContext;
  onClose: () => void;
  onSave: (product: PricingProduct) => Promise<void>;
  onDelete?: (product: PricingProduct) => void;
}

interface IngredientDraft {
  id: string;
  ingredient_id: string;
  quantity: string;
  unit: RecipeUnit;
}

interface EquipmentDraft {
  id: string;
  equipment_id: string;
  usage_minutes: string;
}

interface LaborDraft {
  id: string;
  labor_role_id: string;
  minutes: string;
}

function toNum(raw: string): number {
  const parsed = parseDecimal(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function toOptionalNum(raw: string): number | null {
  if (!raw.trim()) return null;
  const parsed = parseDecimal(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function StepSection({
  step,
  title,
  hint,
  action,
  children,
}: {
  step: string;
  title: string;
  hint?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border bg-neutral-900 p-4 sm:p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-500 text-xs font-bold text-neutral-950">
            {step}
          </span>
          <div>
            <h3 className="font-serif text-base font-bold text-ink sm:text-lg">{title}</h3>
            {hint && <p className="mt-0.5 text-xs text-neutral-400">{hint}</p>}
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function ProductPricingModal({
  userId,
  product,
  ingredients,
  equipments,
  laborRoles,
  context,
  onClose,
  onSave,
  onDelete,
}: Props) {
  const isEditing = Boolean(product);

  const [name, setName] = useState(product?.name ?? '');
  const [category, setCategory] = useState<PricingCategory>(product?.category ?? 'espetinho');
  const [currentPrice, setCurrentPrice] = useState(
    product ? formatDecimalInput(product.current_price) : ''
  );
  const [foamLossPct, setFoamLossPct] = useState(
    formatDecimalInput(product?.foam_loss_pct ?? context.settings.default_foam_loss_pct)
  );
  const [meatWeightG, setMeatWeightG] = useState(
    formatDecimalInput(product?.meat_weight_g ?? (product ? null : 180))
  );
  const [sideWeightG, setSideWeightG] = useState(
    formatDecimalInput(product?.side_weight_g ?? (product ? null : 50))
  );
  const [portionWeightG, setPortionWeightG] = useState(
    formatDecimalInput(product?.portion_weight_g ?? null)
  );
  const [servesPeople, setServesPeople] = useState(
    product?.serves_people ? String(product.serves_people) : '2'
  );
  const [choppVolumeMl, setChoppVolumeMl] = useState(
    product?.chopp_volume_ml ? String(product.chopp_volume_ml) : '300'
  );
  const [idealTemp, setIdealTemp] = useState(product?.ideal_temp ?? '0°C a 2°C');
  const [cupType, setCupType] = useState(product?.cup_type ?? 'Copo descartável 300ml');
  const [grillTimeMin, setGrillTimeMin] = useState(formatDecimalInput(product?.grill_time_minutes ?? null));
  const [donenessPoint, setDonenessPoint] = useState(product?.doneness_point ?? 'Ao ponto');
  const [prepTimeMin, setPrepTimeMin] = useState(formatDecimalInput(product?.prep_time_minutes ?? 5));

  const [extraCharcoal, setExtraCharcoal] = useState(formatDecimalInput(product?.extra_charcoal_cost ?? 0));
  const [extraIce, setExtraIce] = useState(formatDecimalInput(product?.extra_ice_cost ?? 0));
  const [extraPackaging, setExtraPackaging] = useState(formatDecimalInput(product?.extra_packaging_cost ?? 0));
  const [showFormula, setShowFormula] = useState(false);

  const [recipeRows, setRecipeRows] = useState<IngredientDraft[]>(() =>
    product
      ? product.ingredients.map((line) => ({
          id: line.id,
          ingredient_id: line.ingredient_id,
          quantity: formatDecimalInput(line.quantity),
          unit: line.unit,
        }))
      : []
  );

  const [equipmentRows, setEquipmentRows] = useState<EquipmentDraft[]>(() =>
    product
      ? product.equipments.map((line) => ({
          id: line.id,
          equipment_id: line.equipment_id,
          usage_minutes: formatDecimalInput(line.usage_minutes),
        }))
      : []
  );

  const [laborRows, setLaborRows] = useState<LaborDraft[]>(() =>
    product
      ? product.labor.map((line) => ({
          id: line.id,
          labor_role_id: line.labor_role_id,
          minutes: formatDecimalInput(line.minutes),
        }))
      : []
  );

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const usesKegIngredient = useMemo(
    () =>
      recipeRows.some((row) => {
        const ing = context.ingredientsById.get(row.ingredient_id);
        return ing?.unit === 'barril';
      }),
    [recipeRows, context.ingredientsById]
  );

  const draftProduct: PricingProduct = useMemo(
    () => ({
      id: product?.id ?? makeClientId(),
      user_id: product?.user_id ?? userId,
      name: name.trim() || 'Novo produto',
      category,
      current_price: toNum(currentPrice),
      foam_loss_pct: toNum(foamLossPct),
      meat_weight_g: category === 'espetinho' ? toOptionalNum(meatWeightG) : null,
      side_weight_g: category === 'espetinho' ? toOptionalNum(sideWeightG) : null,
      portion_weight_g: category === 'porcao' || category === 'petisco' ? toOptionalNum(portionWeightG) : null,
      serves_people:
        category === 'porcao' || category === 'petisco'
          ? Math.max(1, Math.round(toNum(servesPeople))) || null
          : null,
      extra_charcoal_cost: toNum(extraCharcoal),
      extra_ice_cost: toNum(extraIce),
      extra_packaging_cost: toNum(extraPackaging),
      prep_method: product?.prep_method ?? '',
      prep_time_minutes: toNum(prepTimeMin),
      grill_time_minutes: category === 'espetinho' ? toOptionalNum(grillTimeMin) : null,
      doneness_point: category === 'espetinho' ? donenessPoint.trim() || null : null,
      chopp_volume_ml: category === 'chopp' ? Math.round(toNum(choppVolumeMl)) || null : null,
      ideal_temp: category === 'chopp' ? idealTemp.trim() || null : null,
      cup_type: category === 'chopp' ? cupType.trim() || null : null,
      ingredients: recipeRows
        .filter((row) => row.ingredient_id)
        .map((row, index) => ({
          id: row.id,
          ingredient_id: row.ingredient_id,
          quantity: toNum(row.quantity),
          unit: row.unit,
          sort_order: index,
        })),
      equipments: equipmentRows
        .filter((row) => row.equipment_id)
        .map((row) => ({
          id: row.id,
          equipment_id: row.equipment_id,
          usage_minutes: toNum(row.usage_minutes),
        })),
      labor: laborRows
        .filter((row) => row.labor_role_id)
        .map((row) => ({
          id: row.id,
          labor_role_id: row.labor_role_id,
          minutes: toNum(row.minutes),
        })),
    }),
    [
      product,
      userId,
      name,
      category,
      currentPrice,
      foamLossPct,
      meatWeightG,
      sideWeightG,
      portionWeightG,
      servesPeople,
      extraCharcoal,
      extraIce,
      extraPackaging,
      prepTimeMin,
      grillTimeMin,
      donenessPoint,
      choppVolumeMl,
      idealTemp,
      cupType,
      recipeRows,
      equipmentRows,
      laborRows,
    ]
  );

  const breakdown = useMemo(
    () => calculateProductPricing(draftProduct, context),
    [draftProduct, context]
  );

  const statusTone = STATUS_STYLES[breakdown.status];
  const plainVerdict = getPlainVerdict(breakdown, context.settings.min_margin_goal_pct);

  const addRecipeRow = () => {
    const defaultIng =
      category === 'chopp'
        ? ingredients.find((i) => i.unit === 'barril') ?? ingredients[0]
        : ingredients[0];
    if (!defaultIng) return;
    setRecipeRows((prev) => [
      ...prev,
      {
        id: makeClientId(),
        ingredient_id: defaultIng.id,
        quantity: defaultIng.unit === 'barril' ? choppVolumeMl || '300' : defaultIng.unit === 'un' ? '1' : '100',
        unit: defaultRecipeUnitFor(defaultIng.unit),
      },
    ]);
  };

  const updateRecipeIngredient = (rowId: string, newIngredientId: string) => {
    const ing = context.ingredientsById.get(newIngredientId);
    setRecipeRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const allowed = ing ? compatibleRecipeUnits(ing.unit) : (['g'] as RecipeUnit[]);
        const nextUnit = allowed.includes(row.unit) ? row.unit : allowed[0];
        return { ...row, ingredient_id: newIngredientId, unit: nextUnit };
      })
    );
  };

  const addEquipmentRow = () => {
    const defaultEq =
      category === 'espetinho'
        ? equipments.find((e) => e.energy_type === 'carvao') ?? equipments[0]
        : equipments[0];
    if (!defaultEq) return;
    setEquipmentRows((prev) => [
      ...prev,
      { id: makeClientId(), equipment_id: defaultEq.id, usage_minutes: category === 'chopp' ? '2' : '8' },
    ]);
  };

  const addLaborRow = () => {
    const defaultRole = laborRoles[0];
    if (!defaultRole) return;
    setLaborRows((prev) => [
      ...prev,
      { id: makeClientId(), labor_role_id: defaultRole.id, minutes: category === 'chopp' ? '1,5' : '5' },
    ]);
  };

  const applyPriceNumber = (value: number, roundUp = false) => {
    const scaled = roundUp ? Math.ceil(value * 100 - 1e-9) : Math.round(value * 100);
    const clamped = Math.max(0, scaled / 100);
    setCurrentPrice(clamped.toFixed(2).replace('.', ','));
  };

  const nudgePrice = (delta: number) => {
    applyPriceNumber(toNum(currentPrice) + delta);
  };

  const handleChoppVolumeChange = (val: string) => {
    setChoppVolumeMl(val);
    const ml = toNum(val);
    if (ml > 0) {
      setRecipeRows((prev) =>
        prev.map((row) => {
          const ing = context.ingredientsById.get(row.ingredient_id);
          if (ing?.unit === 'barril') {
            return {
              ...row,
              quantity: row.unit === 'L' ? formatDecimalInput(ml / 1000) : String(Math.round(ml)),
            };
          }
          return row;
        })
      );
    }
  };

  const handleMeatWeightChange = (val: string) => {
    setMeatWeightG(val);
    const grams = toNum(val);
    if (grams > 0 && recipeRows.length > 0) {
      const meatPattern = /(carne|picanha|alcatra|maminha|contra|fil[eé]|frango|cora[cç][aã]o|lingui[cç]a|kafta|bovin|su[ií]n|costela|cupim|cordeiro|queijo|bacon)/i;
      setRecipeRows((prev) => {
        const isWeightIngredient = (row: (typeof prev)[number]) => {
          const ing = context.ingredientsById.get(row.ingredient_id);
          return ing && ing.cost_group === 'ingredient' && (ing.unit === 'kg' || ing.unit === 'g');
        };
        let targetIdx = prev.findIndex((row) => {
          const ing = context.ingredientsById.get(row.ingredient_id);
          return isWeightIngredient(row) && ing && meatPattern.test(ing.name);
        });
        if (targetIdx === -1) {
          targetIdx = prev.findIndex(isWeightIngredient);
        }
        if (targetIdx === -1) return prev;
        return prev.map((row, idx) =>
          idx === targetIdx
            ? { ...row, quantity: row.unit === 'kg' ? formatDecimalInput(grams / 1000) : val }
            : row
        );
      });
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Digite o nome do produto para salvar.');
      return;
    }
    setSaving(true);
    try {
      await onSave({ ...draftProduct, name: name.trim() });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar o produto.');
    } finally {
      setSaving(false);
    }
  };

  const recipeCostByRowId = useMemo(
    () => new Map(breakdown.recipeLines.map((line) => [line.id, line])),
    [breakdown.recipeLines]
  );
  const equipmentCostByRowId = useMemo(
    () => new Map(breakdown.equipmentLines.map((line) => [line.id, line])),
    [breakdown.equipmentLines]
  );
  const laborCostByRowId = useMemo(
    () => new Map(breakdown.laborLines.map((line) => [line.id, line])),
    [breakdown.laborLines]
  );

  const costPerPerson =
    (category === 'porcao' || category === 'petisco') &&
    draftProduct.serves_people &&
    draftProduct.serves_people > 0
      ? breakdown.realTotalCost / draftProduct.serves_people
      : null;

  const tierSubtitles: Record<'min' | 'ideal' | 'high', string> = {
    min: 'Só para promoções ou dia fraco',
    ideal: 'Melhor equilíbrio para bar e espetinho',
    high: 'Maior lucro limpo no bolso',
  };

  // Barra visual do custo no resumo
  const safePrice = breakdown.price > 0 ? breakdown.price : Math.max(breakdown.realTotalCost, 1);
  const prodPct = Math.min(100, Math.max(0, (breakdown.productionCost / safePrice) * 100));
  const overheadPct = Math.min(
    100 - prodPct,
    Math.max(0, ((breakdown.cardFeeCost + breakdown.fixedOverheadCost) / safePrice) * 100)
  );
  const profitPct = Math.max(0, 100 - prodPct - overheadPct);

  return (
    <Modal
      onClose={onClose}
      title={isEditing ? product?.name || 'Editar produto' : 'Novo produto'}
      subtitle="Calculadora de preço"
      description="Preencha os ingredientes e veja na hora quanto custa fazer e quanto cobrar."
      size="6xl"
      bodyClassName="space-y-5"
      headerActions={
        isEditing && product && onDelete ? (
          <button
            type="button"
            title="Excluir produto"
            aria-label="Excluir produto"
            onClick={() => onDelete(product)}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-red-400 transition-colors hover:bg-red-500/10 sm:h-9 sm:w-9"
          >
            <Trash2 size={16} />
          </button>
        ) : undefined
      }
      footer={
        <div className="space-y-2.5">
          {/* Resumo fixo sempre visível no celular ao rolar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-black/50 px-3 py-2 text-xs lg:hidden">
            <span>
              Custo: <strong className="tabular-nums text-white">{formatCurrency(breakdown.realTotalCost)}</strong>
            </span>
            <span>
              Preço: <strong className="tabular-nums text-brand-300">{formatCurrency(breakdown.price)}</strong>
            </span>
            <span className={cn('font-bold tabular-nums', statusTone.text)}>
              Lucro: {formatCurrency(breakdown.profit)} ({formatPercent(breakdown.marginPct)})
            </span>
          </div>
          <ModalFooter>
            <Button variant="secondary" size="md" onClick={onClose} className="normal-case">
              Cancelar
            </Button>
            <Button
              type="submit"
              form="smart-pricing-product-form"
              variant="primary"
              size="md"
              disabled={saving}
              className="normal-case"
            >
              <Calculator size={16} />
              {saving ? 'Salvando...' : isEditing ? 'Salvar preço e receita' : 'Salvar produto'}
            </Button>
          </ModalFooter>
        </div>
      }
    >
      <form id="smart-pricing-product-form" onSubmit={handleSubmit} className="grid gap-5 lg:grid-cols-12">
        {/* COLUNA ESQUERDA: Passo a passo 1 a 5 */}
        <div className="space-y-4 lg:col-span-7">
          {/* Passo 1: Nome e categoria */}
          <StepSection
            step="1"
            title="Qual é o produto?"
            hint="Escolha o tipo para ativar as regras certas (espuma do chopp, peso do espeto ou porção)."
          >
            <div className="space-y-3">
              <FieldGroup label="Nome no cardápio">
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Espetinho de Carne, Chopp 300ml, Batata Frita"
                  required
                />
              </FieldGroup>

              {/* Botões grandes de categoria — muito mais fácil que select */}
              <div>
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-400">
                  Categoria
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {CATEGORY_ORDER.map((cat) => {
                    const active = category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={cn(
                          'flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition-all',
                          active
                            ? 'border-brand-400 bg-brand-400/15 text-brand-300 shadow-sm'
                            : 'border-border bg-black/30 text-neutral-400 hover:border-brand-400/40 hover:text-ink'
                        )}
                      >
                        {cat === 'chopp' ? (
                          <Beer size={14} />
                        ) : cat === 'espetinho' ? (
                          <Flame size={14} />
                        ) : (
                          <UtensilsCrossed size={14} />
                        )}
                        {CATEGORY_LABELS[cat]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <FieldGroup label="Tempo médio de preparo (minutos)">
                <Input
                  inputMode="decimal"
                  value={prepTimeMin}
                  onChange={(e) => setPrepTimeMin(e.target.value)}
                  placeholder="Ex.: 8"
                  className="sm:max-w-[180px]"
                />
              </FieldGroup>
            </div>

            {/* Campos específicos por categoria */}
            {category === 'chopp' && (
              <div className="mt-4 rounded-xl border border-amber-400/25 bg-amber-400/5 p-3.5">
                <div className="mb-3 flex items-center gap-2 text-xs font-bold text-amber-300">
                  <Beer size={14} />
                  Detalhes do Chopp e perda de espuma
                </div>
                <div className="grid items-end gap-3 sm:grid-cols-2">
                  <FieldGroup label="Litragem do copo (ml)">
                    <Input
                      inputMode="numeric"
                      value={choppVolumeMl}
                      onChange={(e) => handleChoppVolumeChange(e.target.value)}
                      placeholder="300 ou 500"
                      className="h-11"
                    />
                  </FieldGroup>
                  <FieldGroup label="Perda de espuma (%)">
                    <Input
                      inputMode="decimal"
                      value={foamLossPct}
                      onChange={(e) => setFoamLossPct(e.target.value)}
                      placeholder="10"
                      className="h-11"
                    />
                  </FieldGroup>
                  <FieldGroup label="Temperatura ideal">
                    <Input
                      value={idealTemp}
                      onChange={(e) => setIdealTemp(e.target.value)}
                      placeholder="0°C a 2°C"
                      className="h-11"
                    />
                  </FieldGroup>
                  <FieldGroup label="Tipo de copo">
                    <Input
                      value={cupType}
                      onChange={(e) => setCupType(e.target.value)}
                      placeholder="Copo descartável 300ml"
                      className="h-11"
                    />
                  </FieldGroup>
                </div>
              </div>
            )}

            {category === 'espetinho' && (
              <div className="mt-4 rounded-xl border border-orange-400/25 bg-orange-400/5 p-3.5">
                <div className="mb-3 flex items-center gap-2 text-xs font-bold text-orange-300">
                  <Flame size={14} />
                  Peso e ponto do espetinho
                </div>
                <div className="grid items-end gap-3 sm:grid-cols-2">
                  <FieldGroup label="Peso da carne (g)">
                    <Input
                      inputMode="decimal"
                      value={meatWeightG}
                      onChange={(e) => handleMeatWeightChange(e.target.value)}
                      placeholder="Ex.: 180"
                      className="h-11"
                    />
                  </FieldGroup>
                  <FieldGroup label="Acompanhamento (g)">
                    <Input
                      inputMode="decimal"
                      value={sideWeightG}
                      onChange={(e) => setSideWeightG(e.target.value)}
                      placeholder="Ex.: 50 (vinagrete + farofa)"
                      className="h-11"
                    />
                  </FieldGroup>
                  <FieldGroup label="Tempo na brasa (min)">
                    <Input
                      inputMode="decimal"
                      value={grillTimeMin}
                      onChange={(e) => setGrillTimeMin(e.target.value)}
                      placeholder="Ex.: 8"
                      className="h-11"
                    />
                  </FieldGroup>
                  <FieldGroup label="Ponto ideal">
                    <Input
                      value={donenessPoint}
                      onChange={(e) => setDonenessPoint(e.target.value)}
                      placeholder="Ex.: Ao ponto"
                      className="h-11"
                    />
                  </FieldGroup>
                </div>
              </div>
            )}

            {(category === 'porcao' || category === 'petisco') && (
              <div className="mt-4 rounded-xl border border-brand-400/25 bg-brand-400/5 p-3.5">
                <div className="mb-3 flex items-center gap-2 text-xs font-bold text-brand-300">
                  <UtensilsCrossed size={14} />
                  Tamanho da {CATEGORY_LABELS[category]}
                </div>
                <div className="grid items-end gap-3 sm:grid-cols-2">
                  <FieldGroup label="Peso total (g)">
                    <Input
                      inputMode="decimal"
                      value={portionWeightG}
                      onChange={(e) => setPortionWeightG(e.target.value)}
                      placeholder="Ex.: 500"
                      className="h-11"
                    />
                  </FieldGroup>
                  <FieldGroup label="Serve quantas pessoas">
                    <Input
                      inputMode="numeric"
                      value={servesPeople}
                      onChange={(e) => setServesPeople(e.target.value)}
                      placeholder="Ex.: 2"
                      className="h-11"
                    />
                  </FieldGroup>
                </div>
                {costPerPerson !== null && (
                  <p className="mt-2.5 text-xs text-neutral-300">
                    Sai a <strong className="text-brand-300">{formatCurrency(costPerPerson)}</strong> de custo por pessoa.
                  </p>
                )}
              </div>
            )}
          </StepSection>

          {/* Passo 2: Ingredientes */}
          <StepSection
            step="2"
            title="O que vai na receita?"
            hint="Escolha os insumos (carne, barril de chopp, copo, vinagrete...) e a quantidade usada em 1 unidade."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addRecipeRow}
                disabled={ingredients.length === 0}
                className="shrink-0 normal-case"
              >
                <Plus size={14} />
                Adicionar item
              </Button>
            }
          >
            {category !== 'chopp' && usesKegIngredient && (
              <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-amber-400/25 bg-amber-400/5 px-3 py-2.5">
                <span className="text-xs text-amber-200">Perda de espuma do barril (%):</span>
                <Input
                  inputMode="decimal"
                  value={foamLossPct}
                  onChange={(e) => setFoamLossPct(e.target.value)}
                  className="w-24 py-1.5 text-right"
                />
              </div>
            )}

            {recipeRows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-4 text-center">
                <p className="text-xs text-neutral-400">
                  {ingredients.length === 0 ? (
                    <>
                      Nenhum insumo cadastrado ainda. Cadastre na aba <strong>Insumos</strong> para
                      selecionar aqui (você já pode salvar o produto e completar a receita depois).
                    </>
                  ) : (
                    <>
                      Clique em <strong>&quot;+ Adicionar item&quot;</strong> para colocar os ingredientes.
                    </>
                  )}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {recipeRows.map((row) => {
                  const ing = context.ingredientsById.get(row.ingredient_id);
                  const allowedUnits = ing ? compatibleRecipeUnits(ing.unit) : (['g'] as RecipeUnit[]);
                  const computed = recipeCostByRowId.get(row.id);
                  const isKeg = ing?.unit === 'barril';
                  const kegLiters = ing ? ing.keg_liters ?? ing.purchase_quantity : 0;
                  const sellableLiters = isKeg ? getKegSellableLiters(kegLiters, toNum(foamLossPct)) : 0;
                  const basePerLiter = ing ? getIngredientBaseUnitCost(ing) : 0;
                  const realPerLiter = ing && isKeg ? getKegRealCostPerLiter(ing, toNum(foamLossPct)) : 0;

                  return (
                    <div key={row.id} className="rounded-xl border border-border bg-black/30 p-3">
                      <div className="grid grid-cols-12 items-center gap-2">
                        <div className="col-span-12 sm:col-span-5">
                          <Select
                            value={row.ingredient_id}
                            onChange={(e) => updateRecipeIngredient(row.id, e.target.value)}
                            aria-label="Insumo"
                            className="h-10 py-2"
                          >
                            {ingredients.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.name} ({item.unit})
                              </option>
                            ))}
                          </Select>
                        </div>
                        <div className="col-span-4 sm:col-span-2">
                          <Input
                            inputMode="decimal"
                            value={row.quantity}
                            onChange={(e) =>
                              setRecipeRows((prev) =>
                                prev.map((r) => (r.id === row.id ? { ...r, quantity: e.target.value } : r))
                              )
                            }
                            placeholder="Qtd"
                            aria-label="Quantidade"
                            className="h-10 py-2"
                          />
                        </div>
                        <div className="col-span-4 sm:col-span-2">
                          <Select
                            value={row.unit}
                            onChange={(e) =>
                              setRecipeRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, unit: e.target.value as RecipeUnit } : r
                                )
                              )
                            }
                            aria-label="Unidade"
                            className="h-10 px-2 py-2"
                          >
                            {allowedUnits.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </Select>
                        </div>
                        <div className="col-span-4 flex items-center justify-end gap-1.5 sm:col-span-3">
                          <span className="truncate tabular-nums text-xs font-bold text-brand-300">
                            {formatCurrency(computed?.totalCost ?? 0)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setRecipeRows((prev) => prev.filter((r) => r.id !== row.id))}
                            aria-label="Remover insumo"
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-500 hover:bg-red-500/10 hover:text-red-400"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      {isKeg && ing && (
                        <p className="mt-2 rounded-lg bg-amber-400/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                          Barril {formatNumberBR(kegLiters)}L ({formatCurrency(basePerLiter)}/L) → com{' '}
                          <strong>{formatPercent(toNum(foamLossPct))}</strong> de espuma rendem{' '}
                          <strong>{formatNumberBR(sellableLiters)}L</strong> (<strong>{formatCurrency(realPerLiter)}/L real</strong>)
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </StepSection>

          {/* Passo 3: Equipamentos */}
          <StepSection
            step="3"
            title="Quais equipamentos usa?"
            hint="Ex.: 8 min na churrasqueira, 2 min na chopeira ou 10 min na fritadeira."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addEquipmentRow}
                disabled={equipments.length === 0}
                className="shrink-0 normal-case"
              >
                <Wrench size={14} />
                Adicionar
              </Button>
            }
          >
            {equipmentRows.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-3 text-center text-xs text-neutral-500">
                {equipments.length === 0
                  ? 'Cadastre equipamentos na aba Equipamentos e Mão de Obra para selecionar aqui (opcional).'
                  : 'Nenhum equipamento adicionado (opcional).'}
              </p>
            ) : (
              <div className="space-y-2">
                {equipmentRows.map((row) => {
                  const computed = equipmentCostByRowId.get(row.id);
                  return (
                    <div
                      key={row.id}
                      className="grid grid-cols-12 items-center gap-2 rounded-xl border border-border bg-black/30 p-2.5"
                    >
                      <div className="col-span-12 sm:col-span-6">
                        <Select
                          value={row.equipment_id}
                          onChange={(e) =>
                            setEquipmentRows((prev) =>
                              prev.map((r) =>
                                r.id === row.id ? { ...r, equipment_id: e.target.value } : r
                              )
                            )
                          }
                          aria-label="Equipamento"
                        >
                          {equipments.map((eq) => (
                            <option key={eq.id} value={eq.id}>
                              {eq.name} ({ENERGY_TYPE_LABELS[eq.energy_type]} · {formatCurrency(eq.cost_per_hour)}/h)
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div className="col-span-7 sm:col-span-3">
                        <div className="relative">
                          <Input
                            inputMode="decimal"
                            value={row.usage_minutes}
                            onChange={(e) =>
                              setEquipmentRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, usage_minutes: e.target.value } : r
                                )
                              )
                            }
                            placeholder="Min"
                            className="pr-10"
                          />
                          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-neutral-500">
                            min
                          </span>
                        </div>
                      </div>
                      <div className="col-span-5 flex items-center justify-end gap-1 sm:col-span-3">
                        <span className="tabular-nums text-xs font-bold text-brand-300">
                          {formatCurrency(computed?.totalCost ?? 0)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEquipmentRows((prev) => prev.filter((r) => r.id !== row.id))}
                          aria-label="Remover equipamento"
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-neutral-500 hover:bg-red-500/10 hover:text-red-400"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </StepSection>

          {/* Passo 4: Mão de obra */}
          <StepSection
            step="4"
            title="Quem prepara e por quantos minutos?"
            hint="Ex.: 5 min do churrasqueiro ou 2 min do garçom."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addLaborRow}
                disabled={laborRoles.length === 0}
                className="shrink-0 normal-case"
              >
                <Users size={14} />
                Adicionar
              </Button>
            }
          >
            {laborRows.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-3 text-center text-xs text-neutral-500">
                {laborRoles.length === 0
                  ? 'Cadastre funções na aba Equipamentos e Mão de Obra para selecionar aqui (opcional).'
                  : 'Nenhuma função adicionada (opcional).'}
              </p>
            ) : (
              <div className="space-y-2">
                {laborRows.map((row) => {
                  const computed = laborCostByRowId.get(row.id);
                  return (
                    <div
                      key={row.id}
                      className="grid grid-cols-12 items-center gap-2 rounded-xl border border-border bg-black/30 p-2.5"
                    >
                      <div className="col-span-12 sm:col-span-6">
                        <Select
                          value={row.labor_role_id}
                          onChange={(e) =>
                            setLaborRows((prev) =>
                              prev.map((r) =>
                                r.id === row.id ? { ...r, labor_role_id: e.target.value } : r
                              )
                            )
                          }
                          aria-label="Função"
                        >
                          {laborRoles.map((role) => (
                            <option key={role.id} value={role.id}>
                              {role.name} ({formatCurrency(getLaborCostPerMinute(role))}/min)
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div className="col-span-7 sm:col-span-3">
                        <div className="relative">
                          <Input
                            inputMode="decimal"
                            value={row.minutes}
                            onChange={(e) =>
                              setLaborRows((prev) =>
                                prev.map((r) => (r.id === row.id ? { ...r, minutes: e.target.value } : r))
                              )
                            }
                            placeholder="Min"
                            className="pr-10"
                          />
                          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-neutral-500">
                            min
                          </span>
                        </div>
                      </div>
                      <div className="col-span-5 flex items-center justify-end gap-1 sm:col-span-3">
                        <span className="tabular-nums text-xs font-bold text-brand-300">
                          {formatCurrency(computed?.totalCost ?? 0)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setLaborRows((prev) => prev.filter((r) => r.id !== row.id))}
                          aria-label="Remover mão de obra"
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-neutral-500 hover:bg-red-500/10 hover:text-red-400"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </StepSection>

          {/* Passo 5: Extras */}
          <StepSection
            step="5"
            title="Custos extras na unidade"
            hint="Se usar carvão avulso por espeto, gelo ou embalagem extra, coloque aqui (pode deixar 0)."
          >
            <div className="grid items-end gap-3 sm:grid-cols-3">
              <FieldGroup label="Carvão / espeto (R$)">
                <Input
                  inputMode="decimal"
                  value={extraCharcoal}
                  onChange={(e) => setExtraCharcoal(e.target.value)}
                  placeholder="0,00"
                  className="h-11"
                />
              </FieldGroup>
              <FieldGroup label="Gelo (R$)">
                <Input
                  inputMode="decimal"
                  value={extraIce}
                  onChange={(e) => setExtraIce(e.target.value)}
                  placeholder="0,00"
                  className="h-11"
                />
              </FieldGroup>
              <FieldGroup label="Embalagem (R$)">
                <Input
                  inputMode="decimal"
                  value={extraPackaging}
                  onChange={(e) => setExtraPackaging(e.target.value)}
                  placeholder="0,00"
                  className="h-11"
                />
              </FieldGroup>
            </div>
          </StepSection>
        </div>

        {/* COLUNA DIREITA: Resumo visual em tempo real + Calculadora "Quanto Cobrar" */}
        <div className="space-y-4 lg:col-span-5">
          <div className="space-y-4 lg:sticky lg:top-0">
            {/* Resumo dos custos */}
            <section className="rounded-2xl border border-border bg-neutral-900 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-300">
                    Cálculo automático
                  </p>
                  <h3 className="mt-0.5 font-serif text-lg font-bold text-ink">
                    Quanto custa fazer 1 unidade
                  </h3>
                </div>
                <Package size={18} className="text-brand-400" />
              </div>

              {/* Barra visual de composição */}
              <div className="mt-3.5">
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-neutral-800">
                  <div className="h-full bg-neutral-400" style={{ width: `${prodPct}%` }} />
                  <div className="h-full bg-brand-400/70" style={{ width: `${overheadPct}%` }} />
                  {breakdown.profit > 0 && (
                    <div className={cn('h-full', statusTone.bar)} style={{ width: `${profitPct}%` }} />
                  )}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-neutral-400">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-neutral-400" />
                    Produção
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-brand-400/70" />
                    Cartão + Contas fixas
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className={cn('h-2 w-2 rounded-full', statusTone.dot)} />
                    Seu lucro
                  </span>
                </div>
              </div>

              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex items-center justify-between gap-2 text-neutral-300">
                  <dt>Custo de insumos</dt>
                  <dd className="tabular-nums font-semibold text-ink">
                    {formatCurrency(breakdown.ingredientsCost)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 text-neutral-300">
                  <dt>Custo de gás / energia / carvão</dt>
                  <dd className="tabular-nums font-semibold text-ink">
                    {formatCurrency(breakdown.energyCharcoalCost)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 text-neutral-300">
                  <dt>Custo de mão de obra</dt>
                  <dd className="tabular-nums font-semibold text-ink">
                    {formatCurrency(breakdown.laborCost)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 text-neutral-300">
                  <dt>Custo de embalagem / copo / CO2</dt>
                  <dd className="tabular-nums font-semibold text-ink">
                    {formatCurrency(breakdown.packagingCupCo2Cost)}
                  </dd>
                </div>

                <div className="my-2 border-t border-dashed border-border pt-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-neutral-400">
                    <dt>Subtotal para produzir</dt>
                    <dd className="tabular-nums font-bold text-neutral-200">
                      {formatCurrency(breakdown.productionCost)}
                    </dd>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-neutral-300">
                  <dt>Taxa do cartão ({formatPercent(breakdown.cardFeePct)})</dt>
                  <dd className="tabular-nums font-semibold text-ink">
                    {formatCurrency(breakdown.cardFeeCost)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 text-neutral-300">
                  <dt>Rateio de custos fixos ({formatPercent(breakdown.fixedCostPct)})</dt>
                  <dd className="tabular-nums font-semibold text-ink">
                    {formatCurrency(breakdown.fixedOverheadCost)}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 rounded-xl border border-brand-400/35 bg-brand-400/10 p-3.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-brand-300">
                    Custo total real / un
                  </span>
                  <span className="font-serif text-2xl font-bold tabular-nums text-white">
                    {formatCurrency(breakdown.realTotalCost)}
                  </span>
                </div>
              </div>
            </section>

            {/* Calculadora "Quanto Cobrar" */}
            <section className="rounded-2xl border border-border bg-neutral-900 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-300">
                    Calculadora
                  </p>
                  <h3 className="mt-0.5 font-serif text-lg font-bold text-ink">Quanto Cobrar?</h3>
                </div>
                <Sparkles size={18} className="text-brand-400" />
              </div>

              <p className="mt-1 text-xs leading-relaxed text-neutral-400">
                Escolha uma das 3 sugestões abaixo ou digite o preço que quiser testar:
              </p>

              {/* 3 cards sugeridos */}
              <div className="mt-3.5 grid gap-2.5 sm:grid-cols-3 lg:grid-cols-1">
                {breakdown.tiers.map((tier) => {
                  const isIdeal = tier.id === 'ideal';
                  const roundedSuggested =
                    tier.suggestedPrice !== null
                      ? Math.ceil(tier.suggestedPrice * 100 - 1e-9) / 100
                      : null;
                  const isCurrentMatch =
                    roundedSuggested !== null &&
                    Math.abs(breakdown.price - roundedSuggested) < 0.01;

                  return (
                    <div
                      key={tier.id}
                      className={cn(
                        'rounded-xl border p-3.5 transition-all',
                        isIdeal
                          ? 'border-brand-400/60 bg-brand-400/10 shadow-[0_0_24px_-12px_rgba(212,175,55,0.45)]'
                          : 'border-border bg-black/35'
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-ink">{tier.label}</span>
                            {isIdeal && (
                              <span className="rounded-md bg-brand-400/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-brand-300">
                                Recomendado
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-neutral-400">
                            Lucro {tier.targetMarginPct}% · {tierSubtitles[tier.id]}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          {tier.viable && tier.suggestedPrice !== null ? (
                            <>
                              <p className="font-serif text-xl font-bold tabular-nums text-white">
                                {formatCurrency(roundedSuggested ?? tier.suggestedPrice)}
                              </p>
                              <p className="text-[11px] font-semibold tabular-nums text-emerald-400">
                                Sobra {formatCurrency(tier.profit ?? 0)}
                              </p>
                            </>
                          ) : (
                            <p className="text-xs font-semibold text-red-400">Inviável</p>
                          )}
                        </div>
                      </div>

                      {tier.viable && tier.suggestedPrice !== null ? (
                        <Button
                          type="button"
                          variant={isIdeal ? 'primary' : 'secondary'}
                          size="sm"
                          fullWidth
                          onClick={() => applyPriceNumber(tier.suggestedPrice!, true)}
                          className="mt-3 normal-case"
                        >
                          {isCurrentMatch ? <Check size={14} /> : null}
                          {isCurrentMatch ? 'Preço selecionado' : 'Usar este preço'}
                        </Button>
                      ) : (
                        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-red-300">
                          <AlertTriangle size={12} />
                          Suas contas fixas + taxa + margem somam 100% ou mais.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Preço manual com botões rápidos + veredito humano */}
              <div className="mt-4 rounded-xl border border-border bg-black/40 p-3.5">
                <FieldGroup label="Ou teste o preço que você quer cobrar (R$)">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => nudgePrice(-0.5)}
                      aria-label="Diminuir 50 centavos"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-elevated text-neutral-300 hover:border-brand-400/50 hover:text-white"
                    >
                      <Minus size={16} />
                    </button>
                    <Input
                      inputMode="decimal"
                      value={currentPrice}
                      onChange={(e) => setCurrentPrice(e.target.value)}
                      placeholder="Ex.: 14,00"
                      className="text-center font-serif text-xl font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => nudgePrice(0.5)}
                      aria-label="Aumentar 50 centavos"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-elevated text-neutral-300 hover:border-brand-400/50 hover:text-white"
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                </FieldGroup>

                <div className={cn('mt-3 rounded-xl border p-3.5', statusTone.border, statusTone.bg)}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-neutral-200">Resultado neste preço</span>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold',
                        statusTone.badge
                      )}
                    >
                      <span className={cn('h-1.5 w-1.5 rounded-full', statusTone.dot)} />
                      {statusTone.label}
                    </span>
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-neutral-400">Sua margem</p>
                      <p className={cn('font-serif text-2xl font-bold tabular-nums', statusTone.text)}>
                        {formatPercent(breakdown.marginPct)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] uppercase tracking-wider text-neutral-400">Sobra por venda</p>
                      <p
                        className={cn(
                          'font-serif text-2xl font-bold tabular-nums',
                          breakdown.profit >= 0 ? 'text-white' : 'text-red-400'
                        )}
                      >
                        {formatCurrency(breakdown.profit)}
                      </p>
                    </div>
                  </div>

                  <p className="mt-2.5 border-t border-white/10 pt-2 text-xs leading-relaxed text-neutral-200">
                    {plainVerdict}
                  </p>
                </div>

                {/* Fórmula expansível para quem quiser conferir a matemática */}
                <button
                  type="button"
                  onClick={() => setShowFormula((v) => !v)}
                  className="mt-2.5 flex w-full items-center justify-between text-[11px] text-neutral-500 hover:text-neutral-300"
                >
                  <span>Como essa conta é feita?</span>
                  <ChevronDown size={14} className={cn('transition-transform', showFormula && 'rotate-180')} />
                </button>
                {showFormula && (
                  <p className="mt-1.5 rounded-lg bg-black/40 p-2.5 text-[11px] leading-relaxed text-neutral-400">
                    Preço sugerido = custo de produção ({formatCurrency(breakdown.productionCost)}) ÷ (1 − margem
                    desejada − {formatPercent(breakdown.cardFeePct)} taxa cartão − {formatPercent(breakdown.fixedCostPct)} contas
                    fixas).
                  </p>
                )}
              </div>
            </section>
          </div>
        </div>
      </form>

      {error && <ModalAlert variant="error">{error}</ModalAlert>}
    </Modal>
  );
}
