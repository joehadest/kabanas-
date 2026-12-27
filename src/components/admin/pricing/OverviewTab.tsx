'use client';

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CircleDollarSign,
  Package,
  Percent,
  Receipt,
  Save,
  SlidersHorizontal,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { calculateOverviewSummary, type ProductWithPricing } from '@/lib/pricing/calculations';
import { CATEGORY_LABELS, type PricingSettings } from '@/lib/pricing/types';
import { formatCurrency, parseDecimal } from '@/lib/utils/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Panel, StatCard } from '@/components/ui/page-layout';
import { CATEGORY_BADGE_STYLES, formatDecimalInput, formatPercent, STATUS_STYLES } from './status-helpers';

interface Props {
  items: ProductWithPricing[];
  settings: PricingSettings;
  onUpdateSettings: (next: PricingSettings, persist?: boolean) => Promise<void>;
  onOpenProduct: (productId: string) => void;
  onQuickApplyPrice: (productId: string, suggestedPrice: number) => Promise<void>;
  onGoToProducts: () => void;
}

export function OverviewTab({
  items,
  settings,
  onUpdateSettings,
  onOpenProduct,
  onQuickApplyPrice,
  onGoToProducts,
}: Props) {
  const [goalInput, setGoalInput] = useState(formatDecimalInput(settings.min_margin_goal_pct));
  const [savingGoal, setSavingGoal] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);

  useEffect(() => {
    setGoalInput((prev) =>
      parseDecimal(prev) === settings.min_margin_goal_pct
        ? prev
        : formatDecimalInput(settings.min_margin_goal_pct)
    );
  }, [settings.min_margin_goal_pct]);

  const summary = calculateOverviewSummary(items);
  const healthyCount = summary.totalProducts - summary.belowGoal.length;
  const healthPct = summary.totalProducts > 0 ? (healthyCount / summary.totalProducts) * 100 : 0;

  const handleGoalChange = (raw: string) => {
    setGoalInput(raw);
    const parsed = parseDecimal(raw);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed < 100) {
      void onUpdateSettings({ ...settings, min_margin_goal_pct: parsed }, false);
    }
  };

  const handlePersistGoal = async () => {
    const parsed = parseDecimal(goalInput);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed >= 100) return;
    setSavingGoal(true);
    try {
      await onUpdateSettings({ ...settings, min_margin_goal_pct: parsed }, true);
    } finally {
      setSavingGoal(false);
    }
  };

  const applyQuick = async (productId: string, price: number) => {
    setApplyingId(productId);
    try {
      await onQuickApplyPrice(productId, price);
    } finally {
      setApplyingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Controle da Meta + Termômetro de saúde do cardápio */}
      <div className="rounded-2xl border border-brand-400/30 bg-surface-elevated p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-400/15 text-brand-300">
              <Target size={18} />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-300">
                Sua meta de lucro
              </p>
              <h2 className="font-serif text-lg font-bold text-ink">Meta de margem mínima</h2>
              <p className="text-xs text-neutral-400">
                Quanto você quer que sobre de lucro limpo em cada venda (recomendado para bar: 25%).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:shrink-0">
            <div className="relative w-28">
              <Input
                inputMode="decimal"
                value={goalInput}
                onChange={(e) => handleGoalChange(e.target.value)}
                aria-label="Meta de margem mínima (%)"
                className="pr-8 text-right font-serif text-lg font-bold"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-neutral-400">
                %
              </span>
            </div>
            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={savingGoal}
              onClick={() => void handlePersistGoal()}
              className="normal-case"
            >
              <Save size={15} />
              {savingGoal ? 'Salvando...' : 'Salvar'}
            </Button>
          </div>
        </div>

        {summary.totalProducts > 0 && (
          <div className="mt-4 border-t border-border pt-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-neutral-400">
                <strong className="text-white">{healthyCount}</strong> de{' '}
                <strong className="text-white">{summary.totalProducts}</strong> produtos estão batendo sua meta
              </span>
              <span className="font-bold tabular-nums text-brand-300">{formatPercent(healthPct, 0)}</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-800">
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-500',
                  healthPct >= 80 ? 'bg-emerald-400' : healthPct >= 50 ? 'bg-amber-400' : 'bg-red-400'
                )}
                style={{ width: `${healthPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="Total de produtos"
          value={summary.totalProducts}
          icon={<Package size={18} />}
          tone="default"
        />
        <StatCard
          label="Preço médio"
          value={formatCurrency(summary.averagePrice)}
          icon={<CircleDollarSign size={18} />}
          tone="success"
        />
        <StatCard
          label="Custo médio"
          value={formatCurrency(summary.averageCost)}
          icon={<Receipt size={18} />}
          tone="info"
        />
        <StatCard
          label="Margem média"
          value={formatPercent(summary.averageMarginPct)}
          icon={<Percent size={18} />}
          tone={
            summary.averageMarginPct >= settings.min_margin_goal_pct
              ? 'success'
              : summary.averageMarginPct >= 15
                ? 'warning'
                : 'danger'
          }
        />
      </div>

      {summary.totalProducts === 0 && (
        <div className="rounded-2xl border border-dashed border-border bg-surface-elevated px-6 py-10 text-center">
          <p className="font-serif text-lg font-bold text-ink">Seu painel ainda está vazio</p>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-neutral-400">
            Assim que você cadastrar seus produtos, aqui vão aparecer automaticamente a média de lucro,
            os alertas de preço baixo e o ranking dos itens mais rentáveis.
          </p>
          <Button variant="primary" size="md" onClick={onGoToProducts} className="mt-4 normal-case">
            Ir para Produtos
          </Button>
        </div>
      )}

      {/* Alerta Vermelho acionável para produtos abaixo da meta */}
      {summary.belowGoal.length > 0 ? (
        <section className="rounded-2xl border border-red-500/45 bg-red-500/10 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-500/20 text-red-300">
              <AlertTriangle size={18} />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-red-300">
                Atenção no cardápio
              </p>
              <h3 className="font-serif text-lg font-bold text-white">
                {summary.belowGoal.length} produto{summary.belowGoal.length === 1 ? '' : 's'} abaixo da meta de{' '}
                {formatPercent(settings.min_margin_goal_pct)}
              </h3>
              <p className="text-xs text-red-200/80">
                Aplique o preço ideal com 1 clique ou abra a calculadora para ajustar os ingredientes.
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {summary.belowGoal.map(({ product, breakdown }) => {
              const ideal = breakdown.tiers.find((t) => t.id === 'ideal');
              return (
                <div
                  key={product.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-red-500/35 bg-neutral-950/90 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-bold text-white">{product.name}</p>
                        <span
                          className={cn(
                            'shrink-0 rounded-md border px-1.5 py-0.5 text-[9px] font-bold uppercase',
                            CATEGORY_BADGE_STYLES[product.category]
                          )}
                        >
                          {CATEGORY_LABELS[product.category]}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-neutral-400">
                        Você vende a <strong className="text-neutral-200">{formatCurrency(breakdown.price)}</strong> · sobra{' '}
                        <strong className="text-red-300">{formatCurrency(breakdown.profit)}</strong>
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-serif text-lg font-bold tabular-nums text-red-400">
                        {formatPercent(breakdown.marginPct)}
                      </p>
                      <p className="text-[10px] text-red-300/80">margem atual</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-2.5">
                    {ideal?.viable && ideal.suggestedPrice !== null && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={applyingId === product.id}
                        onClick={() => void applyQuick(product.id, ideal.suggestedPrice!)}
                        className="flex-1 normal-case"
                      >
                        <Check size={14} />
                        {applyingId === product.id
                          ? 'Aplicando...'
                          : `Usar ideal ${formatCurrency(Math.ceil(ideal.suggestedPrice * 100 - 1e-9) / 100)}`}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => onOpenProduct(product.id)}
                      className="normal-case"
                    >
                      <SlidersHorizontal size={13} />
                      Revisar
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        summary.totalProducts > 0 && (
          <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3.5 text-sm font-semibold text-emerald-300">
            <CheckCircle2 size={18} className="shrink-0" />
            Parabéns! Todos os {summary.totalProducts} produtos estão com lucro igual ou acima da meta de{' '}
            {formatPercent(settings.min_margin_goal_pct)}.
          </div>
        )
      )}

      {/* Rankings: Maior Margem e Menor Margem */}
      {summary.totalProducts > 0 && (
        <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Panel
          eyebrow="Campeões de lucro"
          title="Maior margem"
          action={<TrendingUp size={18} className="text-emerald-400" />}
        >
          {summary.highestMargin.length === 0 ? (
            <p className="py-6 text-center text-sm text-neutral-500">Cadastre produtos para ver o ranking.</p>
          ) : (
            <div className="space-y-3">
              {summary.highestMargin.map(({ product, breakdown }, index) => {
                const status = STATUS_STYLES[breakdown.status];
                const barWidth = Math.min(100, Math.max(4, Math.max(0, breakdown.marginPct) * 2));
                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => onOpenProduct(product.id)}
                    className="block w-full rounded-xl border border-border bg-black/30 p-3 text-left transition-all hover:border-brand-400/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-brand-400/15 text-xs font-bold text-brand-300">
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">{product.name}</p>
                          <p className="text-[11px] text-neutral-400">
                            Venda {formatCurrency(breakdown.price)} · sobra{' '}
                            <strong className={status.text}>{formatCurrency(breakdown.profit)}</strong>
                          </p>
                        </div>
                      </div>
                      <span className={cn('shrink-0 font-serif text-base font-bold tabular-nums', status.text)}>
                        {formatPercent(breakdown.marginPct)}
                      </span>
                    </div>
                    <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-neutral-800">
                      <div
                        className={cn('h-full rounded-full transition-all', status.bar)}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </Panel>

        <Panel
          eyebrow="Revise primeiro"
          title="Menor margem"
          action={<TrendingDown size={18} className="text-red-400" />}
        >
          {summary.lowestMargin.length === 0 ? (
            <p className="py-6 text-center text-sm text-neutral-500">Cadastre produtos para ver o ranking.</p>
          ) : (
            <div className="space-y-3">
              {summary.lowestMargin.map(({ product, breakdown }, index) => {
                const status = STATUS_STYLES[breakdown.status];
                const barWidth = Math.min(100, Math.max(4, Math.max(0, breakdown.marginPct) * 2));
                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => onOpenProduct(product.id)}
                    className="block w-full rounded-xl border border-border bg-black/30 p-3 text-left transition-all hover:border-brand-400/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={cn(
                            'flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-bold',
                            breakdown.isBelowGoal
                              ? 'bg-red-500/20 text-red-300'
                              : 'bg-neutral-800 text-neutral-300'
                          )}
                        >
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">{product.name}</p>
                          <p className="text-[11px] text-neutral-400">
                            Venda {formatCurrency(breakdown.price)} · custo {formatCurrency(breakdown.realTotalCost)}
                          </p>
                        </div>
                      </div>
                      <span className={cn('shrink-0 font-serif text-base font-bold tabular-nums', status.text)}>
                        {formatPercent(breakdown.marginPct)}
                      </span>
                    </div>
                    <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-neutral-800">
                      <div
                        className={cn('h-full rounded-full transition-all', status.bar)}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </Panel>
      </div>
      )}
    </div>
  );
}
