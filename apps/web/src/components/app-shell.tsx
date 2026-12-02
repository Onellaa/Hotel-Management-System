'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTheme } from 'next-themes';
import {
  LayoutDashboard,
  CalendarDays,
  BedDouble,
  Tags,
  ShieldCheck,
  CheckCircle2,
  Bell,
  Search,
  Sun,
  Moon,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Building2,
  Leaf,
  Menu,
  X,
  Users,
  DoorOpen,
  Receipt,
  Sparkles,
  ConciergeBell,
  ShoppingCart,
  Package,
  BarChart3,
  Bot,
  Globe,
  Layers,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from './providers';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Badge, Button, Input } from './ui/primitives';

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, perm: 'dashboard:view' },
      { href: '/assistant', label: 'AI Assistant', icon: Bot, perm: 'dashboard:view' },
    ],
  },
  {
    label: 'Hotel Operations',
    items: [
      { href: '/front-office', label: 'Front Office', icon: DoorOpen, perm: 'reservations:view' },
      { href: '/reservations', label: 'Reservations', icon: CalendarDays, perm: 'reservations:view' },
      { href: '/inventory', label: 'Room Inventory', icon: BedDouble, perm: 'inventory:view' },
      { href: '/guests', label: 'Guests & CRM', icon: Users, perm: 'guests:view' },
      { href: '/housekeeping', label: 'Housekeeping', icon: Sparkles, perm: 'housekeeping:view' },
      { href: '/services', label: 'Guest Services', icon: ConciergeBell, perm: 'reservations:view' },
    ],
  },
  {
    label: 'Revenue & Finance',
    items: [
      { href: '/rates', label: 'Rate Management', icon: Tags, perm: 'rates:view' },
      { href: '/billing', label: 'Billing & Payments', icon: Receipt, perm: 'billing:view' },
      { href: '/purchasing', label: 'Expenses & Purchasing', icon: ShoppingCart, perm: 'finance:reports:view' },
      { href: '/consumables', label: 'Food & Supplies', icon: Package, perm: 'inventory:view' },
      { href: '/reports', label: 'Financial Reports', icon: BarChart3, perm: 'finance:reports:view' },
    ],
  },
  {
    label: 'Enterprise & System',
    items: [
      { href: '/integrations', label: 'Channel Manager', icon: Globe, perm: 'inventory:view' },
      { href: '/multi-property', label: 'Multi-Property BI', icon: Layers, perm: 'dashboard:financial:view' },
      { href: '/approvals', label: 'Approvals', icon: CheckCircle2, perm: 'approvals:view' },
      { href: '/admin', label: 'Administration', icon: ShieldCheck, perm: 'users:view' },
    ],
  },
];

export function AppShell({
  title,
  breadcrumb,
  actions,
  children,
}: {
  title: string;
  breadcrumb?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, loading, logout, switchProperty, hasPermission } = useAuth();
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const [notifications, setNotifications] = useState<any[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any | null>(null);

  useEffect(() => {
    if (!user) return;
    apiFetch('/notifications').then(setNotifications).catch(() => {});
  }, [user, pathname]);

  useEffect(() => {
    if (searchQuery.trim().length < 2) {
      setSearchResults(null);
      return;
    }
    const t = setTimeout(() => {
      apiFetch(`/search?q=${encodeURIComponent(searchQuery.trim())}`)
        .then(setSearchResults)
        .catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [searchQuery]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="surface-3d flex items-center gap-3.5 rounded-2xl px-7 py-5 text-sm font-medium text-foreground">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl btn-3d-primary text-white">
            <Leaf className="h-5 w-5 animate-pulse" />
          </div>
          <div>
            <div className="font-serif text-base font-semibold text-primary">Mud &amp; Leaf</div>
            <div className="text-xs text-muted-foreground">Preparing your sanctuary workspace...</div>
          </div>
        </div>
      </div>
    );
  }

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const visibleGroups = NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => hasPermission(i.perm)),
  })).filter((g) => g.items.length > 0);

  const markNotifRead = async (id: string) => {
    await apiFetch(`/notifications/${id}/read`, { method: 'PATCH' });
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
    );
  };

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Floating 3D Desktop Sidebar */}
      <aside
        className={cn(
          'hidden md:flex flex-col sticky top-3 h-[calc(100vh-1.5rem)] m-3 mr-0 rounded-3xl surface-3d transition-all duration-300 overflow-hidden',
          collapsed ? 'w-[82px]' : 'w-[280px]',
        )}
      >
        {/* Brand Header */}
        <div className="flex h-20 items-center justify-between border-b border-border/60 px-5 shrink-0">
          <Link href="/dashboard" className="flex items-center gap-3 overflow-hidden">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl btn-3d-primary text-white">
              <Leaf className="h-5 w-5" />
            </div>
            {!collapsed && (
              <div className="truncate">
                <div className="font-serif text-lg font-semibold tracking-tight text-primary">
                  Mud &amp; Leaf
                </div>
                <div className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                  Sanctuary PMS
                </div>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            className="rounded-xl p-2 text-muted-foreground hover:bg-muted/80 hover:text-foreground transition-colors"
            aria-label="Toggle sidebar"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        {/* Property Selector */}
        {!collapsed && (
          <div className="border-b border-border/60 px-4 py-3.5 shrink-0">
            <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <Building2 className="h-3.5 w-3.5 text-accent" />
              Active Property
            </label>
            <select
              value={user.activePropertyId}
              onChange={(e) => switchProperty(e.target.value)}
              className="w-full rounded-xl border border-input bg-background/80 px-3 py-2 text-xs font-medium shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {user.properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.code})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Grouped Navigation */}
        <nav className="flex-1 overflow-y-auto px-3.5 py-4 space-y-5">
          {visibleGroups.map((group) => (
            <div key={group.label} className="space-y-1">
              {!collapsed && (
                <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/80">
                  {group.label}
                </div>
              )}
              {group.items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150',
                      active
                        ? 'btn-3d-primary text-white'
                        : 'text-muted-foreground hover:bg-muted/75 hover:text-foreground hover:translate-x-0.5',
                      collapsed && 'justify-center px-0',
                    )}
                    title={collapsed ? item.label : undefined}
                  >
                    <Icon className="h-[18px] w-[18px] shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Footer Profile & Booking Website Shortcut */}
        <div className="border-t border-border/60 p-3.5 space-y-2.5 shrink-0 bg-muted/20">
          {!collapsed && (
            <>
              <Link
                href="/book"
                target="_blank"
                className="flex items-center justify-between rounded-xl border border-accent/35 bg-accent/10 px-3.5 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-accent/20 transition-colors"
              >
                <span>Guest Booking Site</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
              <div className="flex items-center gap-3 rounded-xl bg-card/80 border border-border/60 px-3 py-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 font-serif text-sm font-bold text-primary">
                  {user.fullName.charAt(0)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold">{user.fullName}</div>
                  <div className="truncate text-[11px] text-muted-foreground">{user.roleName}</div>
                </div>
              </div>
            </>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={logout}
            className={cn('w-full justify-start text-muted-foreground hover:text-destructive', collapsed && 'justify-center px-0')}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </Button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="w-72 surface-3d p-5 flex flex-col h-full overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-border">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg btn-3d-primary text-white">
                  <Leaf className="h-4 w-4" />
                </div>
                <span className="font-serif text-lg font-semibold text-primary">Mud &amp; Leaf</span>
              </div>
              <button onClick={() => setMobileOpen(false)} aria-label="Close navigation" className="p-1.5 rounded-lg hover:bg-muted">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="mt-4 flex-1 space-y-5">
              {visibleGroups.map((group) => (
                <div key={group.label} className="space-y-1">
                  <div className="px-3 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                    {group.label}
                  </div>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium',
                          active ? 'btn-3d-primary text-white' : 'text-muted-foreground hover:bg-muted',
                        )}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              ))}
            </nav>
            <Button variant="outline" size="sm" onClick={logout} className="mt-4">
              <LogOut className="h-4 w-4" /> Sign Out
            </Button>
          </div>
          <div className="flex-1 bg-black/45 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Floating 3D Header */}
        <header className="sticky top-3 z-30 mx-4 md:mx-6 mt-3 flex h-[72px] items-center justify-between gap-4 rounded-2xl surface-3d px-5 md:px-6">
          <div className="flex items-center gap-3.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="md:hidden rounded-xl p-2 hover:bg-muted"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="truncate">
              <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Mud &amp; Leaf / {breadcrumb || title}
              </div>
              <h1 className="truncate font-serif text-xl font-semibold tracking-tight text-foreground">
                {title}
              </h1>
            </div>
            {user.activeProperty.isDemoData && (
              <Badge variant="gold" className="hidden lg:inline-flex">
                Demo Sanctuary
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-3">
            {/* Spacious Global Search */}
            <div className="relative hidden sm:block w-60 lg:w-80">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search booking, guest, room..."
                className="pl-10 h-10 text-sm rounded-xl"
              />
              {searchResults && (
                <div className="absolute right-0 mt-2 w-88 rounded-2xl surface-3d p-4 shadow-2xl z-50 text-sm">
                  <div className="flex justify-between items-center mb-2.5">
                    <span className="font-semibold text-muted-foreground uppercase tracking-wider text-[11px]">
                      Quick Search Results
                    </span>
                    <button onClick={() => { setSearchQuery(''); setSearchResults(null); }} className="text-muted-foreground hover:text-foreground">
                      ✕
                    </button>
                  </div>
                  {searchResults.reservations?.length === 0 &&
                  searchResults.guests?.length === 0 &&
                  searchResults.rooms?.length === 0 ? (
                    <p className="text-muted-foreground py-3 text-center text-xs">No matching records found.</p>
                  ) : (
                    <div className="space-y-1.5 max-h-72 overflow-y-auto">
                      {searchResults.reservations?.map((r: any) => (
                        <Link
                          key={r.id}
                          href="/reservations"
                          onClick={() => setSearchResults(null)}
                          className="block rounded-xl p-2.5 hover:bg-muted/70 transition-colors"
                        >
                          <div className="font-semibold text-sm">{r.reservationCode}</div>
                          <div className="text-xs text-muted-foreground">
                            {r.guest?.firstName} {r.guest?.lastName} · {r.status}
                          </div>
                        </Link>
                      ))}
                      {searchResults.rooms?.map((rm: any) => (
                        <Link
                          key={rm.id}
                          href="/inventory"
                          onClick={() => setSearchResults(null)}
                          className="block rounded-xl p-2.5 hover:bg-muted/70 transition-colors"
                        >
                          <div className="font-semibold text-sm">Room {rm.roomNumber}</div>
                          <div className="text-xs text-muted-foreground">{rm.roomCategory?.name}</div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Theme Toggle */}
            <Button
              variant="outline"
              size="icon"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            {/* Notifications */}
            <div className="relative">
              <Button
                variant="outline"
                size="icon"
                onClick={() => setNotifOpen(!notifOpen)}
                aria-label="Notifications"
                className="relative"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full btn-3d-gold text-[10px] font-bold">
                    {unreadCount}
                  </span>
                )}
              </Button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-88 rounded-2xl surface-3d p-4 shadow-2xl z-50">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-sm font-semibold">Notification Centre</span>
                    <button onClick={() => setNotifOpen(false)} className="text-xs text-muted-foreground hover:text-foreground">
                      Close
                    </button>
                  </div>
                  <div className="max-h-80 space-y-2 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        All caught up — no notifications.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => markNotifRead(n.id)}
                          className={cn(
                            'cursor-pointer rounded-xl border p-3 text-xs transition-all hover:-translate-y-0.5',
                            n.isRead ? 'border-border bg-background/40 opacity-75' : 'border-primary/25 bg-primary/5 shadow-sm',
                          )}
                        >
                          <div className="font-semibold text-sm">{n.title}</div>
                          <p className="mt-1 text-muted-foreground leading-relaxed">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Generous Page Body */}
        <main className="flex-1 px-4 md:px-6 lg:px-8 py-6 lg:py-8 space-y-8 max-w-[1600px] w-full mx-auto">
          {actions && (
            <div className="surface-3d rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
              {actions}
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
