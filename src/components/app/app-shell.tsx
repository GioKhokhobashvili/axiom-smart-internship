import { useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Boxes,
  ChevronLeft,
  ChevronRight,
  CircleGauge,
  Cpu,
  FlaskConical,
  Home,
  LayoutGrid,
  Menu,
  MessageSquare,
  Plug,
  Settings,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { LanguageToggle } from "@/components/language-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { WorkspaceOnboarding } from "@/components/app/workspace-onboarding";
import {
  WorkspaceProvider,
  useWorkspace,
  type Workspace,
} from "@/components/app/workspace-provider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLanguage } from "@/components/language-provider";
import { getWorkspaceBootstrap } from "@/lib/workspace.functions";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import type { TranslationKey } from "@/lib/i18n";

const navigation = [
  { to: "/dashboard", label: "nav.overview", icon: CircleGauge },
  { to: "/assistants", label: "nav.assistants", icon: Bot },
  { to: "/knowledge", label: "nav.knowledge", icon: BookOpen },
  { to: "/playground", label: "nav.playground", icon: FlaskConical },
  { to: "/robot", label: "nav.robot", icon: Cpu },
  { to: "/devices", label: "nav.devices", icon: Boxes },
  { to: "/conversations", label: "nav.conversations", icon: MessageSquare },
  { to: "/analytics", label: "nav.analytics", icon: BarChart3 },
  { to: "/integrations", label: "nav.integrations", icon: Plug },
  { to: "/settings", label: "nav.settings", icon: Settings },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { data, isLoading } = useQuery({
    queryKey: ["workspace-bootstrap"],
    queryFn: () => getWorkspaceBootstrap(),
  });
  if (isLoading) return <AppLoading />;
  if (!data || data.workspaces.length === 0) return <WorkspaceOnboarding />;
  return (
    <WorkspaceProvider workspaces={data.workspaces}>
      <AppFrame profileName={data.profile.full_name}>{children}</AppFrame>
    </WorkspaceProvider>
  );
}

function AppLoading() {
  return (
    <div className="flex min-h-screen bg-background">
      <div className="hidden w-64 border-r border-border p-5 lg:block">
        <Skeleton className="h-10 w-36" />
        <div className="mt-10 space-y-3">
          {Array.from({ length: 8 }, (_, index) => (
            <Skeleton key={index} className="h-9 w-full" />
          ))}
        </div>
      </div>
      <div className="flex-1 p-8">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="mt-10 h-64 w-full" />
      </div>
    </div>
  );
}

function AppFrame({ children, profileName }: { children: ReactNode; profileName: string }) {
  const { t } = useLanguage();
  const { workspace, workspaces, setWorkspaceId } = useWorkspace();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const activeItem = navigation.find((item) => location.pathname.startsWith(item.to));

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }

  const sidebar = (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div
        className={cn(
          "flex h-18 items-center border-b border-sidebar-border px-5",
          collapsed && "justify-center px-3",
        )}
      >
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          aria-label={t("nav.home")}
          title={t("nav.home")}
        >
          <BrandMark compact={collapsed} />
        </Link>
        {!collapsed && (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="ml-auto text-muted-foreground lg:hidden"
            aria-label={t("common.close")}
          >
            <X className="size-5" />
          </button>
        )}
      </div>
      <div className={cn("border-b border-sidebar-border p-4", collapsed && "px-3")}>
        {collapsed ? (
          <div className="mx-auto grid size-9 place-items-center rounded-lg bg-sidebar-accent text-xs font-semibold">
            {workspace.name.slice(0, 1).toUpperCase()}
          </div>
        ) : (
          <>
            <label
              htmlFor="workspace-select"
              className="mb-2 block text-[9px] font-medium uppercase tracking-[0.17em] text-muted-foreground"
            >
              {t("settings.workspace")}
            </label>
            <select
              id="workspace-select"
              value={workspace.id}
              onChange={(event) => setWorkspaceId(event.target.value)}
              className="h-9 w-full rounded-lg border border-sidebar-border bg-sidebar-accent px-2 text-xs text-sidebar-foreground"
            >
              {workspaces.map((item: Workspace) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </>
        )}
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label={t("settings.workspace")}>
        {navigation.map((item) => {
          const active = location.pathname.startsWith(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              title={collapsed ? t(item.label) : undefined}
              className={cn(
                "group flex h-10 items-center gap-3 rounded-lg px-3 text-xs font-medium transition-all",
                active
                  ? "bg-sidebar-accent text-sidebar-foreground"
                  : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                collapsed && "justify-center px-0",
              )}
            >
              <item.icon className={cn("size-4 shrink-0", active && "text-sidebar-primary")} />
              <span className={cn(collapsed && "hidden")}>{t(item.label)}</span>
              {active && !collapsed && (
                <span className="ml-auto size-1.5 rounded-full bg-sidebar-primary" />
              )}
            </Link>
          );
        })}
        <div className="mt-3 border-t border-sidebar-border pt-3">
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            title={collapsed ? t("nav.home") : undefined}
            className={cn(
              "flex h-10 items-center gap-3 rounded-lg px-3 text-xs font-medium text-muted-foreground transition-all hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
              collapsed && "justify-center px-0",
            )}
          >
            <Home className="size-4 shrink-0" />
            <span className={cn(collapsed && "hidden")}>{t("nav.home")}</span>
          </Link>
        </div>
      </nav>
      <div className={cn("border-t border-sidebar-border p-4", collapsed && "px-3")}>
        <div className={cn("flex items-center gap-3", collapsed && "justify-center")}>
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sidebar-accent text-[11px] font-semibold text-sidebar-primary">
            {(profileName || "A").slice(0, 1).toUpperCase()}
          </span>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium">{profileName || t("settings.profile")}</p>
              <button
                type="button"
                onClick={() => void signOut()}
                className="mt-0.5 text-[10px] text-muted-foreground hover:text-foreground"
              >
                {t("nav.signout")}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 hidden border-r border-sidebar-border transition-[width] lg:block",
          collapsed ? "w-[76px]" : "w-[248px]",
        )}
      >
        {sidebar}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            className="absolute inset-0 bg-background/80 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-label={t("common.close")}
          />
          <aside className="relative h-full w-[280px] border-r border-sidebar-border">
            {sidebar}
          </aside>
        </div>
      )}
      <div className={cn("transition-[padding] lg:pl-[248px]", collapsed && "lg:pl-[76px]")}>
        <header className="sticky top-0 z-30 flex h-18 items-center justify-between gap-3 border-b border-border bg-background/90 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="shrink-0 lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label={t("nav.openMenu")}
              title={t("nav.openMenu")}
            >
              <Menu />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="hidden lg:inline-flex"
              onClick={() => setCollapsed((value) => !value)}
              aria-label={collapsed ? t("nav.expand") : t("nav.collapse")}
              title={collapsed ? t("nav.expand") : t("nav.collapse")}
            >
              {collapsed ? <ChevronRight /> : <ChevronLeft />}
            </Button>
            <Link
              to="/"
              aria-label={t("nav.home")}
              title={t("nav.home")}
              className="shrink-0 lg:hidden"
            >
              <BrandMark compact />
            </Link>
            <div className="hidden h-5 w-px bg-border sm:block" />
            <p className="hidden truncate text-xs font-medium text-muted-foreground sm:block">
              {activeItem ? t(activeItem.label) : "Axiom"}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-1.5">
            <div className="relative hidden sm:block">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setNotificationsOpen((value) => !value)}
                aria-label={t("common.notifications")}
                title={t("common.notifications")}
              >
                <Bell />
              </Button>
              {notificationsOpen && (
                <div className="absolute right-0 top-11 w-64 rounded-xl border border-border bg-popover p-4 shadow-xl">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold">{t("common.notifications")}</p>
                    <button
                      onClick={() => setNotificationsOpen(false)}
                      aria-label={t("common.close")}
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                  <p className="mt-4 text-xs leading-5 text-muted-foreground">
                    {t("common.noNotifications")}
                  </p>
                </div>
              )}
            </div>
            <Button asChild variant="ghost" size="icon">
              <Link to="/" aria-label={t("nav.home")} title={t("nav.home")}>
                <Home />
              </Link>
            </Button>
            <ThemeToggle />
            <LanguageToggle compact />
          </div>
        </header>
        <main className="page-enter mx-auto max-w-[1500px] p-4 sm:p-6 lg:p-8">{children}</main>
        <footer className="mx-auto max-w-[1500px] px-6 pb-6 text-[9px] leading-4 text-muted-foreground">
          {t("common.independent")}
        </footer>
      </div>
    </div>
  );
}
