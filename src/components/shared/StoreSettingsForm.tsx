'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { FieldGroup, Input, Select } from '@/components/ui/input';
import { Panel } from '@/components/ui/page-layout';
import { StoreImageUpload } from '@/components/ui/store-image-upload';
import { removeStoreImage } from '@/lib/storage/store-images';
import type { StoreSettings } from '@/lib/types/database';

export function StoreSettingsForm({ store }: { store: StoreSettings }) {
  const supabase = createClient();
  const router = useRouter();
  const committedLogoRef = useRef(store.logo_url ?? '');
  const logoOrphansRef = useRef<string[]>([]);
  const [form, setForm] = useState({
    name: store.name,
    tagline: store.tagline ?? '',
    logo_url: store.logo_url ?? '',
    banner_url: store.banner_url ?? '',
    phone: store.phone ?? '',
    address_street: store.address_street ?? '',
    address_city: store.address_city ?? '',
    address_state: store.address_state ?? '',
    delivery_fee_type: store.delivery_fee_type,
    delivery_fee_fixed: store.delivery_fee_fixed,
    delivery_fee_per_km: store.delivery_fee_per_km,
    min_order_value: store.min_order_value,
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof typeof form>(key: K) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const setLogoUrl = (url: string) => {
    setForm((f) => {
      const previous = f.logo_url.trim();
      const committed = committedLogoRef.current.trim();
      // Uploads intermediários no bucket brand/ (ainda não salvos) podem ser limpos após o save.
      if (
        previous &&
        previous !== url &&
        previous !== committed &&
        previous.includes('/brand/') &&
        !logoOrphansRef.current.includes(previous)
      ) {
        logoOrphansRef.current.push(previous);
      }
      return { ...f, logo_url: url };
    });
  };

  const handleSave = async () => {
    if (saving) return;
    if (!form.name.trim()) {
      setError('Informe o nome da loja.');
      return;
    }
    if (
      form.delivery_fee_fixed < 0 ||
      form.delivery_fee_per_km < 0 ||
      form.min_order_value < 0 ||
      !Number.isFinite(form.delivery_fee_fixed) ||
      !Number.isFinite(form.delivery_fee_per_km) ||
      !Number.isFinite(form.min_order_value)
    ) {
      setError('Taxas de entrega e pedido mínimo devem ser maiores ou iguais a zero.');
      return;
    }

    setSaving(true);
    setSaved(false);
    setError(null);

    const nextLogo = form.logo_url.trim() || null;
    const previousLogo = committedLogoRef.current.trim() || null;

    const { data, error: saveError } = await supabase
      .from('store_settings')
      .update({
        ...form,
        name: form.name.trim(),
        tagline: form.tagline.trim() || null,
        logo_url: nextLogo,
        banner_url: form.banner_url.trim() || null,
        phone: form.phone.trim() || null,
        address_street: form.address_street.trim() || null,
        address_city: form.address_city.trim() || null,
        address_state: form.address_state.trim() || null,
      })
      .eq('id', store.id)
      .select('id');

    setSaving(false);
    if (saveError || !data || data.length === 0) {
      setError('Não foi possível salvar. Verifique se sua conta tem permissão de administrador.');
      return;
    }

    if (previousLogo && previousLogo !== nextLogo) {
      void removeStoreImage(supabase, previousLogo);
    }
    for (const orphan of logoOrphansRef.current) {
      if (orphan !== nextLogo) void removeStoreImage(supabase, orphan);
    }
    logoOrphansRef.current = [];
    committedLogoRef.current = nextLogo ?? '';

    setSaved(true);
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <Panel title="Identidade" eyebrow="Estabelecimento">
        <p className="mb-4 text-xs text-neutral-500">
          Nome, frase de efeito e imagens usadas na hero e no cabeçalho do site.
        </p>
        <div className="space-y-4">
          <FieldGroup label="Nome da loja">
            <Input value={form.name} onChange={set('name')} required />
          </FieldGroup>
          <FieldGroup label="Tagline (frase curta da hero)">
            <Input
              value={form.tagline}
              onChange={set('tagline')}
              placeholder="Ex: Sabor de verdade, entregue rápido."
            />
          </FieldGroup>
          <StoreImageUpload storeId={store.id} value={form.logo_url} onChange={setLogoUrl} />
          <FieldGroup label="URL do banner (hero)">
            <Input value={form.banner_url} onChange={set('banner_url')} placeholder="https://..." />
          </FieldGroup>
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Panel title="Contato e endereço" eyebrow="Localização">
          <p className="mb-4 text-xs text-neutral-500">
            Mostrado para os clientes e usado pela equipe para localizar a loja.
          </p>
          <div className="space-y-4">
            <FieldGroup label="Telefone / WhatsApp">
              <Input value={form.phone} onChange={set('phone')} placeholder="(11) 99999-9999" />
            </FieldGroup>
            <FieldGroup label="Endereço (rua e número)">
              <Input value={form.address_street} onChange={set('address_street')} />
            </FieldGroup>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FieldGroup label="Cidade">
                <Input value={form.address_city} onChange={set('address_city')} />
              </FieldGroup>
              <FieldGroup label="Estado (UF)">
                <Input
                  value={form.address_state}
                  maxLength={2}
                  onChange={(e) => setForm((f) => ({ ...f, address_state: e.target.value.toUpperCase() }))}
                />
              </FieldGroup>
            </div>
          </div>
        </Panel>

        <Panel title="Entrega" eyebrow="Delivery">
          <p className="mb-4 text-xs text-neutral-500">
            Como a taxa de entrega é calculada e o valor mínimo para fechar um pedido.
          </p>
          <div className="space-y-4">
            <FieldGroup label="Tipo de taxa de entrega">
              <Select
                value={form.delivery_fee_type}
                onChange={(e) => setForm((f) => ({ ...f, delivery_fee_type: e.target.value as 'fixed' | 'per_km' }))}
              >
                <option value="fixed">Taxa fixa</option>
                <option value="per_km">Por km</option>
              </Select>
            </FieldGroup>

            {form.delivery_fee_type === 'fixed' ? (
              <div className="animate-fade-in">
                <FieldGroup label="Taxa fixa (R$)">
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.delivery_fee_fixed}
                    onChange={(e) => setForm((f) => ({ ...f, delivery_fee_fixed: Number(e.target.value) }))}
                  />
                </FieldGroup>
              </div>
            ) : (
              <div className="animate-fade-in">
                <FieldGroup label="Valor por km (R$)">
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.delivery_fee_per_km}
                    onChange={(e) => setForm((f) => ({ ...f, delivery_fee_per_km: Number(e.target.value) }))}
                  />
                </FieldGroup>
              </div>
            )}

            <FieldGroup label="Pedido mínimo (R$)">
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.min_order_value}
                onChange={(e) => setForm((f) => ({ ...f, min_order_value: Number(e.target.value) }))}
              />
            </FieldGroup>
          </div>
        </Panel>
      </div>

      {error && <p className="text-sm text-red-400 animate-fade-in">{error}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="primary" size="lg" onClick={handleSave} disabled={saving}>
          {saving ? 'Salvando...' : 'Salvar configurações da loja'}
        </Button>
        {saved && <p className="text-xs font-medium text-brand-300 animate-fade-in">Configurações salvas com sucesso.</p>}
      </div>
    </div>
  );
}
