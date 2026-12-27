'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import clsx from 'clsx';
import { BarChart3, Calculator, LayoutGrid, LogOut, Printer, Receipt, Scale, Wallet } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { StoreLogo } from '@/components/shared/StoreLogo';
import { isFullAdminRole, isWaiterRole } from '@/lib/auth/roles';
import { subscribeOverlayLock } from '@/lib/ui/overlay-lock';
import type { UserRole } from '@/lib/types/database';
import { IconOverview, IconOrders, IconMenuBook, IconStock, IconSettings } from './AdminDockIcons';
import { MobileAdminDock } from './MobileAdminDock';
import { MobileAdminHeader } from './MobileAdminHeader';

const NAV_LINKS = [
  { href: '/admin', label: 'Visão geral', shortLabel: 'Início', icon: IconOverview },
  { href: '/admin/pdv', label: 'Vendas e mesas', shortLabel: 'Vendas', icon: IconOrders },
  { href: '/admin/caixa', label: 'Caixa', shortLabel: 'Caixa', icon: Wallet },
  { href: '/admin/cardapio', label: 'Cardápio', shortLabel: 'Menu', icon: IconMenuBook },
  { href: '/admin/precificacao', label: 'Precificação', shortLabel: 'Precificação', icon: Calculator },
  { href: '/admin/mesas', label: 'Mesas', shortLabel: 'Mesas', icon: LayoutGrid },
  { href: '/admin/inventario', label: 'Inventário', shortLabel: 'Estoque', icon: IconStock },
  { href: '/admin/despesas', label: 'Despesas', shortLabel: 'Despesas', icon: Receipt },
  { href: '/admin/cotacao', label: 'Cotação', shortLabel: 'Cotação', icon: Scale },
  { href: '/admin/relatorios', label: 'Relatórios', shortLabel: 'Relatórios', icon: BarChart3 },
  { href: '/admin/impressao', label: 'Impressão', shortLabel: 'Imprimir', icon: Printer },
  { href: '/admin/configuracoes', label: 'Taxas e ajustes', shortLabel: 'Ajustes', icon: IconSettings },
];

interface Props {
  userEmail: string;
  role: UserRole;
  homeHref: string;
  storeName: string;
  logoUrl?: string | null;
  children: React.ReactNode;
}

export function AdminShell({ userEmail, role, homeHref, storeName, logoUrl, children }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const mainRef = useRef<HTMLElement>(null);
  const [overlayOpen, setOverlayOpen] = useState(false);

  useEffect(() => subscribeOverlayLock((count) => setOverlayOpen(count > 0)), []);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  const isActive = (href: string) => (href === '/admin' ? pathname === href : pathname.startsWith(href));
  const links = isWaiterRole(role) ? NAV_LINKS.filter((link) => link.href === '/admin/pdv') : NAV_LINKS;
  const subtitle = isWaiterRole(role) ? 'Operação de mesas' : 'Gestão do negócio';
  const roleLabel = isWaiterRole(role) ? 'Garçom' : isFullAdminRole(role) ? 'Admin' : 'Operador';

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/');
    router.refresh();
  };

  return (
    <div className="flex h-[100dvh] overflow-hidden bg-black text-ink print:h-auto print:overflow-visible print:bg-white">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[17rem] flex-col border-r border-white/5 bg-black print:hidden md:flex">
        <div className="flex h-full flex-col overflow-hidden p-4">
          <Link href={homeHref} className="mb-4 shrink-0 rounded-2xl p-1.5 transition-colors hover:bg-white/5">
            <span className="flex items-center gap-3">
              <StoreLogo logoUrl={logoUrl} name={storeName} size="sm" />
              <span className="min-w-0">
                <span className="block font-display text-lg leading-tight text-white sm:text-xl">{storeName}</span>
                <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-300">
                  {subtitle}
                </span>
              </span>
            </span>
          </Link>

          <p className="mb-2 shrink-0 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-neutral-500">Menu</p>
          <nav className="min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-y-contain pr-1">
            {links.map((link) => {
              const Icon = link.icon;
              const active = isActive(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={clsx(
                    'flex items-center gap-2.5 rounded-xl border-l-[3px] px-2.5 py-1.5 text-sm transition-all duration-150',
                    active
                      ? 'nav-item-active'
                      : 'border-transparent font-medium text-neutral-400 hover:border-white/20 hover:bg-white/5 hover:text-white'
                  )}
                >
                  <span
                    className={clsx(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                      active ? 'bg-brand-400/20 text-brand-300' : 'text-neutral-500'
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="truncate">{link.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="mt-3 shrink-0 space-y-2.5 border-t border-white/10 pt-3.5">
            <div className="rounded-xl bg-white/5 px-3 py-2.5">
              <p className="truncate text-xs font-medium text-neutral-300" title={userEmail}>
                {userEmail}
              </p>
              <span className="mt-1.5 inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-brand-300">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-400 opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-400" />
                </span>
                {roleLabel}
              </span>
            </div>
            <button
              onClick={handleLogout}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-bold text-neutral-400 transition-all hover:border-red-400/40 hover:bg-red-500/10 hover:text-red-300"
            >
              <LogOut size={14} />
              Sair da conta
            </button>
          </div>
        </div>
      </aside>

      <div className="print:hidden">
        <MobileAdminHeader
          onLogout={handleLogout}
          scrollRootRef={mainRef}
          homeHref={homeHref}
          storeName={storeName}
          logoUrl={logoUrl}
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden md:pl-[17rem] print:overflow-visible print:pl-0">
        <main
          ref={mainRef}
          className={clsx(
            'min-h-0 flex-1 overscroll-y-contain pt-[calc(3rem+env(safe-area-inset-top,0px))] pb-[calc(5.75rem+env(safe-area-inset-bottom,0px))] sm:pt-[calc(3.5rem+env(safe-area-inset-top,0px))] md:pt-0 md:pb-0 print:overflow-visible print:p-0',
            overlayOpen ? 'overflow-hidden' : 'overflow-y-auto'
          )}
        >
          {children}
        </main>
      </div>

      <div className="print:hidden">
        <MobileAdminDock role={role} />
      </div>
    </div>
  );
}
