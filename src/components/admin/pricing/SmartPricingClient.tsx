'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  ClipboardList,
  Database,
  HelpCircle,
  Package,
  ShoppingBag,
  Wrench,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  buildCalculationContext,
  calculateProductPricing,
  type ProductWithPricing,
} from '@/lib/pricing/calculations';
import {
  deleteEquipmentDb,
  deleteFixedCostDb,
  deleteIngredientDb,
  deleteLaborRoleDb,
  deleteProductDb,
  persistEquipment,
  persistFixedCost,
  persistIngredient,
  persistLaborRole,
  persistProduct,
  persistSettings,
} from '@/lib/pricing/repository';
import type {
  PricingEquipment,
  PricingFixedCost,
  PricingIngredient,
  PricingLaborRole,
  PricingProduct,
  PricingSettings,
  SmartPricingDataset,
} from '@/lib/pricing/types';
import { formatCurrency } from '@/lib/utils/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { FloatingToast, useFloatingToast } from '@/components/ui/floating-toast';
import { Alert, PageContainer, PageHeader } from '@/components/ui/page-layout';
import { IngredientsTab } from './IngredientsTab';
import { OverviewTab } from './OverviewTab';
import { ProductsTab } from './ProductsTab';
import { ResourcesTab } from './ResourcesTab';
import { TechSheetTab } from './TechSheetTab';

type TabId = 'overview' | 'ingredients' | 'resources' | 'products' | 'techsheet';

const TABS: { id: TabId; label: string; shortLabel: string; icon: typeof BarChart3 }[] = [
  { id: 'overview', label: 'Visão Geral', shortLabel: 'Visão Geral', icon: BarChart3 },
  { id: 'ingredients', label: 'Insumos', shortLabel: 'Insumos', icon: Package },
  {
    id: 'resources',
    label: 'Equipamentos e Mão de Obra',
    shortLabel: 'Custos e Equipe',
    icon: Wrench,
  },
  { id: 'products', label: 'Produtos', shortLabel: 'Produtos', icon: ShoppingBag },
  { id: 'techsheet', label: 'Ficha Técnica', shortLabel: 'Ficha Técnica', icon: ClipboardList },
];

interface Props {
  userId: string;
  storeName: string;
  initialDataset: SmartPricingDataset;
  persistenceMode: 'supabase' | 'local';
  migrationMissing: boolean;
  initialError: string | null;
}

function localStorageKey(userId: string): string {
  return `kabanas_smart_pricing_v1_${userId}`;
}

const GUIDE_DISMISSED_KEY = 'kabanas_pricing_guide_hidden';

export function SmartPricingClient({
  userId,
  storeName,
  initialDataset,
  persistenceMode,
  migrationMissing,
  initialError,
}: Props) {
  const { toast, showToast, clearToast } = useFloatingToast();
  const [activeTab, setActiveTab] = useState<TabId>('products');
  const [dataset, setDataset] = useState<SmartPricingDataset>(initialDataset);
  const [selectedTechProductId, setSelectedTechProductId] = useState<string | null>(
    initialDataset.products[0]?.id ?? null
  );
  const [externalEditingProductId, setExternalEditingProductId] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(false);

  // Mostra o guia rápido de 3 passos na primeira visita (pode abrir/fechar quando quiser)
  useEffect(() => {
    try {
      const hidden = window.localStorage.getItem(GUIDE_DISMISSED_KEY);
      if (!hidden) setShowGuide(true);
    } catch {
      setShowGuide(true);
    }
  }, []);

  const toggleGuide = (visible: boolean) => {
    setShowGuide(visible);
    try {
      if (visible) window.localStorage.removeItem(GUIDE_DISMISSED_KEY);
      else window.localStorage.setItem(GUIDE_DISMISSED_KEY, '1');
    } catch {
      // ignora
    }
  };

  // Carrega dados locais do usuário quando a migração SQL ainda não foi executada no Supabase
  useEffect(() => {
    if (persistenceMode !== 'local') return;
    try {
      const raw = window.localStorage.getItem(localStorageKey(userId));
      if (!raw) {
        window.localStorage.setItem(localStorageKey(userId), JSON.stringify(initialDataset));
        return;
      }
      const parsed = JSON.parse(raw) as SmartPricingDataset;
      if (parsed && parsed.settings && Array.isArray(parsed.products)) {
        setDataset(parsed);
        if (parsed.products[0]?.id) setSelectedTechProductId(parsed.products[0].id);
      }
    } catch {
      // ignora erro de leitura do localStorage
    }
  }, [persistenceMode, userId, initialDataset]);

  const syncLocal = (next: SmartPricingDataset) => {
    if (persistenceMode !== 'local') return;
    try {
      window.localStorage.setItem(localStorageKey(userId), JSON.stringify(next));
    } catch {
      // ignora quota excedida
    }
  };

  const context = useMemo(
    () =>
      buildCalculationContext(
        dataset.ingredients,
        dataset.equipments,
        dataset.laborRoles,
        dataset.fixedCosts,
        dataset.settings
      ),
    [dataset]
  );

  const productsWithPricing: ProductWithPricing[] = useMemo(
    () =>
      dataset.products.map((product) => ({
        product,
        breakdown: calculateProductPricing(product, context),
      })),
    [dataset.products, context]
  );

  const belowGoalCount = useMemo(
    () => productsWithPricing.filter((item) => item.breakdown.isBelowGoal).length,
    [productsWithPricing]
  );

  // --- Handlers de persistência (Supabase ou fallback local) ---

  const handleUpdateSettings = async (nextSettings: PricingSettings, shouldPersist = true) => {
    const nextDataset = { ...dataset, settings: nextSettings };
    setDataset(nextDataset);
    syncLocal(nextDataset);

    if (!shouldPersist) return;

    if (persistenceMode === 'supabase') {
      try {
        await persistSettings(createClient(), nextSettings);
        showToast('Configurações salvas!', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Erro ao salvar configurações.', 'error');
      }
    } else {
      showToast('Configurações salvas localmente.', 'success');
    }
  };

  const handleSaveIngredient = async (ingredient: PricingIngredient) => {
    const exists = dataset.ingredients.some((item) => item.id === ingredient.id);
    const affectedProducts = dataset.products.filter((p) =>
      p.ingredients.some((line) => line.ingredient_id === ingredient.id)
    ).length;
    const nextIngredients = exists
      ? dataset.ingredients.map((item) => (item.id === ingredient.id ? ingredient : item))
      : [...dataset.ingredients, ingredient].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

    if (persistenceMode === 'supabase') {
      await persistIngredient(createClient(), ingredient);
    }
    const nextDataset = { ...dataset, ingredients: nextIngredients };
    setDataset(nextDataset);
    syncLocal(nextDataset);
    showToast(
      exists
        ? affectedProducts > 0
          ? `Preço atualizado! ${affectedProducts} produto${affectedProducts === 1 ? '' : 's'} recalculado${affectedProducts === 1 ? '' : 's'}.`
          : 'Insumo atualizado!'
        : 'Insumo cadastrado!',
      'success'
    );
  };

  const handleDeleteIngredient = async (ingredient: PricingIngredient) => {
    try {
      if (persistenceMode === 'supabase') {
        await deleteIngredientDb(createClient(), ingredient.id, userId);
      }
      setDataset((prev) => {
        const nextDataset: SmartPricingDataset = {
          ...prev,
          ingredients: prev.ingredients.filter((item) => item.id !== ingredient.id),
          products: prev.products.map((prod) => ({
            ...prod,
            ingredients: prod.ingredients.filter((line) => line.ingredient_id !== ingredient.id),
          })),
        };
        syncLocal(nextDataset);
        return nextDataset;
      });
      showToast('Insumo excluído e produtos recalculados.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Não foi possível excluir o insumo.', 'error');
    }
  };

  const handleSaveEquipment = async (equipment: PricingEquipment) => {
    const exists = dataset.equipments.some((item) => item.id === equipment.id);
    const nextEquipments = exists
      ? dataset.equipments.map((item) => (item.id === equipment.id ? equipment : item))
      : [...dataset.equipments, equipment].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

    if (persistenceMode === 'supabase') {
      await persistEquipment(createClient(), equipment);
    }
    const nextDataset = { ...dataset, equipments: nextEquipments };
    setDataset(nextDataset);
    syncLocal(nextDataset);
    showToast(exists ? 'Equipamento atualizado!' : 'Equipamento cadastrado!', 'success');
  };

  const handleDeleteEquipment = async (equipment: PricingEquipment) => {
    try {
      if (persistenceMode === 'supabase') {
        await deleteEquipmentDb(createClient(), equipment.id, userId);
      }
      setDataset((prev) => {
        const nextDataset: SmartPricingDataset = {
          ...prev,
          equipments: prev.equipments.filter((item) => item.id !== equipment.id),
          products: prev.products.map((prod) => ({
            ...prod,
            equipments: prod.equipments.filter((line) => line.equipment_id !== equipment.id),
          })),
        };
        syncLocal(nextDataset);
        return nextDataset;
      });
      showToast('Equipamento excluído.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Não foi possível excluir o equipamento.', 'error');
    }
  };

  const handleSaveLaborRole = async (role: PricingLaborRole) => {
    const exists = dataset.laborRoles.some((item) => item.id === role.id);
    const nextRoles = exists
      ? dataset.laborRoles.map((item) => (item.id === role.id ? role : item))
      : [...dataset.laborRoles, role].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

    if (persistenceMode === 'supabase') {
      await persistLaborRole(createClient(), role);
    }
    const nextDataset = { ...dataset, laborRoles: nextRoles };
    setDataset(nextDataset);
    syncLocal(nextDataset);
    showToast(exists ? 'Função atualizada!' : 'Função cadastrada!', 'success');
  };

  const handleDeleteLaborRole = async (role: PricingLaborRole) => {
    try {
      if (persistenceMode === 'supabase') {
        await deleteLaborRoleDb(createClient(), role.id, userId);
      }
      setDataset((prev) => {
        const nextDataset: SmartPricingDataset = {
          ...prev,
          laborRoles: prev.laborRoles.filter((item) => item.id !== role.id),
          products: prev.products.map((prod) => ({
            ...prod,
            labor: prod.labor.filter((line) => line.labor_role_id !== role.id),
          })),
        };
        syncLocal(nextDataset);
        return nextDataset;
      });
      showToast('Função excluída.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Não foi possível excluir a função.', 'error');
    }
  };

  const handleSaveFixedCost = async (cost: PricingFixedCost) => {
    const exists = dataset.fixedCosts.some((item) => item.id === cost.id);
    const nextCosts = exists
      ? dataset.fixedCosts.map((item) => (item.id === cost.id ? cost : item))
      : [...dataset.fixedCosts, cost].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

    if (persistenceMode === 'supabase') {
      await persistFixedCost(createClient(), cost);
    }
    const nextDataset = { ...dataset, fixedCosts: nextCosts };
    setDataset(nextDataset);
    syncLocal(nextDataset);
    showToast(exists ? 'Conta fixa atualizada!' : 'Conta fixa adicionada!', 'success');
  };

  const handleDeleteFixedCost = async (cost: PricingFixedCost) => {
    try {
      if (persistenceMode === 'supabase') {
        await deleteFixedCostDb(createClient(), cost.id, userId);
      }
      setDataset((prev) => {
        const nextDataset = {
          ...prev,
          fixedCosts: prev.fixedCosts.filter((item) => item.id !== cost.id),
        };
        syncLocal(nextDataset);
        return nextDataset;
      });
      showToast('Conta fixa removida.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Não foi possível remover a conta fixa.', 'error');
    }
  };

  const handleSaveProduct = async (product: PricingProduct) => {
    const exists = dataset.products.some((item) => item.id === product.id);
    const nextProducts = exists
      ? dataset.products.map((item) => (item.id === product.id ? product : item))
      : [...dataset.products, product];

    if (persistenceMode === 'supabase') {
      await persistProduct(createClient(), product);
    }
    const nextDataset = { ...dataset, products: nextProducts };
    setDataset(nextDataset);
    syncLocal(nextDataset);
    if (!selectedTechProductId) setSelectedTechProductId(product.id);
    showToast(exists ? 'Produto salvo!' : 'Produto cadastrado!', 'success');
  };

  const handleQuickApplyPrice = async (productId: string, suggestedPrice: number) => {
    const target = dataset.products.find((p) => p.id === productId);
    if (!target) return;
    // Arredonda para cima no centavo para garantir margem >= meta exata (evita ficar em 24,98%)
    const rounded = Math.ceil(suggestedPrice * 100 - 1e-9) / 100;
    const updated: PricingProduct = { ...target, current_price: rounded };
    try {
      if (persistenceMode === 'supabase') {
        await persistProduct(createClient(), updated);
      }
      setDataset((prev) => {
        const nextDataset = {
          ...prev,
          products: prev.products.map((p) => (p.id === productId ? updated : p)),
        };
        syncLocal(nextDataset);
        return nextDataset;
      });
      showToast(`Preço de "${target.name}" atualizado para ${formatCurrency(rounded)}!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Não foi possível atualizar o preço.', 'error');
    }
  };

  const handleDeleteProduct = async (product: PricingProduct) => {
    try {
      if (persistenceMode === 'supabase') {
        await deleteProductDb(createClient(), product.id, userId);
      }
      setDataset((prev) => {
        const remaining = prev.products.filter((item) => item.id !== product.id);
        const nextDataset = { ...prev, products: remaining };
        syncLocal(nextDataset);
        if (selectedTechProductId === product.id) {
          setSelectedTechProductId(remaining[0]?.id ?? null);
        }
        return nextDataset;
      });
      showToast('Produto excluído.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Não foi possível excluir o produto.', 'error');
    }
  };

  const jumpToProductEditor = (productId: string) => {
    setExternalEditingProductId(productId);
    setActiveTab('products');
  };

  const jumpToTechSheet = (productId: string) => {
    setSelectedTechProductId(productId);
    setActiveTab('techsheet');
  };

  const tabBadge = (tabId: TabId): { count: number; danger?: boolean } | null => {
    if (tabId === 'overview' && belowGoalCount > 0) return { count: belowGoalCount, danger: true };
    if (tabId === 'products') return { count: dataset.products.length };
    if (tabId === 'ingredients') return { count: dataset.ingredients.length };
    return null;
  };

  return (
    <PageContainer className="max-w-7xl print:m-0 print:max-w-none print:p-0">
      <div className="print:hidden">
        <PageHeader
          eyebrow="Calculadora do bar e espetinho"
          title="Precificação Inteligente"
          description="Descubra em segundos quanto custa fazer cada chopp, espetinho ou porção e qual preço cobrar para sobrar lucro de verdade."
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => toggleGuide(!showGuide)}
              className="normal-case"
            >
              <HelpCircle size={15} />
              {showGuide ? 'Ocultar guia' : 'Como usar?'}
            </Button>
          }
        />

        {/* Guia rápido em 3 passos para uso fácil por qualquer pessoa */}
        {showGuide && (
          <div className="mt-5 rounded-2xl border border-brand-400/30 bg-surface-elevated p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-300">
                  Passo a passo simples
                </p>
                <h2 className="mt-0.5 font-serif text-base font-bold text-ink sm:text-lg">
                  Como descobrir o preço certo em 3 passos
                </h2>
              </div>
              <button
                type="button"
                onClick={() => toggleGuide(false)}
                aria-label="Fechar guia rápido"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:bg-white/5 hover:text-ink"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-3.5 grid gap-2.5 sm:grid-cols-3">
              {[
                {
                  step: '1',
                  tab: 'ingredients' as TabId,
                  title: 'Atualize seus Insumos',
                  desc: 'Coloque o preço que você paga na carne, barril de chopp, batata e copos.',
                },
                {
                  step: '2',
                  tab: 'resources' as TabId,
                  title: 'Informe Contas e Equipe',
                  desc: 'Aluguel, luz, salários e taxa da maquininha entram automaticamente na conta.',
                },
                {
                  step: '3',
                  tab: 'products' as TabId,
                  title: 'Escolha o Preço Ideal',
                  desc: 'Veja quanto sobra de lucro em cada produto e aplique o preço ideal com 1 clique.',
                },
              ].map((item) => (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => setActiveTab(item.tab)}
                  className={cn(
                    'flex items-start gap-3 rounded-xl border p-3 text-left transition-all',
                    activeTab === item.tab
                      ? 'border-brand-400/60 bg-brand-400/10'
                      : 'border-border bg-black/30 hover:border-brand-400/40'
                  )}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-500 text-xs font-bold text-neutral-950">
                    {item.step}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1 text-xs font-bold text-ink">
                      {item.title}
                      <ArrowRight size={12} className="text-brand-300" />
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-neutral-400">{item.desc}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {migrationMissing && (
          <Alert variant="warning" className="mt-5 flex items-start gap-3">
            <Database size={18} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-bold">Salvamento temporário neste aparelho</p>
              <p className="mt-0.5 text-xs opacity-90">
                Execute o arquivo{' '}
                <code className="rounded bg-black/30 px-1.5 py-0.5">supabase/migration_smart_pricing.sql</code>{' '}
                no Supabase para sincronizar seus dados na nuvem.
              </p>
            </div>
          </Alert>
        )}

        {initialError && !migrationMissing && (
          <Alert variant="error" className="mt-5">
            Não foi possível sincronizar com o banco ({initialError}). Modo local ativado temporariamente.
          </Alert>
        )}

        {/* Navegação das 5 Abas (grande e confortável no celular) */}
        <div
          role="tablist"
          aria-label="Abas de Precificação Inteligente"
          className="mt-6 flex gap-1.5 overflow-x-auto rounded-2xl border border-border bg-surface-elevated p-1.5 scrollbar-none"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const badge = tabBadge(tab.id);
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'relative flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition-all sm:px-4 sm:text-sm',
                  active
                    ? 'bg-brand-500 text-neutral-950 shadow-sm'
                    : 'text-neutral-400 hover:bg-white/5 hover:text-ink'
                )}
              >
                <Icon size={15} className="shrink-0" />
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
                {badge && (
                  <span
                    className={cn(
                      'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold tabular-nums',
                      badge.danger
                        ? active
                          ? 'bg-red-600 text-white'
                          : 'bg-red-500/20 text-red-300'
                        : active
                          ? 'bg-black/20 text-neutral-950'
                          : 'bg-white/10 text-neutral-300'
                    )}
                  >
                    {badge.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Conteúdo da Aba Ativa */}
      <div className="mt-6 print:mt-0">
        {activeTab === 'overview' && (
          <OverviewTab
            items={productsWithPricing}
            settings={dataset.settings}
            onUpdateSettings={handleUpdateSettings}
            onOpenProduct={jumpToProductEditor}
            onQuickApplyPrice={handleQuickApplyPrice}
            onGoToProducts={() => setActiveTab('products')}
          />
        )}

        {activeTab === 'ingredients' && (
          <IngredientsTab
            userId={userId}
            ingredients={dataset.ingredients}
            products={dataset.products}
            defaultFoamLossPct={dataset.settings.default_foam_loss_pct}
            onSaveIngredient={handleSaveIngredient}
            onDeleteIngredient={handleDeleteIngredient}
          />
        )}

        {activeTab === 'resources' && (
          <ResourcesTab
            userId={userId}
            equipments={dataset.equipments}
            laborRoles={dataset.laborRoles}
            fixedCosts={dataset.fixedCosts}
            settings={dataset.settings}
            onSaveEquipment={handleSaveEquipment}
            onDeleteEquipment={handleDeleteEquipment}
            onSaveLaborRole={handleSaveLaborRole}
            onDeleteLaborRole={handleDeleteLaborRole}
            onSaveFixedCost={handleSaveFixedCost}
            onDeleteFixedCost={handleDeleteFixedCost}
            onUpdateSettings={handleUpdateSettings}
          />
        )}

        {activeTab === 'products' && (
          <ProductsTab
            userId={userId}
            items={productsWithPricing}
            ingredients={dataset.ingredients}
            equipments={dataset.equipments}
            laborRoles={dataset.laborRoles}
            context={context}
            externalEditingProductId={externalEditingProductId}
            onClearExternalEditing={() => setExternalEditingProductId(null)}
            onSaveProduct={handleSaveProduct}
            onQuickApplyPrice={handleQuickApplyPrice}
            onDeleteProduct={handleDeleteProduct}
            onOpenTechSheet={jumpToTechSheet}
            onGoToIngredients={() => setActiveTab('ingredients')}
          />
        )}

        {activeTab === 'techsheet' && (
          <TechSheetTab
            storeName={storeName}
            items={productsWithPricing}
            selectedProductId={selectedTechProductId}
            onSelectProduct={setSelectedTechProductId}
            onSaveProduct={handleSaveProduct}
            onGoToProducts={() => setActiveTab('products')}
          />
        )}
      </div>

      <FloatingToast toast={toast} onClose={clearToast} />
    </PageContainer>
  );
}
