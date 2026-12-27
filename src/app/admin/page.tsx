import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { fetchAllRows } from '@/lib/data/fetch-all-rows';
import { getActiveStore } from '@/lib/data/get-store';
import { FinancialDashboard } from '@/components/admin/FinancialDashboard';
import { WAITER_HOME, isWaiterRole } from '@/lib/auth/roles';
import { currentMonthKey } from '@/lib/utils/format';

export const revalidate = 0;

export default async function AdminDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single();
    if (isWaiterRole(profile?.role)) redirect(WAITER_HOME);
  }

  const store = await getActiveStore();
  if (!store) return <p className="p-6 text-sm text-neutral-500">Loja não configurada.</p>;
  const month = currentMonthKey();

  try {
    const [sales, expenses, receivables, { data: products }, { data: goals }] = await Promise.all([
      fetchAllRows<{ total_amount: number; net_profit: number; occurred_at: string }>((from, to) =>
        supabase
          .from('sales')
          .select('total_amount,net_profit,occurred_at', { count: 'exact' })
          .eq('store_id', store.id)
          .order('occurred_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to)
      ),
      fetchAllRows<{ amount: number; paid_at: string | null; due_date: string }>((from, to) =>
        supabase
          .from('expenses')
          .select('amount,paid_at,due_date', { count: 'exact' })
          .eq('store_id', store.id)
          .order('due_date', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to)
      ),
      fetchAllRows<{ amount: number; due_date: string; received_at: string | null }>((from, to) =>
        supabase
          .from('receivables')
          .select('amount,due_date,received_at,sales!inner(store_id)', { count: 'exact' })
          .eq('sales.store_id', store.id)
          .order('due_date', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to)
      ).catch(() => []),
      supabase
        .from('products')
        .select('id,name,stock_quantity,reorder_level')
        .eq('store_id', store.id)
        .order('stock_quantity'),
      supabase
        .from('financial_goals')
        .select('goal_type,amount')
        .eq('store_id', store.id)
        .eq('month', month),
    ]);

    return (
      <FinancialDashboard
        sales={sales}
        expenses={expenses}
        receivables={receivables}
        lowStock={(products ?? []).filter((product) => product.stock_quantity <= product.reorder_level)}
        goals={goals ?? []}
      />
    );
  } catch {
    return (
      <p className="p-6 text-sm text-neutral-500">
        Execute as migrações em <code>supabase/</code> no SQL Editor do Supabase para ativar a gestão financeira.
      </p>
    );
  }
}
