import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getActiveStore } from '@/lib/data/get-store';
import { BRAND } from '@/lib/brand';
import { loadUserPricingDataset } from '@/lib/pricing/repository';
import { SmartPricingClient } from '@/components/admin/pricing/SmartPricingClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function PrecificacaoPage() {
  const supabase = await createClient();
  const [{ data: userData }, store] = await Promise.all([
    supabase.auth.getUser(),
    getActiveStore(),
  ]);

  const user = userData.user;
  if (!user) {
    redirect('/entrar?redirect=/admin/precificacao');
  }

  const loaded = await loadUserPricingDataset(supabase, user.id);

  return (
    <SmartPricingClient
      userId={user.id}
      storeName={store?.name ?? BRAND.name}
      initialDataset={loaded.dataset}
      persistenceMode={loaded.persistenceMode}
      migrationMissing={loaded.migrationMissing}
      initialError={loaded.errorMessage}
    />
  );
}
