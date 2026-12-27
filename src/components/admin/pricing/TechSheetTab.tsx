'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Beer,
  Clock,
  Download,
  Flame,
  Pencil,
  Printer,
  Save,
  Thermometer,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import type { ProductWithPricing } from '@/lib/pricing/calculations';
import { downloadTechSheetPdf } from '@/lib/pricing/pdf-export';
import { CATEGORY_LABELS, ENERGY_TYPE_LABELS, type PricingProduct } from '@/lib/pricing/types';
import { formatCurrency, parseDecimal } from '@/lib/utils/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { FieldGroup, Input, Select, Textarea } from '@/components/ui/input';
import { Panel } from '@/components/ui/page-layout';
import {
  CATEGORY_BADGE_STYLES,
  formatDecimalInput,
  formatNumberBR,
  formatPercent,
  STATUS_STYLES,
} from './status-helpers';

interface Props {
  storeName: string;
  items: ProductWithPricing[];
  selectedProductId: string | null;
  onSelectProduct: (productId: string) => void;
  onSaveProduct: (product: PricingProduct) => Promise<void>;
  onGoToProducts: () => void;
}

export function TechSheetTab({
  storeName,
  items,
  selectedProductId,
  onSelectProduct,
  onSaveProduct,
  onGoToProducts,
}: Props) {
  const activeItem = useMemo(() => {
    if (!items.length) return null;
    return items.find((i) => i.product.id === selectedProductId) ?? items[0];
  }, [items, selectedProductId]);

  const [prepMethod, setPrepMethod] = useState('');
  const [prepTime, setPrepTime] = useState('');
  const [meatWeight, setMeatWeight] = useState('');
  const [sideWeight, setSideWeight] = useState('');
  const [grillTime, setGrillTime] = useState('');
  const [donenessPoint, setDonenessPoint] = useState('');
  const [choppVolume, setChoppVolume] = useState('');
  const [idealTemp, setIdealTemp] = useState('');
  const [cupType, setCupType] = useState('');
  const [portionWeight, setPortionWeight] = useState('');
  const [servesPeople, setServesPeople] = useState('');
  const [editingSpecs, setEditingSpecs] = useState(false);
  const [saving, setSaving] = useState(false);
  const [printedAt, setPrintedAt] = useState('');

  useEffect(() => {
    setPrintedAt(new Date().toLocaleString('pt-BR'));
  }, []);

  useEffect(() => {
    if (!activeItem) return;
    const p = activeItem.product;
    setPrepMethod(p.prep_method);
    setPrepTime(formatDecimalInput(p.prep_time_minutes));
    setMeatWeight(formatDecimalInput(p.meat_weight_g));
    setSideWeight(formatDecimalInput(p.side_weight_g));
    setGrillTime(formatDecimalInput(p.grill_time_minutes));
    setDonenessPoint(p.doneness_point ?? '');
    setChoppVolume(p.chopp_volume_ml ? String(p.chopp_volume_ml) : '');
    setIdealTemp(p.ideal_temp ?? '');
    setCupType(p.cup_type ?? '');
    setPortionWeight(formatDecimalInput(p.portion_weight_g));
    setServesPeople(p.serves_people ? String(p.serves_people) : '');
    setEditingSpecs(false);
  }, [activeItem?.product.id, activeItem?.product]);

  if (!activeItem) {
    return (
      <Panel>
        <div className="py-10 text-center">
          <p className="font-serif text-lg font-bold text-ink">Nenhuma ficha técnica disponível</p>
          <p className="mx-auto mt-1 max-w-md text-xs text-neutral-400">
            Cadastre seus produtos na aba Produtos para gerar automaticamente a ficha da cozinha com
            ingredientes exatos, modo de preparo, impressão e PDF.
          </p>
          <Button variant="primary" size="md" onClick={onGoToProducts} className="mt-4 normal-case">
            Ir para Produtos
          </Button>
        </div>
      </Panel>
    );
  }

  const { product, breakdown } = activeItem;

  const parseOpt = (raw: string): number | null => {
    if (!raw.trim()) return null;
    const n = parseDecimal(raw);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };

  const liveProduct: PricingProduct = {
    ...product,
    prep_method: prepMethod,
    prep_time_minutes: parseOpt(prepTime) ?? 0,
    meat_weight_g: product.category === 'espetinho' ? parseOpt(meatWeight) : product.meat_weight_g,
    side_weight_g: product.category === 'espetinho' ? parseOpt(sideWeight) : product.side_weight_g,
    grill_time_minutes: product.category === 'espetinho' ? parseOpt(grillTime) : product.grill_time_minutes,
    doneness_point: product.category === 'espetinho' ? donenessPoint.trim() || null : product.doneness_point,
    chopp_volume_ml:
      product.category === 'chopp'
        ? parseOpt(choppVolume)
          ? Math.round(parseOpt(choppVolume)!)
          : null
        : product.chopp_volume_ml,
    ideal_temp: product.category === 'chopp' ? idealTemp.trim() || null : product.ideal_temp,
    cup_type: product.category === 'chopp' ? cupType.trim() || null : product.cup_type,
    portion_weight_g:
      product.category === 'porcao' || product.category === 'petisco'
        ? parseOpt(portionWeight)
        : product.portion_weight_g,
    serves_people:
      product.category === 'porcao' || product.category === 'petisco'
        ? parseOpt(servesPeople)
          ? Math.max(1, Math.round(parseOpt(servesPeople)!))
          : null
        : product.serves_people,
  };

  const hasUnsavedChanges =
    liveProduct.prep_method !== product.prep_method ||
    liveProduct.prep_time_minutes !== product.prep_time_minutes ||
    liveProduct.meat_weight_g !== product.meat_weight_g ||
    liveProduct.side_weight_g !== product.side_weight_g ||
    liveProduct.grill_time_minutes !== product.grill_time_minutes ||
    liveProduct.doneness_point !== product.doneness_point ||
    liveProduct.chopp_volume_ml !== product.chopp_volume_ml ||
    liveProduct.ideal_temp !== product.ideal_temp ||
    liveProduct.cup_type !== product.cup_type ||
    liveProduct.portion_weight_g !== product.portion_weight_g ||
    liveProduct.serves_people !== product.serves_people;

  const statusTone = STATUS_STYLES[breakdown.status];

  const handleSaveSheet = async () => {
    setSaving(true);
    try {
      await onSaveProduct(liveProduct);
      setEditingSpecs(false);
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = () => {
    setPrintedAt(new Date().toLocaleString('pt-BR'));
    requestAnimationFrame(() => window.print());
  };

  const handleDownloadPdf = () => {
    downloadTechSheetPdf(liveProduct, breakdown, storeName);
  };

  return (
    <div className="space-y-5">
      {/* Tela interativa (oculta na impressão) */}
      <div className="space-y-4 print:hidden">
        {/* Barra superior: escolha rápida + botões Imprimir e Baixar PDF */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <FieldGroup label="Escolha o produto para ver a ficha da cozinha" className="w-full sm:max-w-sm">
            <Select value={product.id} onChange={(e) => onSelectProduct(e.target.value)}>
              {items.map((item) => (
                <option key={item.product.id} value={item.product.id}>
                  {item.product.name} ({CATEGORY_LABELS[item.product.category]})
                </option>
              ))}
            </Select>
          </FieldGroup>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={handlePrint}
              className="flex-1 normal-case sm:flex-none"
            >
              <Printer size={16} />
              Imprimir Ficha
            </Button>
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={handleDownloadPdf}
              className="flex-1 normal-case sm:flex-none"
            >
              <Download size={16} />
              Baixar PDF
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={saving}
              onClick={() => void handleSaveSheet()}
              className="w-full normal-case sm:w-auto"
            >
              <Save size={16} />
              {saving ? 'Salvando...' : hasUnsavedChanges ? 'Salvar alterações' : 'Salvar ficha'}
            </Button>
          </div>
        </div>

        {/* Pills de acesso rápido com 1 toque */}
        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
          {items.map((item) => {
            const active = item.product.id === product.id;
            return (
              <button
                key={item.product.id}
                type="button"
                onClick={() => onSelectProduct(item.product.id)}
                className={cn(
                  'shrink-0 rounded-xl border px-3.5 py-2 text-xs font-bold transition-all',
                  active
                    ? 'border-brand-400 bg-brand-400/15 text-brand-300'
                    : 'border-border bg-surface-elevated text-neutral-400 hover:border-brand-400/40 hover:text-ink'
                )}
              >
                {item.product.name}
              </button>
            );
          })}
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          {/* Cartão da Cozinha */}
          <div className="space-y-5 lg:col-span-8">
            <Panel>
              {/* Cabeçalho limpo */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                <div>
                  <span
                    className={cn(
                      'inline-flex rounded-lg border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider',
                      CATEGORY_BADGE_STYLES[product.category]
                    )}
                  >
                    {CATEGORY_LABELS[product.category]}
                  </span>
                  <h2 className="mt-2 font-serif text-2xl font-bold text-ink">{product.name}</h2>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-neutral-400">
                    <Clock size={13} className="text-brand-400" />
                    Tempo de preparo: <strong className="text-neutral-200">{formatNumberBR(liveProduct.prep_time_minutes)} min</strong>
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <div className="rounded-xl border border-border bg-black/35 px-3.5 py-2 text-right">
                    <p className="text-[10px] uppercase tracking-wider text-neutral-500">Custo total</p>
                    <p className="font-serif text-lg font-bold tabular-nums text-white">
                      {formatCurrency(breakdown.realTotalCost)}
                    </p>
                  </div>
                  <div className={cn('rounded-xl border px-3.5 py-2 text-right', statusTone.border, statusTone.bg)}>
                    <p className="text-[10px] uppercase tracking-wider text-neutral-300">Venda / Lucro</p>
                    <p className={cn('font-serif text-lg font-bold tabular-nums', statusTone.text)}>
                      {formatCurrency(breakdown.price)} ({formatPercent(breakdown.marginPct)})
                    </p>
                  </div>
                </div>
              </div>

              {/* Cartões grandes e fáceis de ler para o cozinheiro / chopeiro */}
              <div className="mt-4">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-300">
                    Padrão de preparo — {CATEGORY_LABELS[product.category]}
                  </p>
                  <button
                    type="button"
                    onClick={() => setEditingSpecs((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-[11px] font-semibold text-neutral-300 hover:border-brand-400/50 hover:text-brand-300"
                  >
                    <Pencil size={11} />
                    {editingSpecs ? 'Concluir edição' : 'Editar padrão'}
                  </button>
                </div>

                {!editingSpecs ? (
                  <>
                    {product.category === 'espetinho' && (
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        <div className="rounded-xl border border-orange-400/25 bg-orange-400/5 p-3">
                          <p className="text-[10px] font-bold uppercase text-orange-300">Peso por espeto</p>
                          <p className="mt-1 font-serif text-xl font-bold text-white">
                            {liveProduct.meat_weight_g ? `${formatNumberBR(liveProduct.meat_weight_g)}g` : '—'}
                          </p>
                        </div>
                        <div className="rounded-xl border border-border bg-black/30 p-3">
                          <p className="text-[10px] font-bold uppercase text-neutral-400">Acompanhamento</p>
                          <p className="mt-1 font-serif text-xl font-bold text-white">
                            {liveProduct.side_weight_g ? `${formatNumberBR(liveProduct.side_weight_g)}g` : '—'}
                          </p>
                        </div>
                        <div className="rounded-xl border border-orange-400/25 bg-orange-400/5 p-3">
                          <p className="text-[10px] font-bold uppercase text-orange-300">Tempo na brasa</p>
                          <p className="mt-1 font-serif text-xl font-bold text-white">
                            {liveProduct.grill_time_minutes ? `${formatNumberBR(liveProduct.grill_time_minutes)} min` : '—'}
                          </p>
                        </div>
                        <div className="rounded-xl border border-border bg-black/30 p-3">
                          <p className="text-[10px] font-bold uppercase text-neutral-400">Ponto ideal</p>
                          <p className="mt-1 text-xs font-bold leading-snug text-white">
                            {liveProduct.doneness_point || '—'}
                          </p>
                        </div>
                      </div>
                    )}

                    {product.category === 'chopp' && (
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        <div className="rounded-xl border border-amber-400/25 bg-amber-400/5 p-3">
                          <p className="flex items-center gap-1 text-[10px] font-bold uppercase text-amber-300">
                            <Beer size={11} /> Litragem
                          </p>
                          <p className="mt-1 font-serif text-xl font-bold text-white">
                            {liveProduct.chopp_volume_ml ? `${liveProduct.chopp_volume_ml} ml` : '—'}
                          </p>
                        </div>
                        <div className="rounded-xl border border-amber-400/25 bg-amber-400/5 p-3">
                          <p className="flex items-center gap-1 text-[10px] font-bold uppercase text-amber-300">
                            <Thermometer size={11} /> Temperatura
                          </p>
                          <p className="mt-1 font-serif text-xl font-bold text-white">
                            {liveProduct.ideal_temp || '—'}
                          </p>
                        </div>
                        <div className="col-span-2 rounded-xl border border-border bg-black/30 p-3">
                          <p className="text-[10px] font-bold uppercase text-neutral-400">Tipo de copo</p>
                          <p className="mt-1 text-sm font-bold text-white">
                            {liveProduct.cup_type || '—'}
                          </p>
                          <p className="mt-0.5 text-[11px] text-neutral-400">
                            Perda de espuma considerada: {formatPercent(liveProduct.foam_loss_pct, 0)}
                          </p>
                        </div>
                      </div>
                    )}

                    {(product.category === 'porcao' || product.category === 'petisco') && (
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                        <div className="rounded-xl border border-brand-400/25 bg-brand-400/5 p-3">
                          <p className="text-[10px] font-bold uppercase text-brand-300">Peso total</p>
                          <p className="mt-1 font-serif text-xl font-bold text-white">
                            {liveProduct.portion_weight_g ? `${formatNumberBR(liveProduct.portion_weight_g)}g` : '—'}
                          </p>
                        </div>
                        <div className="rounded-xl border border-border bg-black/30 p-3">
                          <p className="flex items-center gap-1 text-[10px] font-bold uppercase text-neutral-400">
                            <Users size={11} /> Rendimento
                          </p>
                          <p className="mt-1 font-serif text-xl font-bold text-white">
                            {liveProduct.serves_people ? `${liveProduct.serves_people} pessoas` : '—'}
                          </p>
                        </div>
                        <div className="rounded-xl border border-border bg-black/30 p-3">
                          <p className="text-[10px] font-bold uppercase text-neutral-400">Preparo</p>
                          <p className="mt-1 font-serif text-xl font-bold text-white">
                            {formatNumberBR(liveProduct.prep_time_minutes)} min
                          </p>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  /* Campos editáveis quando usuário clicar "Editar padrão" */
                  <div className="rounded-2xl border border-brand-400/30 bg-black/30 p-4">
                    {product.category === 'espetinho' && (
                      <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <FieldGroup label="Peso por espeto (g)">
                          <Input inputMode="decimal" value={meatWeight} onChange={(e) => setMeatWeight(e.target.value)} />
                        </FieldGroup>
                        <FieldGroup label="Acompanhamento (g)">
                          <Input inputMode="decimal" value={sideWeight} onChange={(e) => setSideWeight(e.target.value)} />
                        </FieldGroup>
                        <FieldGroup label="Tempo na brasa (min)">
                          <Input inputMode="decimal" value={grillTime} onChange={(e) => setGrillTime(e.target.value)} />
                        </FieldGroup>
                        <FieldGroup label="Tempo total (min)">
                          <Input inputMode="decimal" value={prepTime} onChange={(e) => setPrepTime(e.target.value)} />
                        </FieldGroup>
                        <FieldGroup label="Ponto ideal" className="sm:col-span-2 lg:col-span-4">
                          <Input value={donenessPoint} onChange={(e) => setDonenessPoint(e.target.value)} />
                        </FieldGroup>
                      </div>
                    )}

                    {product.category === 'chopp' && (
                      <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <FieldGroup label="Litragem (ml)">
                          <Input inputMode="numeric" value={choppVolume} onChange={(e) => setChoppVolume(e.target.value)} />
                        </FieldGroup>
                        <FieldGroup label="Temperatura ideal">
                          <Input value={idealTemp} onChange={(e) => setIdealTemp(e.target.value)} />
                        </FieldGroup>
                        <FieldGroup label="Tipo de copo" className="sm:col-span-2">
                          <Input value={cupType} onChange={(e) => setCupType(e.target.value)} />
                        </FieldGroup>
                      </div>
                    )}

                    {(product.category === 'porcao' || product.category === 'petisco') && (
                      <div className="grid items-end gap-3 sm:grid-cols-3">
                        <FieldGroup label="Peso total (g)">
                          <Input inputMode="decimal" value={portionWeight} onChange={(e) => setPortionWeight(e.target.value)} />
                        </FieldGroup>
                        <FieldGroup label="Serve quantas pessoas">
                          <Input inputMode="numeric" value={servesPeople} onChange={(e) => setServesPeople(e.target.value)} />
                        </FieldGroup>
                        <FieldGroup label="Tempo de preparo (min)">
                          <Input inputMode="decimal" value={prepTime} onChange={(e) => setPrepTime(e.target.value)} />
                        </FieldGroup>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Ingredientes com quantidades exatas */}
              <div className="mt-5">
                <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-brand-300">
                  {product.category === 'espetinho' ? (
                    <Flame size={14} />
                  ) : product.category === 'chopp' ? (
                    <Beer size={14} />
                  ) : (
                    <UtensilsCrossed size={14} />
                  )}
                  Ingredientes com quantidades exatas
                </h3>
                <div className="mt-3 overflow-x-auto rounded-xl border border-border">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-border bg-black/40 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                        <th className="px-4 py-2.5">Ingrediente</th>
                        <th className="px-4 py-2.5 text-right">Medida exata</th>
                        <th className="px-4 py-2.5 text-right">Custo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {breakdown.recipeLines.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="px-4 py-4 text-center text-xs text-neutral-500">
                            Nenhum insumo vinculado a este produto.
                          </td>
                        </tr>
                      ) : (
                        breakdown.recipeLines.map((line) => (
                          <tr key={line.id}>
                            <td className="px-4 py-2.5 font-medium text-ink">
                              {line.ingredientName}
                              {line.foamLossAppliedPct !== null && (
                                <span className="ml-2 rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                  c/ {formatPercent(line.foamLossAppliedPct, 0)} espuma
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-right font-bold tabular-nums text-white">
                              {formatNumberBR(line.quantity)} {line.unit}
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums text-brand-300">
                              {formatCurrency(line.totalCost)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Modo de preparo editável */}
              <div className="mt-5">
                <FieldGroup label="Modo de preparo (pode editar aqui — vai direto para a impressão e PDF)">
                  <Textarea
                    value={prepMethod}
                    onChange={(e) => setPrepMethod(e.target.value)}
                    rows={6}
                    placeholder="Escreva o passo a passo simples para qualquer funcionário preparar sempre igual..."
                    className="resize-y leading-relaxed"
                  />
                </FieldGroup>
              </div>
            </Panel>
          </div>

          {/* Lateral: Equipamentos, Equipe e Resumo de Custo */}
          <div className="space-y-4 lg:col-span-4">
            <Panel eyebrow="Na cozinha e bar" title="Equipamentos e equipe">
              <div className="space-y-3 text-sm">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                    Equipamentos usados
                  </p>
                  {breakdown.equipmentLines.length === 0 ? (
                    <p className="mt-1 text-xs text-neutral-500">Nenhum equipamento vinculado.</p>
                  ) : (
                    <ul className="mt-1.5 space-y-1.5">
                      {breakdown.equipmentLines.map((eq) => (
                        <li
                          key={eq.id}
                          className="flex items-center justify-between gap-2 rounded-lg bg-black/30 px-3 py-2 text-xs"
                        >
                          <span className="text-neutral-200">
                            {eq.equipmentName} ({ENERGY_TYPE_LABELS[eq.energyType]})
                          </span>
                          <span className="tabular-nums font-semibold text-brand-300">
                            {formatNumberBR(eq.usageMinutes)} min · {formatCurrency(eq.totalCost)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="border-t border-border pt-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                    Mão de obra
                  </p>
                  {breakdown.laborLines.length === 0 ? (
                    <p className="mt-1 text-xs text-neutral-500">Nenhuma função vinculada.</p>
                  ) : (
                    <ul className="mt-1.5 space-y-1.5">
                      {breakdown.laborLines.map((lab) => (
                        <li
                          key={lab.id}
                          className="flex items-center justify-between gap-2 rounded-lg bg-black/30 px-3 py-2 text-xs"
                        >
                          <span className="text-neutral-200">{lab.roleName}</span>
                          <span className="tabular-nums font-semibold text-brand-300">
                            {formatNumberBR(lab.minutes)} min · {formatCurrency(lab.totalCost)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </Panel>

            <Panel eyebrow="Resumo financeiro" title="Quanto custa cada unidade">
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between text-neutral-300">
                  <dt>Insumos</dt>
                  <dd className="tabular-nums font-semibold">{formatCurrency(breakdown.ingredientsCost)}</dd>
                </div>
                <div className="flex justify-between text-neutral-300">
                  <dt>Gás / energia / carvão</dt>
                  <dd className="tabular-nums font-semibold">{formatCurrency(breakdown.energyCharcoalCost)}</dd>
                </div>
                <div className="flex justify-between text-neutral-300">
                  <dt>Mão de obra</dt>
                  <dd className="tabular-nums font-semibold">{formatCurrency(breakdown.laborCost)}</dd>
                </div>
                <div className="flex justify-between text-neutral-300">
                  <dt>Embalagem / copo / CO2</dt>
                  <dd className="tabular-nums font-semibold">{formatCurrency(breakdown.packagingCupCo2Cost)}</dd>
                </div>
                <div className="flex justify-between text-neutral-300">
                  <dt>Taxa cartão ({formatPercent(breakdown.cardFeePct)})</dt>
                  <dd className="tabular-nums font-semibold">{formatCurrency(breakdown.cardFeeCost)}</dd>
                </div>
                <div className="flex justify-between text-neutral-300">
                  <dt>Rateio fixo ({formatPercent(breakdown.fixedCostPct)})</dt>
                  <dd className="tabular-nums font-semibold">{formatCurrency(breakdown.fixedOverheadCost)}</dd>
                </div>
                <div className="flex justify-between border-t border-border pt-2.5 text-sm font-bold text-white">
                  <dt>Custo total real</dt>
                  <dd className="tabular-nums text-brand-300">{formatCurrency(breakdown.realTotalCost)}</dd>
                </div>
              </dl>
            </Panel>
          </div>
        </div>
      </div>

      {/* Documento A4 limpo — exclusivo para impressão (Imprimir Ficha) */}
      <div className="hidden bg-white text-neutral-900 print:block">
        <header className="mb-5 border-b-2 border-neutral-900 pb-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#8a6d1a]">
                {storeName} · Ficha Técnica de Produção
              </p>
              <h1 className="mt-1 font-serif text-2xl font-bold text-neutral-950">{liveProduct.name}</h1>
              <p className="mt-1 text-xs text-neutral-600">
                Categoria: {CATEGORY_LABELS[liveProduct.category]} · Tempo de preparo:{' '}
                {formatNumberBR(liveProduct.prep_time_minutes)} min
              </p>
            </div>
            <div className="text-right text-xs text-neutral-600">
              <p>
                <strong>Gerado em:</strong> {printedAt || '—'}
              </p>
            </div>
          </div>
        </header>

        <section className="mb-5 grid grid-cols-4 gap-3">
          {[
            ['Custo produção', formatCurrency(breakdown.productionCost)],
            ['Custo total real', formatCurrency(breakdown.realTotalCost)],
            ['Preço de venda', formatCurrency(breakdown.price)],
            ['Margem / lucro', `${formatPercent(breakdown.marginPct)} (${formatCurrency(breakdown.profit)})`],
          ].map(([label, val]) => (
            <div key={label} className="rounded border border-neutral-300 px-3 py-2">
              <p className="text-[9px] font-bold uppercase tracking-wider text-neutral-500">{label}</p>
              <p className="mt-1 text-xs font-bold tabular-nums text-neutral-950">{val}</p>
            </div>
          ))}
        </section>

        {liveProduct.category === 'espetinho' && (
          <section className="mb-5 rounded border border-neutral-300 p-3 text-xs">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-neutral-600">
              Padrão de Espetinho
            </p>
            <div className="grid grid-cols-2 gap-2">
              <p><strong>Peso por espeto:</strong> {liveProduct.meat_weight_g ?? '—'} g</p>
              <p><strong>Acompanhamento:</strong> {liveProduct.side_weight_g ?? '—'} g</p>
              <p><strong>Tempo na brasa:</strong> {liveProduct.grill_time_minutes ?? '—'} min</p>
              <p><strong>Ponto ideal:</strong> {liveProduct.doneness_point || '—'}</p>
            </div>
          </section>
        )}

        {liveProduct.category === 'chopp' && (
          <section className="mb-5 rounded border border-neutral-300 p-3 text-xs">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-neutral-600">
              Padrão de Chopp
            </p>
            <div className="grid grid-cols-2 gap-2">
              <p><strong>Litragem:</strong> {liveProduct.chopp_volume_ml ?? '—'} ml</p>
              <p><strong>Temperatura ideal:</strong> {liveProduct.ideal_temp || '—'}</p>
              <p><strong>Tipo de copo:</strong> {liveProduct.cup_type || '—'}</p>
              <p><strong>Perda de espuma:</strong> {formatPercent(liveProduct.foam_loss_pct)}</p>
            </div>
          </section>
        )}

        {(liveProduct.category === 'porcao' || liveProduct.category === 'petisco') && (
          <section className="mb-5 rounded border border-neutral-300 p-3 text-xs">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-neutral-600">
              Padrão de {CATEGORY_LABELS[liveProduct.category]}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <p><strong>Peso total:</strong> {liveProduct.portion_weight_g ?? '—'} g</p>
              <p><strong>Rendimento:</strong> {liveProduct.serves_people ? `Serve ${liveProduct.serves_people} pessoa(s)` : '—'}</p>
            </div>
          </section>
        )}

        <section className="mb-5">
          <h2 className="mb-2 border-b border-neutral-300 pb-1 text-[11px] font-bold uppercase tracking-wider text-neutral-700">
            Ingredientes com quantidades exatas
          </h2>
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-300 text-left text-[9px] uppercase text-neutral-500">
                <th className="py-1.5">Insumo</th>
                <th className="py-1.5 text-right">Quantidade</th>
                <th className="py-1.5 text-right">Custo</th>
              </tr>
            </thead>
            <tbody>
              {breakdown.recipeLines.map((line) => (
                <tr key={line.id} className="border-b border-neutral-200">
                  <td className="py-1.5">
                    {line.ingredientName}
                    {line.foamLossAppliedPct !== null ? ` (c/ ${formatPercent(line.foamLossAppliedPct, 0)} espuma)` : ''}
                  </td>
                  <td className="py-1.5 text-right font-bold tabular-nums">
                    {formatNumberBR(line.quantity)} {line.unit}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{formatCurrency(line.totalCost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="mb-5">
          <h2 className="mb-2 border-b border-neutral-300 pb-1 text-[11px] font-bold uppercase tracking-wider text-neutral-700">
            Modo de preparo
          </h2>
          <p className="whitespace-pre-line text-xs leading-relaxed text-neutral-800">
            {liveProduct.prep_method.trim() || 'Modo de preparo não informado.'}
          </p>
        </section>

        <footer className="mt-8 border-t border-neutral-300 pt-2 text-[10px] text-neutral-500">
          {storeName} · Precificação Inteligente · Ficha Técnica de Cozinha
        </footer>
      </div>
    </div>
  );
}
