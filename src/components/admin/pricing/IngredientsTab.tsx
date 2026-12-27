'use client';

import { FormEvent, useMemo, useState } from 'react';
import { Beer, Check, Info, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  getIngredientBaseUnitCost,
  getIngredientUnitCostDisplayLabel,
  getKegRealCostPerLiter,
  getKegSellableLiters,
} from '@/lib/pricing/calculations';
import {
  COST_GROUP_LABELS,
  UNIT_LABELS,
  type IngredientCostGroup,
  type IngredientUnit,
  type PricingIngredient,
  type PricingProduct,
} from '@/lib/pricing/types';
import { formatCurrency, parseDecimal } from '@/lib/utils/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FieldGroup, Input, Select } from '@/components/ui/input';
import { Modal, ModalAlert, ModalFooter, ModalSection } from '@/components/ui/modal';
import { Panel } from '@/components/ui/page-layout';
import { formatDecimalInput, formatNumberBR, formatPercent, makeClientId } from './status-helpers';

interface Props {
  userId: string;
  ingredients: PricingIngredient[];
  products: PricingProduct[];
  defaultFoamLossPct: number;
  onSaveIngredient: (ingredient: PricingIngredient) => Promise<void>;
  onDeleteIngredient: (ingredient: PricingIngredient) => Promise<void>;
}

const UNITS: IngredientUnit[] = ['kg', 'g', 'L', 'ml', 'un', 'barril'];

function formatUnitCost(value: number): string {
  if (value > 0 && value < 0.01) {
    return value.toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      minimumFractionDigits: 4,
      maximumFractionDigits: 4,
    });
  }
  return formatCurrency(value);
}

export function IngredientsTab({
  userId,
  ingredients,
  products,
  defaultFoamLossPct,
  onSaveIngredient,
  onDeleteIngredient,
}: Props) {
  const [search, setSearch] = useState('');
  const [unitFilter, setUnitFilter] = useState<'all' | IngredientUnit>('all');
  const [editing, setEditing] = useState<PricingIngredient | null | undefined>(undefined);
  const [pendingDelete, setPendingDelete] = useState<PricingIngredient | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Edição rápida de preço direto na linha (sem abrir modal!)
  const [quickPriceId, setQuickPriceId] = useState<string | null>(null);
  const [quickPriceValue, setQuickPriceValue] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);

  const [name, setName] = useState('');
  const [unit, setUnit] = useState<IngredientUnit>('kg');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [purchaseQuantity, setPurchaseQuantity] = useState('1');
  const [costGroup, setCostGroup] = useState<IngredientCostGroup>('ingredient');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const usageCountByIngredient = useMemo(() => {
    const map = new Map<string, number>();
    for (const product of products) {
      const seen = new Set<string>();
      for (const line of product.ingredients) {
        if (seen.has(line.ingredient_id)) continue;
        seen.add(line.ingredient_id);
        map.set(line.ingredient_id, (map.get(line.ingredient_id) ?? 0) + 1);
      }
    }
    return map;
  }, [products]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return ingredients.filter((item) => {
      if (unitFilter !== 'all' && item.unit !== unitFilter) return false;
      if (query && !item.name.toLowerCase().includes(query)) return false;
      return true;
    });
  }, [ingredients, search, unitFilter]);

  const startQuickPrice = (item: PricingIngredient) => {
    setQuickPriceId(item.id);
    setQuickPriceValue(formatDecimalInput(item.purchase_price));
  };

  const quickParsed = parseDecimal(quickPriceValue);
  const quickValid = Number.isFinite(quickParsed) && quickParsed >= 0;

  const commitQuickPrice = async (item: PricingIngredient) => {
    if (!quickValid) return;
    setQuickSaving(true);
    try {
      await onSaveIngredient({ ...item, purchase_price: quickParsed });
      setQuickPriceId(null);
    } finally {
      setQuickSaving(false);
    }
  };

  const openModal = (ingredient?: PricingIngredient) => {
    setError(null);
    setEditing(ingredient ?? null);
    if (ingredient) {
      setName(ingredient.name);
      setUnit(ingredient.unit);
      setPurchasePrice(formatDecimalInput(ingredient.purchase_price));
      setPurchaseQuantity(
        formatDecimalInput(
          ingredient.unit === 'barril'
            ? ingredient.keg_liters ?? ingredient.purchase_quantity
            : ingredient.purchase_quantity
        )
      );
      setCostGroup(ingredient.cost_group);
    } else {
      setName('');
      setUnit('kg');
      setPurchasePrice('');
      setPurchaseQuantity('1');
      setCostGroup('ingredient');
    }
  };

  const handleUnitChange = (nextUnit: IngredientUnit) => {
    setUnit(nextUnit);
    if (nextUnit === 'barril' && (!purchaseQuantity || parseDecimal(purchaseQuantity) <= 1)) {
      setPurchaseQuantity('50');
      setCostGroup('ingredient');
    }
  };

  const parsedPrice = parseDecimal(purchasePrice);
  const parsedQty = parseDecimal(purchaseQuantity);
  const previewIngredient: PricingIngredient = {
    id: editing?.id ?? 'preview',
    user_id: userId,
    name: name.trim() || 'Insumo',
    unit,
    purchase_price: Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : 0,
    purchase_quantity: Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 1,
    keg_liters: unit === 'barril' ? (Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 50) : null,
    cost_group: costGroup,
  };
  const previewBaseCost = getIngredientBaseUnitCost(previewIngredient);
  const previewKegRealCost = unit === 'barril' ? getKegRealCostPerLiter(previewIngredient, defaultFoamLossPct) : 0;
  const previewKegSellable =
    unit === 'barril' ? getKegSellableLiters(previewIngredient.keg_liters ?? 0, defaultFoamLossPct) : 0;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Digite o nome do insumo.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError('Digite um preço de compra válido.');
      return;
    }
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setError(unit === 'barril' ? 'Informe quantos litros tem o barril.' : 'Informe a quantidade comprada (maior que 0).');
      return;
    }

    setSaving(true);
    try {
      const payload: PricingIngredient = {
        id: editing?.id ?? makeClientId(),
        user_id: editing?.user_id ?? userId,
        name: name.trim(),
        unit,
        purchase_price: parsedPrice,
        purchase_quantity: parsedQty,
        keg_liters: unit === 'barril' ? parsedQty : null,
        cost_group: costGroup,
      };
      await onSaveIngredient(payload);
      setEditing(undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar o insumo.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await onDeleteIngredient(pendingDelete);
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Dica amigável */}
      <div className="flex items-start gap-3 rounded-2xl border border-brand-400/25 bg-brand-400/5 px-4 py-3 text-xs leading-relaxed text-neutral-300">
        <Info size={16} className="mt-0.5 shrink-0 text-brand-300" />
        <div>
          <strong className="text-brand-300">Subiu o preço no fornecedor?</strong> Clique direto no valor
          de compra de qualquer item para atualizar na hora — todos os produtos que usam esse insumo são
          recalculados sozinhos. Para <strong>barris de chopp</strong>, o custo já desconta a perda de
          espuma ({formatPercent(defaultFoamLossPct, 0)} padrão).
        </div>
      </div>

      {/* Controles superiores */}
      {ingredients.length > 0 && (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar carne, barril, batata, copo..."
                className="pl-10"
              />
            </div>
            <Button
              variant="primary"
              size="md"
              onClick={() => openModal()}
              className="w-full normal-case sm:w-auto"
            >
              <Plus size={16} />
              Novo Insumo
            </Button>
          </div>

          {/* Filtro rápido por unidade */}
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
            <button
              type="button"
              onClick={() => setUnitFilter('all')}
              className={cn(
                'shrink-0 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors',
                unitFilter === 'all'
                  ? 'border-brand-400 bg-brand-400/15 text-brand-300'
                  : 'border-border bg-surface-elevated text-neutral-400 hover:text-ink'
              )}
            >
              Todos ({ingredients.length})
            </button>
            {UNITS.map((u) => {
              const count = ingredients.filter((i) => i.unit === u).length;
              return (
                <button
                  key={u}
                  type="button"
                  onClick={() => setUnitFilter(u)}
                  className={cn(
                    'shrink-0 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors',
                    unitFilter === u
                      ? 'border-brand-400 bg-brand-400/15 text-brand-300'
                      : 'border-border bg-surface-elevated text-neutral-400 hover:text-ink'
                  )}
                >
                  {u === 'barril' ? 'Barril Chopp' : UNIT_LABELS[u]} ({count})
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Tabela desktop / Cards mobile */}
      <Panel noPadding>
        {ingredients.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="font-serif text-lg font-bold text-ink">Nenhum insumo cadastrado</p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-neutral-400">
              Cadastre os itens que você compra no fornecedor (ex.: Barril de Chopp 50L, Carne bovina,
              Batata, Copo descartável, Carvão, Gás CO2) para usar nas receitas dos produtos.
            </p>
            <Button variant="primary" size="md" onClick={() => openModal()} className="mt-4 normal-case">
              <Plus size={16} />
              Cadastrar primeiro insumo
            </Button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-neutral-500">Nenhum insumo encontrado.</div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-black/40 text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-500">
                    <th className="px-5 py-3.5">Insumo</th>
                    <th className="px-4 py-3.5">Unidade</th>
                    <th className="px-4 py-3.5 text-right">Preço pago (clique p/ mudar)</th>
                    <th className="px-4 py-3.5 text-right">Qtd. comprada</th>
                    <th className="px-4 py-3.5 text-right">Custo calculado</th>
                    <th className="px-5 py-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((item) => {
                    const baseCost = getIngredientBaseUnitCost(item);
                    const costLabel = getIngredientUnitCostDisplayLabel(item);
                    const isKeg = item.unit === 'barril';
                    const kegReal = isKeg ? getKegRealCostPerLiter(item, defaultFoamLossPct) : 0;
                    const usedBy = usageCountByIngredient.get(item.id) ?? 0;
                    const isQuickEditing = quickPriceId === item.id;

                    return (
                      <tr key={item.id} className="transition-colors hover:bg-white/[0.02]">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2.5">
                            {isKeg && (
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300">
                                <Beer size={14} />
                              </span>
                            )}
                            <div>
                              <p className="font-semibold text-ink">{item.name}</p>
                              <p className="text-[11px] text-neutral-500">
                                {usedBy > 0
                                  ? `Usado em ${usedBy} produto${usedBy === 1 ? '' : 's'}`
                                  : COST_GROUP_LABELS[item.cost_group]}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={cn(
                              'inline-flex rounded-lg border px-2 py-0.5 text-xs font-bold',
                              isKeg
                                ? 'border-amber-400/35 bg-amber-400/10 text-amber-300'
                                : 'border-border bg-black/30 text-neutral-300'
                            )}
                          >
                            {UNIT_LABELS[item.unit]}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          {isQuickEditing ? (
                            <div className="inline-flex items-center justify-end gap-1">
                              <Input
                                inputMode="decimal"
                                value={quickPriceValue}
                                onChange={(e) => setQuickPriceValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') void commitQuickPrice(item);
                                  if (e.key === 'Escape') setQuickPriceId(null);
                                }}
                                className="h-8 w-24 px-2 py-1 text-right text-xs font-bold"
                                autoFocus
                              />
                              <button
                                type="button"
                                disabled={quickSaving || !quickValid}
                                onClick={() => void commitQuickPrice(item)}
                                title="Salvar novo preço"
                                className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500 text-neutral-950 hover:bg-brand-400 disabled:opacity-40"
                              >
                                <Check size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setQuickPriceId(null)}
                                title="Cancelar"
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:bg-white/10"
                              >
                                <X size={14} />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => startQuickPrice(item)}
                              title="Clique para atualizar o preço rapidamente"
                              className="inline-flex items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1 tabular-nums font-semibold text-neutral-200 transition-colors hover:border-brand-400/40 hover:bg-brand-400/10 hover:text-brand-300"
                            >
                              {formatCurrency(item.purchase_price)}
                              <Pencil size={11} className="opacity-60" />
                            </button>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-neutral-300">
                          {isKeg
                            ? `${formatNumberBR(item.keg_liters ?? item.purchase_quantity)} L`
                            : `${formatNumberBR(item.purchase_quantity)} ${item.unit}`}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums">
                          <p className="font-bold text-brand-300">
                            {formatUnitCost(baseCost)} / {costLabel}
                          </p>
                          {isKeg && (
                            <p className="text-[11px] text-amber-300/90">
                              {formatCurrency(kegReal)} / L real ({formatPercent(defaultFoamLossPct, 0)} espuma)
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openModal(item)}
                              title="Editar todos os dados"
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:bg-brand-400/10 hover:text-brand-300"
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDelete(item)}
                              title="Excluir insumo"
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-red-400 hover:bg-red-500/10"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile cards com edição rápida de preço */}
            <div className="divide-y divide-border md:hidden">
              {filtered.map((item) => {
                const baseCost = getIngredientBaseUnitCost(item);
                const costLabel = getIngredientUnitCostDisplayLabel(item);
                const isKeg = item.unit === 'barril';
                const kegReal = isKeg ? getKegRealCostPerLiter(item, defaultFoamLossPct) : 0;
                const usedBy = usageCountByIngredient.get(item.id) ?? 0;
                const isQuickEditing = quickPriceId === item.id;

                return (
                  <div key={item.id} className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate font-semibold text-ink">{item.name}</p>
                          <span
                            className={cn(
                              'shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-bold',
                              isKeg
                                ? 'border-amber-400/35 bg-amber-400/10 text-amber-300'
                                : 'border-border bg-black/30 text-neutral-400'
                            )}
                          >
                            {UNIT_LABELS[item.unit]}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-neutral-400">
                          Pago: <strong className="text-neutral-200">{formatCurrency(item.purchase_price)}</strong> por{' '}
                          {isKeg
                            ? `${formatNumberBR(item.keg_liters ?? item.purchase_quantity)} L`
                            : `${formatNumberBR(item.purchase_quantity)} ${item.unit}`}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openModal(item)}
                          aria-label="Editar insumo"
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-400 hover:bg-brand-400/10 hover:text-brand-300"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(item)}
                          aria-label="Excluir insumo"
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-red-400 hover:bg-red-500/10"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>

                    {isQuickEditing ? (
                      <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-brand-400/40 bg-black/40 p-2.5">
                        <span className="shrink-0 text-xs text-neutral-400">Novo preço R$</span>
                        <Input
                          inputMode="decimal"
                          value={quickPriceValue}
                          onChange={(e) => setQuickPriceValue(e.target.value)}
                          className="h-9 min-w-0 flex-1 text-right font-bold"
                          autoFocus
                        />
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={quickSaving || !quickValid}
                          onClick={() => void commitQuickPrice(item)}
                          className="normal-case"
                        >
                          OK
                        </Button>
                        <button
                          type="button"
                          onClick={() => setQuickPriceId(null)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    ) : (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-black/30 px-3 py-2 text-xs">
                        <button
                          type="button"
                          onClick={() => startQuickPrice(item)}
                          className="inline-flex items-center gap-1 font-semibold text-brand-300 underline-offset-2 hover:underline"
                        >
                          <Pencil size={11} />
                          Mudar preço
                        </button>
                        <div className="text-right tabular-nums">
                          <span className="font-bold text-white">
                            {formatUnitCost(baseCost)} / {costLabel}
                          </span>
                          {isKeg && (
                            <p className="text-[11px] text-amber-300">
                              {formatCurrency(kegReal)} / L real ({formatPercent(defaultFoamLossPct, 0)} espuma)
                            </p>
                          )}
                          {usedBy > 0 && (
                            <p className="text-[10px] text-neutral-500">
                              Em {usedBy} produto{usedBy === 1 ? '' : 's'}
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Panel>

      {/* Modal Criar / Editar Insumo */}
      {editing !== undefined && (
        <Modal
          onClose={() => setEditing(undefined)}
          title={editing ? `Editar: ${editing.name}` : 'Novo Insumo'}
          subtitle="Insumos"
          description="Coloque quanto você paga na compra — o sistema calcula o valor por grama, ml ou litro sozinho."
          size="lg"
          footer={
            <ModalFooter>
              <Button variant="secondary" size="md" onClick={() => setEditing(undefined)} className="normal-case">
                Cancelar
              </Button>
              <Button
                type="submit"
                form="pricing-ingredient-form"
                variant="primary"
                size="md"
                disabled={saving}
                className="normal-case"
              >
                {saving ? 'Salvando...' : 'Salvar insumo'}
              </Button>
            </ModalFooter>
          }
        >
          <form id="pricing-ingredient-form" onSubmit={handleSubmit} className="space-y-4">
            <ModalSection>
              <div className="space-y-4">
                <FieldGroup label="Nome do insumo">
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex.: Barril de Chopp 50L, Carne bovina, Copo 300ml"
                    required
                  />
                </FieldGroup>

                {/* Botões visuais de unidade */}
                <div>
                  <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-400">
                    Como você compra esse item?
                  </p>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {UNITS.map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => handleUnitChange(u)}
                        className={cn(
                          'rounded-xl border px-2.5 py-2 text-xs font-bold transition-all',
                          unit === u
                            ? 'border-brand-400 bg-brand-400/15 text-brand-300'
                            : 'border-border bg-black/30 text-neutral-400 hover:text-ink'
                        )}
                      >
                        {u === 'barril' ? 'Barril' : UNIT_LABELS[u]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid items-end gap-3 sm:grid-cols-2">
                  <FieldGroup label={unit === 'barril' ? 'Preço do barril (R$)' : 'Preço de compra (R$)'}>
                    <Input
                      inputMode="decimal"
                      value={purchasePrice}
                      onChange={(e) => setPurchasePrice(e.target.value)}
                      placeholder={unit === 'barril' ? 'Ex.: 650,00' : 'Ex.: 32,00'}
                      className="h-11"
                      required
                    />
                  </FieldGroup>

                  <FieldGroup label={unit === 'barril' ? 'Litros do barril (L)' : `Quantidade comprada (${unit})`}>
                    <Input
                      inputMode="decimal"
                      value={purchaseQuantity}
                      onChange={(e) => setPurchaseQuantity(e.target.value)}
                      placeholder={unit === 'barril' ? 'Ex.: 50 ou 30' : 'Ex.: 1 ou 100'}
                      className="h-11"
                      required
                    />
                  </FieldGroup>
                </div>

                <FieldGroup label="Onde esse custo entra no resumo">
                  <Select
                    value={costGroup}
                    onChange={(e) => setCostGroup(e.target.value as IngredientCostGroup)}
                    className="h-11"
                  >
                    <option value="ingredient">{COST_GROUP_LABELS.ingredient}</option>
                    <option value="packaging">{COST_GROUP_LABELS.packaging}</option>
                    <option value="fuel">{COST_GROUP_LABELS.fuel}</option>
                  </Select>
                </FieldGroup>
              </div>

              {/* Preview calculado em tempo real */}
              <div
                className={cn(
                  'mt-4 rounded-xl border p-3.5',
                  unit === 'barril'
                    ? 'border-amber-400/35 bg-amber-400/10'
                    : 'border-brand-400/30 bg-brand-400/10'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-neutral-200">
                    {unit === 'barril' ? 'Custo por litro (sem perda)' : `Custo calculado por 1 ${unit}`}
                  </span>
                  <span className="font-serif text-xl font-bold tabular-nums text-white">
                    {formatUnitCost(previewBaseCost)} / {unit === 'barril' ? 'L' : unit}
                  </span>
                </div>

                {unit === 'barril' && (
                  <div className="mt-2.5 space-y-1 border-t border-amber-400/20 pt-2.5 text-xs text-amber-100">
                    <div className="flex justify-between">
                      <span>Litros que realmente viram venda ({formatPercent(defaultFoamLossPct, 0)} espuma):</span>
                      <strong className="tabular-nums">{formatNumberBR(previewKegSellable)} L</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Custo real do litro no copo:</span>
                      <strong className="tabular-nums text-amber-300">
                        {formatCurrency(previewKegRealCost)} / L
                      </strong>
                    </div>
                    <div className="flex justify-between text-[11px] text-amber-200/80">
                      <span>Custo só do chopp:</span>
                      <span className="tabular-nums">
                        300ml = {formatCurrency(previewKegRealCost * 0.3)} · 500ml = {formatCurrency(previewKegRealCost * 0.5)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </ModalSection>

            {error && <ModalAlert variant="error">{error}</ModalAlert>}
          </form>
        </Modal>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Excluir insumo"
        description={
          pendingDelete
            ? (usageCountByIngredient.get(pendingDelete.id) ?? 0) > 0
              ? `"${pendingDelete.name}" está em uso em ${usageCountByIngredient.get(pendingDelete.id)} produto(s). Ao excluir, ele será removido das receitas e os custos serão recalculados.`
              : `Excluir "${pendingDelete.name}" da lista de insumos?`
            : ''
        }
        confirmLabel="Excluir"
        confirming={deleting}
        destructive
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
