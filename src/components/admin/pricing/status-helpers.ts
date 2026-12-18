import type { MarginStatus, PricingCategory, ProductCostBreakdown } from '@/lib/pricing/types';
import { formatCurrency } from '@/lib/utils/format';

export const STATUS_STYLES: Record<
  MarginStatus,
  {
    label: string;
    shortLabel: string;
    badge: string;
    dot: string;
    border: string;
    text: string;
    bg: string;
    bar: string;
  }
> = {
  green: {
    label: 'Lucro bom',
    shortLabel: 'Bom',
    badge: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
    dot: 'bg-emerald-400',
    border: 'border-emerald-500/30',
    text: 'text-emerald-400',
    bg: 'bg-emerald-500/10',
    bar: 'bg-emerald-400',
  },
  yellow: {
    label: 'Lucro baixo',
    shortLabel: 'Baixo',
    badge: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
    dot: 'bg-amber-400',
    border: 'border-amber-500/30',
    text: 'text-amber-400',
    bg: 'bg-amber-500/10',
    bar: 'bg-amber-400',
  },
  red: {
    label: 'Ajustar preço',
    shortLabel: 'Ajustar',
    badge: 'border-red-500/35 bg-red-500/15 text-red-300',
    dot: 'bg-red-400',
    border: 'border-red-500/35',
    text: 'text-red-400',
    bg: 'bg-red-500/10',
    bar: 'bg-red-400',
  },
};

export const CATEGORY_BADGE_STYLES: Record<PricingCategory, string> = {
  chopp: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  espetinho: 'border-orange-400/30 bg-orange-400/10 text-orange-300',
  petisco: 'border-sky-400/30 bg-sky-400/10 text-sky-300',
  porcao: 'border-brand-400/30 bg-brand-400/10 text-brand-300',
};

export function getPlainVerdict(breakdown: ProductCostBreakdown, minGoalPct: number): string {
  if (breakdown.price <= 0) {
    return 'Digite um preço de venda acima para ver quanto sobra de lucro.';
  }
  if (breakdown.profit < 0) {
    return `Atenção: neste preço você tem prejuízo de ${formatCurrency(Math.abs(breakdown.profit))} em cada venda.`;
  }
  if (breakdown.status === 'red') {
    return `Lucro muito apertado (${formatCurrency(breakdown.profit)}/un). Vale subir o preço para não trabalhar no limite.`;
  }
  if (breakdown.status === 'yellow') {
    return `Está dando lucro, mas abaixo da sua meta de ${formatPercent(minGoalPct, 0)}.`;
  }
  return `Ótimo preço! Sobram ${formatCurrency(breakdown.profit)} limpos no seu bolso a cada venda.`;
}

export function makeClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const r = (Math.random() * 16) | 0;
    const v = char === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function formatPercent(value: number, decimals = 1): string {
  return `${value.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`;
}

export function formatDecimalInput(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '';
  return String(value).replace('.', ',');
}

export function formatNumberBR(value: number, maxFractionDigits = 2): string {
  return value.toLocaleString('pt-BR', { maximumFractionDigits: maxFractionDigits });
}
