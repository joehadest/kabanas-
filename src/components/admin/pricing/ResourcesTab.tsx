'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Building2, Flame, Info, Pencil, Plus, Save, Trash2, Users, Wrench, Zap } from 'lucide-react';
import {
  getEquipmentCostPerMinute,
  getFixedCostPct,
  getLaborCostPerMinute,
  getTotalFixedCosts,
} from '@/lib/pricing/calculations';
import {
  ENERGY_TYPE_LABELS,
  type EquipmentEnergyType,
  type PricingEquipment,
  type PricingFixedCost,
  type PricingLaborRole,
  type PricingSettings,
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
  equipments: PricingEquipment[];
  laborRoles: PricingLaborRole[];
  fixedCosts: PricingFixedCost[];
  settings: PricingSettings;
  onSaveEquipment: (equipment: PricingEquipment) => Promise<void>;
  onDeleteEquipment: (equipment: PricingEquipment) => Promise<void>;
  onSaveLaborRole: (role: PricingLaborRole) => Promise<void>;
  onDeleteLaborRole: (role: PricingLaborRole) => Promise<void>;
  onSaveFixedCost: (cost: PricingFixedCost) => Promise<void>;
  onDeleteFixedCost: (cost: PricingFixedCost) => Promise<void>;
  onUpdateSettings: (next: PricingSettings, persist?: boolean) => Promise<void>;
}

const ENERGY_BADGE: Record<EquipmentEnergyType, string> = {
  gas: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
  energia: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  carvao: 'border-orange-500/30 bg-orange-500/10 text-orange-300',
};

export function ResourcesTab({
  userId,
  equipments,
  laborRoles,
  fixedCosts,
  settings,
  onSaveEquipment,
  onDeleteEquipment,
  onSaveLaborRole,
  onDeleteLaborRole,
  onSaveFixedCost,
  onDeleteFixedCost,
  onUpdateSettings,
}: Props) {
  const [revenueInput, setRevenueInput] = useState(formatDecimalInput(settings.estimated_monthly_revenue));
  const [cardFeeInput, setCardFeeInput] = useState(formatDecimalInput(settings.card_delivery_fee_pct));
  const [foamLossInput, setFoamLossInput] = useState(formatDecimalInput(settings.default_foam_loss_pct));
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setRevenueInput((prev) =>
      parseDecimal(prev) === settings.estimated_monthly_revenue
        ? prev
        : formatDecimalInput(settings.estimated_monthly_revenue)
    );
  }, [settings.estimated_monthly_revenue]);

  useEffect(() => {
    setCardFeeInput((prev) =>
      parseDecimal(prev) === settings.card_delivery_fee_pct
        ? prev
        : formatDecimalInput(settings.card_delivery_fee_pct)
    );
  }, [settings.card_delivery_fee_pct]);

  useEffect(() => {
    setFoamLossInput((prev) =>
      parseDecimal(prev) === settings.default_foam_loss_pct
        ? prev
        : formatDecimalInput(settings.default_foam_loss_pct)
    );
  }, [settings.default_foam_loss_pct]);

  // Modal Equipamento
  const [eqModal, setEqModal] = useState<PricingEquipment | null | undefined>(undefined);
  const [eqName, setEqName] = useState('');
  const [eqType, setEqType] = useState<EquipmentEnergyType>('energia');
  const [eqCostHour, setEqCostHour] = useState('');
  const [eqError, setEqError] = useState<string | null>(null);
  const [eqSaving, setEqSaving] = useState(false);

  // Modal Função (Mão de Obra)
  const [roleModal, setRoleModal] = useState<PricingLaborRole | null | undefined>(undefined);
  const [roleName, setRoleName] = useState('');
  const [roleSalary, setRoleSalary] = useState('');
  const [roleHours, setRoleHours] = useState('220');
  const [roleError, setRoleError] = useState<string | null>(null);
  const [roleSaving, setRoleSaving] = useState(false);

  // Modal Custo Fixo
  const [fixedModal, setFixedModal] = useState<PricingFixedCost | null | undefined>(undefined);
  const [fixedName, setFixedName] = useState('');
  const [fixedAmount, setFixedAmount] = useState('');
  const [fixedError, setFixedError] = useState<string | null>(null);
  const [fixedSaving, setFixedSaving] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<
    | { kind: 'equipment'; item: PricingEquipment }
    | { kind: 'role'; item: PricingLaborRole }
    | { kind: 'fixed'; item: PricingFixedCost }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);

  const totalFixed = getTotalFixedCosts(fixedCosts);
  const fixedPct = getFixedCostPct(fixedCosts, settings.estimated_monthly_revenue);
  const combinedPct = fixedPct + settings.card_delivery_fee_pct;
  const remainingOf100 = Math.max(0, 100 - combinedPct);

  const updateLiveSettings = (partial: Partial<PricingSettings>) => {
    void onUpdateSettings({ ...settings, ...partial }, false);
  };

  const handleSaveSettings = async (event: FormEvent) => {
    event.preventDefault();
    const rev = parseDecimal(revenueInput);
    const fee = parseDecimal(cardFeeInput);
    const foam = parseDecimal(foamLossInput);
    setSavingSettings(true);
    try {
      await onUpdateSettings(
        {
          ...settings,
          estimated_monthly_revenue: Number.isFinite(rev) && rev >= 0 ? rev : settings.estimated_monthly_revenue,
          card_delivery_fee_pct:
            Number.isFinite(fee) && fee >= 0 && fee < 100 ? fee : settings.card_delivery_fee_pct,
          default_foam_loss_pct:
            Number.isFinite(foam) && foam >= 0 && foam < 95 ? foam : settings.default_foam_loss_pct,
        },
        true
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const openEqModal = (item?: PricingEquipment) => {
    setEqError(null);
    setEqModal(item ?? null);
    setEqName(item?.name ?? '');
    setEqType(item?.energy_type ?? 'energia');
    setEqCostHour(item ? formatDecimalInput(item.cost_per_hour) : '');
  };

  const submitEquipment = async (event: FormEvent) => {
    event.preventDefault();
    setEqError(null);
    const cost = parseDecimal(eqCostHour);
    if (!eqName.trim() || !Number.isFinite(cost) || cost < 0) {
      setEqError('Informe o nome e o custo por hora válido.');
      return;
    }
    setEqSaving(true);
    try {
      await onSaveEquipment({
        id: eqModal?.id ?? makeClientId(),
        user_id: eqModal?.user_id ?? userId,
        name: eqName.trim(),
        energy_type: eqType,
        cost_per_hour: cost,
      });
      setEqModal(undefined);
    } catch (err) {
      setEqError(err instanceof Error ? err.message : 'Erro ao salvar equipamento.');
    } finally {
      setEqSaving(false);
    }
  };

  const openRoleModal = (item?: PricingLaborRole) => {
    setRoleError(null);
    setRoleModal(item ?? null);
    setRoleName(item?.name ?? '');
    setRoleSalary(item ? formatDecimalInput(item.monthly_salary) : '');
    setRoleHours(item ? formatDecimalInput(item.monthly_hours) : '220');
  };

  const previewSalary = parseDecimal(roleSalary);
  const previewHours = parseDecimal(roleHours);
  const previewCostPerMin =
    Number.isFinite(previewSalary) && Number.isFinite(previewHours) && previewHours > 0
      ? previewSalary / (previewHours * 60)
      : 0;

  const submitRole = async (event: FormEvent) => {
    event.preventDefault();
    setRoleError(null);
    if (
      !roleName.trim() ||
      !Number.isFinite(previewSalary) ||
      previewSalary < 0 ||
      !Number.isFinite(previewHours) ||
      previewHours <= 0
    ) {
      setRoleError('Informe nome, salário mensal e horas no mês (maior que 0).');
      return;
    }
    setRoleSaving(true);
    try {
      await onSaveLaborRole({
        id: roleModal?.id ?? makeClientId(),
        user_id: roleModal?.user_id ?? userId,
        name: roleName.trim(),
        monthly_salary: previewSalary,
        monthly_hours: previewHours,
      });
      setRoleModal(undefined);
    } catch (err) {
      setRoleError(err instanceof Error ? err.message : 'Erro ao salvar função.');
    } finally {
      setRoleSaving(false);
    }
  };

  const openFixedModal = (item?: PricingFixedCost) => {
    setFixedError(null);
    setFixedModal(item ?? null);
    setFixedName(item?.name ?? '');
    setFixedAmount(item ? formatDecimalInput(item.monthly_amount) : '');
  };

  const submitFixed = async (event: FormEvent) => {
    event.preventDefault();
    setFixedError(null);
    const amount = parseDecimal(fixedAmount);
    if (!fixedName.trim() || !Number.isFinite(amount) || amount < 0) {
      setFixedError('Informe o nome da conta e o valor mensal válido.');
      return;
    }
    setFixedSaving(true);
    try {
      await onSaveFixedCost({
        id: fixedModal?.id ?? makeClientId(),
        user_id: fixedModal?.user_id ?? userId,
        name: fixedName.trim(),
        monthly_amount: amount,
      });
      setFixedModal(undefined);
    } catch (err) {
      setFixedError(err instanceof Error ? err.message : 'Erro ao salvar conta fixa.');
    } finally {
      setFixedSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      if (pendingDelete.kind === 'equipment') await onDeleteEquipment(pendingDelete.item);
      else if (pendingDelete.kind === 'role') await onDeleteLaborRole(pendingDelete.item);
      else await onDeleteFixedCost(pendingDelete.item);
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Resumo em linguagem super simples ("a cada R$ 100 vendidos") */}
      <div className="flex items-start gap-3 rounded-2xl border border-brand-400/25 bg-brand-400/5 px-4 py-3.5 text-xs leading-relaxed text-neutral-200">
        <Info size={16} className="mt-0.5 shrink-0 text-brand-300" />
        {settings.estimated_monthly_revenue > 0 || settings.card_delivery_fee_pct > 0 ? (
          <div>
            <strong className="text-brand-300">Na prática:</strong> hoje, de cada{' '}
            <strong className="text-white">R$ 100,00</strong> que você vende no bar,{' '}
            <strong className="text-brand-300">{formatCurrency(fixedPct)}</strong> vão para pagar as contas
            fixas (aluguel, luz, água...) e{' '}
            <strong className="text-amber-300">{formatCurrency(settings.card_delivery_fee_pct)}</strong> vão
            para a maquininha/delivery. Sobram{' '}
            <strong className="text-emerald-300">{formatCurrency(remainingOf100)}</strong> para pagar os
            ingredientes, a equipe e o seu lucro.
          </div>
        ) : (
          <div>
            <strong className="text-brand-300">Como preencher:</strong> informe abaixo quanto o bar fatura por
            mês, a taxa da maquininha/delivery e suas contas fixas (aluguel, luz, água...). O sistema divide
            esses gastos automaticamente no preço de cada produto.
          </div>
        )}
      </div>

      {/* 1. Parâmetros Financeiros */}
      <Panel
        eyebrow="Números do seu bar"
        title="Faturamento estimado, maquininha e espuma do chopp"
      >
        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="grid items-end gap-4 sm:grid-cols-3">
            <FieldGroup label="Faturamento mensal (R$)">
              <Input
                inputMode="decimal"
                value={revenueInput}
                onChange={(e) => {
                  setRevenueInput(e.target.value);
                  const val = parseDecimal(e.target.value);
                  if (Number.isFinite(val) && val >= 0) {
                    updateLiveSettings({ estimated_monthly_revenue: val });
                  }
                }}
                placeholder="Ex.: 45000"
                className="h-11"
              />
            </FieldGroup>

            <FieldGroup label="Taxa cartão / iFood (%)">
              <Input
                inputMode="decimal"
                value={cardFeeInput}
                onChange={(e) => {
                  setCardFeeInput(e.target.value);
                  const val = parseDecimal(e.target.value);
                  if (Number.isFinite(val) && val >= 0 && val < 100) {
                    updateLiveSettings({ card_delivery_fee_pct: val });
                  }
                }}
                placeholder="Ex.: 4,5"
                className="h-11"
              />
            </FieldGroup>

            <FieldGroup label="Perda de espuma (%)">
              <Input
                inputMode="decimal"
                value={foamLossInput}
                onChange={(e) => {
                  setFoamLossInput(e.target.value);
                  const val = parseDecimal(e.target.value);
                  if (Number.isFinite(val) && val >= 0 && val < 95) {
                    updateLiveSettings({ default_foam_loss_pct: val });
                  }
                }}
                placeholder="10"
                className="h-11"
              />
            </FieldGroup>
          </div>

          <div className="grid gap-3 rounded-2xl border border-border bg-black/35 p-4 sm:grid-cols-3">
            <div>
              <p className="text-[11px] font-semibold text-neutral-400">Soma das contas fixas / mês</p>
              <p className="mt-1 font-serif text-xl font-bold tabular-nums text-ink">
                {formatCurrency(totalFixed)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-neutral-400">Peso das contas fixas</p>
              <p className="mt-1 font-serif text-xl font-bold tabular-nums text-brand-300">
                {formatPercent(fixedPct)}
              </p>
              <p className="text-[11px] text-neutral-500">sobre o faturamento mensal</p>
            </div>
            <div className="flex flex-col justify-between gap-2 sm:items-end">
              <div className="sm:text-right">
                <p className="text-[11px] font-semibold text-neutral-400">Fixos + Cartão/Delivery</p>
                <p className="mt-1 font-serif text-xl font-bold tabular-nums text-amber-300">
                  {formatPercent(combinedPct)}
                </p>
              </div>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={savingSettings}
                className="w-full normal-case sm:w-auto"
              >
                <Save size={14} />
                {savingSettings ? 'Salvando...' : 'Salvar ajustes'}
              </Button>
            </div>
          </div>
        </form>
      </Panel>

      {/* 2. Equipamentos e Equipe */}
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Panel
          eyebrow="Gás, energia e carvão"
          title="Equipamentos do bar e cozinha"
          action={
            <Button variant="outline" size="sm" onClick={() => openEqModal()} className="normal-case">
              <Plus size={14} />
              Equipamento
            </Button>
          }
        >
          <p className="mb-3 text-xs text-neutral-400">
            Quanto custa 1 hora ligada da churrasqueira, chopeira, fritadeira ou fogão.
          </p>
          {equipments.length === 0 ? (
            <p className="py-6 text-center text-sm text-neutral-500">Nenhum equipamento cadastrado.</p>
          ) : (
            <div className="space-y-2.5">
              {equipments.map((eq) => (
                <div
                  key={eq.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-black/30 px-3.5 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-ink">{eq.name}</p>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase',
                          ENERGY_BADGE[eq.energy_type]
                        )}
                      >
                        {eq.energy_type === 'carvao' ? (
                          <Flame size={10} />
                        ) : eq.energy_type === 'energia' ? (
                          <Zap size={10} />
                        ) : (
                          <Wrench size={10} />
                        )}
                        {ENERGY_TYPE_LABELS[eq.energy_type]}
                      </span>
                    </div>
                    <p className="mt-1 text-xs tabular-nums text-neutral-400">
                      <strong className="text-brand-300">{formatCurrency(eq.cost_per_hour)} por hora</strong> ·{' '}
                      {formatCurrency(getEquipmentCostPerMinute(eq))}/min
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEqModal(eq)}
                      aria-label="Editar equipamento"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:bg-brand-400/10 hover:text-brand-300"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDelete({ kind: 'equipment', item: eq })}
                      aria-label="Excluir equipamento"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-red-400 hover:bg-red-500/10"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel
          eyebrow="Equipe"
          title="Funções e Mão de Obra"
          action={
            <Button variant="outline" size="sm" onClick={() => openRoleModal()} className="normal-case">
              <Plus size={14} />
              Função
            </Button>
          }
        >
          <p className="mb-3 text-xs text-neutral-400">
            Informe o salário mensal e as horas — o valor por minuto é calculado automaticamente.
          </p>
          {laborRoles.length === 0 ? (
            <p className="py-6 text-center text-sm text-neutral-500">Nenhuma função cadastrada.</p>
          ) : (
            <div className="space-y-2.5">
              {laborRoles.map((role) => {
                const perMin = getLaborCostPerMinute(role);
                return (
                  <div
                    key={role.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-black/30 px-3.5 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Users size={14} className="shrink-0 text-brand-400" />
                        <p className="truncate font-semibold text-ink">{role.name}</p>
                      </div>
                      <p className="mt-1 text-xs tabular-nums text-neutral-400">
                        {formatCurrency(role.monthly_salary)}/mês · {formatNumberBR(role.monthly_hours)}h no mês
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <div className="text-right">
                        <p className="text-xs font-bold tabular-nums text-brand-300">
                          {perMin.toLocaleString('pt-BR', {
                            style: 'currency',
                            currency: 'BRL',
                            minimumFractionDigits: 3,
                            maximumFractionDigits: 3,
                          })}
                          /min
                        </p>
                        <p className="text-[10px] text-neutral-500">automático</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openRoleModal(role)}
                        aria-label="Editar função"
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:bg-brand-400/10 hover:text-brand-300"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete({ kind: 'role', item: role })}
                        aria-label="Excluir função"
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-red-400 hover:bg-red-500/10"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      </div>

      {/* 3. Contas Fixas Mensais */}
      <Panel
        eyebrow="Contas de todo mês"
        title="Custos Fixos Mensais"
        action={
          <Button variant="outline" size="sm" onClick={() => openFixedModal()} className="normal-case">
            <Plus size={14} />
            Nova conta fixa
          </Button>
        }
      >
        <p className="mb-3 text-xs text-neutral-400">
          Contas que você paga todo mês mesmo se o bar abrir ou fechar: aluguel, luz, água, internet, mesas/cadeiras...
        </p>
        {fixedCosts.length === 0 ? (
          <p className="py-6 text-center text-sm text-neutral-500">
            Cadastre suas contas mensais para ratear automaticamente nos produtos.
          </p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {fixedCosts.map((cost) => {
              const share = totalFixed > 0 ? (cost.monthly_amount / totalFixed) * 100 : 0;
              return (
                <div
                  key={cost.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border bg-black/30 px-3.5 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Building2 size={14} className="shrink-0 text-neutral-500" />
                      <p className="truncate text-sm font-semibold text-ink">{cost.name}</p>
                    </div>
                    <p className="mt-1 text-xs font-bold tabular-nums text-brand-300">
                      {formatCurrency(cost.monthly_amount)}
                      <span className="ml-1.5 font-normal text-neutral-500">
                        ({formatPercent(share, 0)} das contas)
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => openFixedModal(cost)}
                      aria-label="Editar custo fixo"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:bg-brand-400/10 hover:text-brand-300"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDelete({ kind: 'fixed', item: cost })}
                      aria-label="Excluir custo fixo"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-red-400 hover:bg-red-500/10"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      {/* Modal Equipamento */}
      {eqModal !== undefined && (
        <Modal
          onClose={() => setEqModal(undefined)}
          title={eqModal ? 'Editar equipamento' : 'Novo equipamento'}
          subtitle="Equipamentos"
          size="md"
          footer={
            <ModalFooter>
              <Button variant="secondary" size="md" onClick={() => setEqModal(undefined)} className="normal-case">
                Cancelar
              </Button>
              <Button type="submit" form="pricing-eq-form" variant="primary" size="md" disabled={eqSaving} className="normal-case">
                {eqSaving ? 'Salvando...' : 'Salvar'}
              </Button>
            </ModalFooter>
          }
        >
          <form id="pricing-eq-form" onSubmit={submitEquipment} className="space-y-4">
            <ModalSection>
              <div className="space-y-3">
                <FieldGroup label="Nome do equipamento">
                  <Input
                    value={eqName}
                    onChange={(e) => setEqName(e.target.value)}
                    placeholder="Ex.: Churrasqueira a carvão, Chopeira, Fritadeira"
                    required
                  />
                </FieldGroup>
                <div className="grid items-end gap-3 sm:grid-cols-2">
                  <FieldGroup label="Tipo de energia">
                    <Select
                      value={eqType}
                      onChange={(e) => setEqType(e.target.value as EquipmentEnergyType)}
                      className="h-11"
                    >
                      <option value="carvao">Carvão</option>
                      <option value="energia">Energia elétrica</option>
                      <option value="gas">Gás</option>
                    </Select>
                  </FieldGroup>
                  <FieldGroup label="Custo por hora (R$)">
                    <Input
                      inputMode="decimal"
                      value={eqCostHour}
                      onChange={(e) => setEqCostHour(e.target.value)}
                      placeholder="Ex.: 4,50"
                      className="h-11"
                      required
                    />
                  </FieldGroup>
                </div>
                <p className="text-[11px] text-neutral-500">
                  Dica: se um saco de carvão de R$ 32 dura 7 horas de churrasco, coloque ~R$ 4,50/hora.
                </p>
              </div>
            </ModalSection>
            {eqError && <ModalAlert variant="error">{eqError}</ModalAlert>}
          </form>
        </Modal>
      )}

      {/* Modal Função */}
      {roleModal !== undefined && (
        <Modal
          onClose={() => setRoleModal(undefined)}
          title={roleModal ? 'Editar função' : 'Nova função da equipe'}
          subtitle="Mão de obra"
          size="md"
          footer={
            <ModalFooter>
              <Button variant="secondary" size="md" onClick={() => setRoleModal(undefined)} className="normal-case">
                Cancelar
              </Button>
              <Button type="submit" form="pricing-role-form" variant="primary" size="md" disabled={roleSaving} className="normal-case">
                {roleSaving ? 'Salvando...' : 'Salvar'}
              </Button>
            </ModalFooter>
          }
        >
          <form id="pricing-role-form" onSubmit={submitRole} className="space-y-4">
            <ModalSection>
              <div className="space-y-3">
                <FieldGroup label="Cargo / Função">
                  <Input
                    value={roleName}
                    onChange={(e) => setRoleName(e.target.value)}
                    placeholder="Ex.: Churrasqueiro, Auxiliar, Garçom, Caixa"
                    required
                  />
                </FieldGroup>
                <div className="grid items-end gap-3 sm:grid-cols-2">
                  <FieldGroup label="Salário mensal (R$)">
                    <Input
                      inputMode="decimal"
                      value={roleSalary}
                      onChange={(e) => setRoleSalary(e.target.value)}
                      placeholder="Ex.: 2400,00"
                      className="h-11"
                      required
                    />
                  </FieldGroup>
                  <FieldGroup label="Horas no mês">
                    <Input
                      inputMode="decimal"
                      value={roleHours}
                      onChange={(e) => setRoleHours(e.target.value)}
                      placeholder="220"
                      className="h-11"
                      required
                    />
                  </FieldGroup>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-brand-400/30 bg-brand-400/10 px-3.5 py-2.5">
                  <span className="text-xs text-neutral-300">Valor de 1 minuto de trabalho</span>
                  <span className="font-serif text-lg font-bold tabular-nums text-white">
                    {previewCostPerMin.toLocaleString('pt-BR', {
                      style: 'currency',
                      currency: 'BRL',
                      minimumFractionDigits: 3,
                      maximumFractionDigits: 3,
                    })}
                    /min
                  </span>
                </div>
              </div>
            </ModalSection>
            {roleError && <ModalAlert variant="error">{roleError}</ModalAlert>}
          </form>
        </Modal>
      )}

      {/* Modal Custo Fixo */}
      {fixedModal !== undefined && (
        <Modal
          onClose={() => setFixedModal(undefined)}
          title={fixedModal ? 'Editar conta fixa' : 'Nova conta fixa mensal'}
          subtitle="Custos fixos"
          size="md"
          footer={
            <ModalFooter>
              <Button variant="secondary" size="md" onClick={() => setFixedModal(undefined)} className="normal-case">
                Cancelar
              </Button>
              <Button type="submit" form="pricing-fixed-form" variant="primary" size="md" disabled={fixedSaving} className="normal-case">
                {fixedSaving ? 'Salvando...' : 'Salvar'}
              </Button>
            </ModalFooter>
          }
        >
          <form id="pricing-fixed-form" onSubmit={submitFixed} className="space-y-4">
            <ModalSection>
              <div className="space-y-3">
                <FieldGroup label="Nome da conta">
                  <Input
                    value={fixedName}
                    onChange={(e) => setFixedName(e.target.value)}
                    placeholder="Ex.: Aluguel, Luz, Água, Internet, Mesas/cadeiras"
                    required
                  />
                </FieldGroup>
                <FieldGroup label="Valor por mês (R$)">
                  <Input
                    inputMode="decimal"
                    value={fixedAmount}
                    onChange={(e) => setFixedAmount(e.target.value)}
                    placeholder="Ex.: 3500,00"
                    required
                  />
                </FieldGroup>
              </div>
            </ModalSection>
            {fixedError && <ModalAlert variant="error">{fixedError}</ModalAlert>}
          </form>
        </Modal>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Confirmar exclusão"
        description={
          pendingDelete
            ? `Excluir "${pendingDelete.item.name}"? Todos os produtos relacionados serão recalculados automaticamente.`
            : ''
        }
        confirmLabel="Excluir"
        confirming={deleting}
        destructive
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
