'use client';

import { useMemo, useState } from 'react';
import {
  Beer,
  Calculator,
  Check,
  ClipboardList,
  Flame,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import type { CalculationContext, ProductWithPricing } from '@/lib/pricing/calculations';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  type MarginStatus,
  type PricingCategory,
  type PricingEquipment,
  type PricingIngredient,
  type PricingLaborRole,
  type PricingProduct,
} from '@/lib/pricing/types';
import { formatCurrency } from '@/lib/utils/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { ProductPricingModal } from './ProductPricingModal';
import { CATEGORY_BADGE_STYLES, formatPercent, STATUS_STYLES } from './status-helpers';

interface Props {
  userId: string;
  items: ProductWithPricing[];
  ingredients: PricingIngredient[];
  equipments: PricingEquipment[];
  laborRoles: PricingLaborRole[];
  context: CalculationContext;
  externalEditingProductId: string | null;
  onClearExternalEditing: () => void;
  onSaveProduct: (product: PricingProduct) => Promise<void>;
  onQuickApplyPrice: (productId: string, suggestedPrice: number) => Promise<void>;
  onDeleteProduct: (product: PricingProduct) => Promise<void>;
  onOpenTechSheet: (productId: string) => void;
  onGoToIngredients: () => void;
}

function CategoryIcon({ category, className }: { category: PricingCategory; className?: string }) {
  if (category === 'chopp') return <Beer className={className} />;
  if (category === 'espetinho') return <Flame className={className} />;
  return <UtensilsCrossed className={className} />;
}

export function ProductsTab({
  userId,
  items,
  ingredients,
  equipments,
  laborRoles,
  context,
  externalEditingProductId,
  onClearExternalEditing,
  onSaveProduct,
  onQuickApplyPrice,
  onDeleteProduct,
  onOpenTechSheet,
  onGoToIngredients,
}: Props) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | PricingCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | MarginStatus>('all');
  const [editingModal, setEditingModal] = useState<PricingProduct | null | undefined>(undefined);
  const [pendingDelete, setPendingDelete] = useState<PricingProduct | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);

  const activeEditingProduct = useMemo(() => {
    if (editingModal !== undefined) return editingModal;
    if (externalEditingProductId) {
      return items.find((item) => item.product.id === externalEditingProductId)?.product ?? undefined;
    }
    return undefined;
  }, [editingModal, externalEditingProductId, items]);

  const closeModal = () => {
    setEditingModal(undefined);
    if (externalEditingProductId) onClearExternalEditing();
  };

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter(({ product, breakdown }) => {
      if (categoryFilter !== 'all' && product.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && breakdown.status !== statusFilter) return false;
      if (query && !product.name.toLowerCase().includes(query)) return false;
      return true;
    });
  }, [items, search, categoryFilter, statusFilter]);

  const countsByCategory = useMemo(() => {
    const map: Record<string, number> = { all: items.length };
    for (const cat of CATEGORY_ORDER) {
      map[cat] = items.filter((item) => item.product.category === cat).length;
    }
    return map;
  }, [items]);

  const countsByStatus = useMemo(
    () => ({
      green: items.filter((i) => i.breakdown.status === 'green').length,
      yellow: items.filter((i) => i.breakdown.status === 'yellow').length,
      red: items.filter((i) => i.breakdown.status === 'red').length,
    }),
    [items]
  );

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await onDeleteProduct(pendingDelete);
      if (activeEditingProduct?.id === pendingDelete.id) closeModal();
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleApplySuggestion = async (productId: string, price: number) => {
    setApplyingId(productId);
    try {
      await onQuickApplyPrice(productId, price);
    } finally {
      setApplyingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {items.length > 0 && (
        <>
          {/* Barra superior: busca + Novo produto */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar chopp, espetinho ou porção..."
                className="pl-10"
              />
            </div>
            <Button
              variant="primary"
              size="md"
              onClick={() => setEditingModal(null)}
              className="w-full normal-case sm:w-auto"
            >
              <Plus size={16} />
              Novo produto
            </Button>
          </div>

          {/* Filtros de categoria + Legenda clicável de cores (semáforo) */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={cn(
                  'shrink-0 rounded-xl border px-3.5 py-2 text-xs font-bold transition-all',
                  categoryFilter === 'all'
                    ? 'border-brand-400 bg-brand-400/15 text-brand-300'
                    : 'border-border bg-surface-elevated text-neutral-400 hover:border-brand-400/40 hover:text-ink'
                )}
              >
                Todos ({countsByCategory.all})
              </button>
              {CATEGORY_ORDER.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-all',
                    categoryFilter === cat
                      ? 'border-brand-400 bg-brand-400/15 text-brand-300'
                      : 'border-border bg-surface-elevated text-neutral-400 hover:border-brand-400/40 hover:text-ink'
                  )}
                >
                  <CategoryIcon category={cat} className="h-3.5 w-3.5" />
                  {CATEGORY_LABELS[cat]} ({countsByCategory[cat]})
                </button>
              ))}
            </div>

            {/* Legenda semáforo clicável */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="mr-1 text-neutral-500">Saúde:</span>
              {(['green', 'yellow', 'red'] as MarginStatus[]).map((st) => {
                const tone = STATUS_STYLES[st];
                const active = statusFilter === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter((prev) => (prev === st ? 'all' : st))}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold transition-all',
                      active
                        ? tone.badge
                        : 'border-border bg-surface-elevated text-neutral-400 hover:text-ink'
                    )}
                  >
                    <span className={cn('h-2 w-2 rounded-full', tone.dot)} />
                    {tone.label} ({countsByStatus[st]})
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* Grid de Cards de Produtos */}
      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-surface-elevated px-6 py-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-400/15 text-brand-300">
            <Calculator size={22} />
          </div>
          <h3 className="mt-4 font-serif text-xl font-bold text-ink">Nenhum produto cadastrado ainda</h3>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-neutral-400">
            {ingredients.length === 0
              ? 'Comece cadastrando os insumos que você compra (carne, barril de chopp, batata, copos...) ou já crie seu primeiro produto.'
              : 'Agora monte seu primeiro chopp, espetinho, petisco ou porção para descobrir o custo real e o preço ideal.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            {ingredients.length === 0 && (
              <Button variant="outline" size="md" onClick={onGoToIngredients} className="normal-case">
                1. Cadastrar insumos
              </Button>
            )}
            <Button variant="primary" size="md" onClick={() => setEditingModal(null)} className="normal-case">
              <Plus size={16} />
              Cadastrar primeiro produto
            </Button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-surface-elevated p-10 text-center">
          <p className="text-sm font-semibold text-neutral-300">Nenhum produto encontrado nesse filtro.</p>
          <p className="mt-1 text-xs text-neutral-500">
            Limpe os filtros ou cadastre um novo chopp, espetinho, petisco ou porção.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {(categoryFilter !== 'all' || statusFilter !== 'all' || search) && (
              <Button
                variant="secondary"
                size="md"
                onClick={() => {
                  setCategoryFilter('all');
                  setStatusFilter('all');
                  setSearch('');
                }}
                className="normal-case"
              >
                Mostrar todos
              </Button>
            )}
            <Button
              variant="primary"
              size="md"
              onClick={() => setEditingModal(null)}
              className="normal-case"
            >
              <Plus size={16} />
              Cadastrar produto
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map(({ product, breakdown }) => {
            const status = STATUS_STYLES[breakdown.status];
            const idealTier = breakdown.tiers.find((t) => t.id === 'ideal');

            // Proporções visuais da barra "para onde vai cada real"
            const safePrice = breakdown.price > 0 ? breakdown.price : Math.max(breakdown.realTotalCost, 1);
            const prodPct = Math.min(100, Math.max(0, (breakdown.productionCost / safePrice) * 100));
            const overheadPct = Math.min(
              100 - prodPct,
              Math.max(0, ((breakdown.cardFeeCost + breakdown.fixedOverheadCost) / safePrice) * 100)
            );
            const profitPct = Math.max(0, 100 - prodPct - overheadPct);

            return (
              <article
                key={product.id}
                className={cn(
                  'group flex flex-col justify-between rounded-2xl border bg-surface-elevated p-4 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-400/50 hover:shadow-glow sm:p-5',
                  breakdown.status === 'red'
                    ? 'border-red-500/40'
                    : breakdown.status === 'yellow'
                      ? 'border-amber-500/30'
                      : 'border-border'
                )}
              >
                <div>
                  {/* Topo: Categoria + Semáforo claro */}
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider',
                        CATEGORY_BADGE_STYLES[product.category]
                      )}
                    >
                      <CategoryIcon category={product.category} className="h-3 w-3" />
                      {CATEGORY_LABELS[product.category]}
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold',
                        status.badge
                      )}
                    >
                      <span className={cn('h-2 w-2 rounded-full', status.dot)} />
                      {status.label}
                    </span>
                  </div>

                  {/* Nome e resumo simples */}
                  <h3 className="mt-3 font-serif text-xl font-bold leading-snug text-ink">
                    {product.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-neutral-400">
                    {product.category === 'chopp' && product.chopp_volume_ml
                      ? `${product.chopp_volume_ml}ml · com ${formatPercent(product.foam_loss_pct, 0)} de espuma`
                      : product.category === 'espetinho' && product.meat_weight_g
                        ? `${product.meat_weight_g}g de carne${product.side_weight_g ? ` + ${product.side_weight_g}g acomp.` : ''}`
                        : product.portion_weight_g
                          ? `${product.portion_weight_g}g${product.serves_people ? ` · serve ${product.serves_people} pessoas` : ''}`
                          : `${product.ingredients.length} ingrediente${product.ingredients.length === 1 ? '' : 's'}`}
                  </p>

                  {/* 2 números grandes fáceis de ler: Preço vs Lucro */}
                  <div className="mt-4 grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl border border-border bg-black/35 p-3">
                      <p className="text-[11px] font-semibold text-neutral-400">Você vende por</p>
                      <p className="mt-1 font-serif text-xl font-bold tabular-nums text-white">
                        {formatCurrency(breakdown.price)}
                      </p>
                      <p className="mt-0.5 text-[11px] tabular-nums text-neutral-500">
                        Custo total: {formatCurrency(breakdown.realTotalCost)}
                      </p>
                    </div>

                    <div className={cn('rounded-xl border p-3', status.border, status.bg)}>
                      <p className="text-[11px] font-semibold text-neutral-300">Sobra de lucro</p>
                      <p className={cn('mt-1 font-serif text-xl font-bold tabular-nums', status.text)}>
                        {formatCurrency(breakdown.profit)}
                      </p>
                      <p className={cn('mt-0.5 text-[11px] font-bold tabular-nums', status.text)}>
                        Margem de {formatPercent(breakdown.marginPct)}
                      </p>
                    </div>
                  </div>

                  {/* Barra visual: para onde vai o valor pago pelo cliente */}
                  <div className="mt-3.5">
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-neutral-800">
                      <div
                        className="h-full bg-neutral-500"
                        style={{ width: `${prodPct}%` }}
                        title={`Custo de produção: ${formatCurrency(breakdown.productionCost)}`}
                      />
                      <div
                        className="h-full bg-brand-400/60"
                        style={{ width: `${overheadPct}%` }}
                        title={`Cartão + Contas fixas: ${formatCurrency(breakdown.cardFeeCost + breakdown.fixedOverheadCost)}`}
                      />
                      {breakdown.profit > 0 && (
                        <div
                          className={cn('h-full', status.bar)}
                          style={{ width: `${profitPct}%` }}
                          title={`Seu lucro: ${formatCurrency(breakdown.profit)}`}
                        />
                      )}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-neutral-500">
                      <span>Fazer: {formatCurrency(breakdown.productionCost)}</span>
                      <span>
                        Fixos+Taxa: {formatCurrency(breakdown.cardFeeCost + breakdown.fixedOverheadCost)}
                      </span>
                    </div>
                  </div>

                  {/* Sugestão rápida de 1 clique quando está abaixo da meta */}
                  {breakdown.isBelowGoal && idealTier?.viable && idealTier.suggestedPrice !== null && (
                    <div className="mt-3.5 flex items-center justify-between gap-2 rounded-xl border border-brand-400/35 bg-brand-400/10 px-3 py-2">
                      <div className="min-w-0 text-[11px]">
                        <p className="flex items-center gap-1 font-bold text-brand-300">
                          <Sparkles size={12} />
                          Preço ideal (25%)
                        </p>
                        <p className="tabular-nums font-semibold text-white">
                          {formatCurrency(Math.ceil(idealTier.suggestedPrice * 100 - 1e-9) / 100)}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={applyingId === product.id}
                        onClick={() => void handleApplySuggestion(product.id, idealTier.suggestedPrice!)}
                        className="shrink-0 normal-case"
                      >
                        <Check size={13} />
                        {applyingId === product.id ? 'Aplicando...' : 'Usar'}
                      </Button>
                    </div>
                  )}
                </div>

                {/* Ações claras com texto */}
                <div className="mt-4 flex items-center gap-2 border-t border-border pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEditingModal(product)}
                    className="flex-1 normal-case"
                  >
                    <Calculator size={14} />
                    Editar / Calcular
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => onOpenTechSheet(product.id)}
                    className="normal-case"
                  >
                    <ClipboardList size={14} />
                    Ficha
                  </Button>
                  <button
                    type="button"
                    title="Excluir produto"
                    aria-label="Excluir produto"
                    onClick={() => setPendingDelete(product)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border text-red-400 transition-colors hover:border-red-500/40 hover:bg-red-500/10"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {activeEditingProduct !== undefined && (
        <ProductPricingModal
          userId={userId}
          product={activeEditingProduct}
          ingredients={ingredients}
          equipments={equipments}
          laborRoles={laborRoles}
          context={context}
          onClose={closeModal}
          onSave={onSaveProduct}
          onDelete={(prod) => setPendingDelete(prod)}
        />
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Excluir produto"
        description={
          pendingDelete
            ? `Tem certeza que deseja excluir "${pendingDelete.name}" da precificação?`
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
