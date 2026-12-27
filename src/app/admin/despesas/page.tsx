import { createClient } from '@/lib/supabase/server';
import { fetchAllRows } from '@/lib/data/fetch-all-rows';
import { getActiveStore } from '@/lib/data/get-store';
import { ExpenseManager } from '@/components/admin/ExpenseManager';

export const revalidate = 0;

export default async function DespesasPage() {
  const store = await getActiveStore();
  if (!store) return <p className="p-6">Empresa não configurada.</p>;

  const supabase = await createClient();
  const [{ data: categories }, expenses] = await Promise.all([
    supabase.from('expense_categories').select('id,name').eq('store_id', store.id).order('name'),
    fetchAllRows<{
      id: string;
      description: string;
      amount: number;
      due_date: string;
      paid_at: string | null;
      recurrence: string;
      expense_type: string;
      expense_categories: { name: string } | { name: string }[] | null;
    }>((from, to) =>
      supabase
        .from('expenses')
        .select('id,description,amount,due_date,paid_at,recurrence,expense_type,expense_categories(name)', {
          count: 'exact',
        })
        .eq('store_id', store.id)
        .order('due_date', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to)
    ),
  ]);

  return <ExpenseManager storeId={store.id} categories={categories ?? []} expenses={expenses} />;
}