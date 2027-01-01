import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Database,
  FileText,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Network,
  Settings,
  ShieldCheck,
  Stethoscope,
  UserCog,
  Users,
} from "lucide-react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  canAccessNavItem,
  NAV_ITEMS,
  ROLE_LABELS,
  type NavItemConfig,
} from "../../config/navigation";
import { useAuth } from "../../hooks/useAuth";
import {
  hospitalModuleService,
  platformIntegrationService,
} from "../../services/moduleServices";
import { useAppStore } from "../../store/useAppStore";
import type { UserRole } from "../../types/api";
import { BrandLogo } from "../common/BrandLogo";
import { ErrorBoundary } from "../common/ErrorBoundary";
import { Badge } from "../ui/Badge";
import { Dropdown } from "../ui/Dropdown";

const ICON_MAP: Record<NavItemConfig["iconName"], typeof LayoutDashboard> = {
  overview: LayoutDashboard,
  hospitals: Building2,
  datasets: Database,
  models: Cpu,
  federation: Network,
  privacy: Lock,
  security: ShieldCheck,
  clinical: Stethoscope,
  analytics: BarChart3,
  audit: FileText,
  users: Users,
  settings: Settings,
};

export function AppShell() {
  const { user, isDemoSession, enterDemoRole, logout } = useAuth();
  const {
    sidebarCollapsed,
    mobileMenuOpen,
    toggleSidebar,
    setMobileMenuOpen,
    addToast,
  } = useAppStore();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const hospitalsQuery = useQuery({
    queryKey: ["module-hospitals", "shell-count"],
    queryFn: () => hospitalModuleService.list(),
    enabled: Boolean(user),
  });

  const notificationsQuery = useQuery({
    queryKey: ["notifications", user?.role],
    queryFn: () =>
      platformIntegrationService.listNotifications(user?.role || "doctor"),
    enabled: Boolean(user),
  });

  if (!user) return null;

  const visibleNav = NAV_ITEMS.filter((item) =>
    canAccessNavItem(item, user.role, user.permissions)
  );
  const currentItem =
    visibleNav.find((item) => location.pathname.startsWith(item.path)) ||
    visibleNav[0];

  const allHospitals = hospitalsQuery.data || [];
  const onlineCount = allHospitals.filter((h) => h.status === "online").length;

  const notifications = notificationsQuery.data || [];
  const unreadCount = notifications.filter((n) => !n.readAt).length;

  const handleNotificationClick = async (id: string, route: string) => {
    await platformIntegrationService.markNotificationRead(id);
    queryClient.invalidateQueries({ queryKey: ["notifications"] });
    navigate(route);
  };

  const handleLogout = async () => {
    await logout();
    addToast({ title: "Signed out", variant: "info" });
    navigate("/login");
  };

  const initials = user.full_name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-[#f5f7fb] text-[#172b4d]">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#10233f]/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-slate-200 bg-[#10233f] text-slate-200 transition-all duration-200 ${
          sidebarCollapsed ? "w-20" : "w-64"
        } ${
          mobileMenuOpen
            ? "translate-x-0"
            : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="flex h-[70px] items-center justify-between border-b border-white/10 px-4">
          <Link to="/overview" className="min-w-0">
            <BrandLogo compact={sidebarCollapsed} dark />
          </Link>
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden rounded-lg border border-white/15 p-1.5 text-slate-300 hover:bg-white/10 lg:inline-flex"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleNav.map((item) => {
            const Icon = ICON_MAP[item.iconName];
            const active = location.pathname.startsWith(item.path);
            return (
              <Link
                key={item.id}
                to={item.path}
                onClick={() => setMobileMenuOpen(false)}
                title={sidebarCollapsed ? item.label : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-[#0d9488] font-semibold text-white shadow-xs"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                } ${sidebarCollapsed ? "justify-center" : ""}`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!sidebarCollapsed && (
                  <span className="truncate">{item.label}</span>
                )}
              </Link>
            );
          })}
        </nav>

        {!sidebarCollapsed && (
          <div className="border-t border-white/10 p-4 text-[11px] text-slate-400">
            <p className="font-semibold text-sky-300">HC-07 Federated Platform</p>
            <p className="mt-0.5">
              Simulated hospital data • Backend ML/FL integration ready
            </p>
          </div>
        )}
      </aside>

      <div
        className={`flex min-h-screen flex-col transition-all duration-200 ${
          sidebarCollapsed ? "lg:pl-20" : "lg:pl-64"
        }`}
      >
        {isDemoSession && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-xs text-amber-900 sm:px-6">
            <span>
              <strong>Demo Mode (Not Real Authentication):</strong> Frontend
              preview session using simulated fixtures.
            </span>
            {import.meta.env.DEV && (
              <div className="flex items-center gap-1.5">
                <span className="font-semibold">Switch Demo Role:</span>
                {(["admin", "hospital", "doctor", "privacy"] as UserRole[]).map(
                  (role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => {
                        enterDemoRole(role);
                        navigate("/overview");
                      }}
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold capitalize ${
                        user.role === role
                          ? "bg-[#10233f] text-white"
                          : "bg-white text-slate-700 border border-amber-200 hover:bg-amber-100"
                      }`}
                    >
                      {role}
                    </button>
                  )
                )}
              </div>
            )}
          </div>
        )}

        <header className="sticky top-0 z-20 flex h-[70px] items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>MEDNEXUS AI</span>
                <span>/</span>
                <span className="truncate font-medium text-slate-600">
                  {currentItem?.label || "Workspace"}
                </span>
              </div>
              <p className="truncate text-sm font-bold text-[#172b4d]">
                {currentItem?.label || "Workspace"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs md:flex">
              <Activity className="h-3.5 w-3.5 text-[#0d9488]" />
              <span className="font-medium text-slate-600">
                Network:{" "}
                <strong className="text-[#172b4d]">
                  {allHospitals.length
                    ? `${onlineCount}/${allHospitals.length} simulated online`
                    : "Loading..."}
                </strong>
              </span>
            </div>

            <Dropdown
              trigger={
                <button
                  type="button"
                  aria-label="Notifications"
                  className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#0d9488] px-1 text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>
              }
            >
              <div className="w-80 p-2">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-bold text-[#172b4d]">
                    Notifications ({ROLE_LABELS[user.role]})
                  </p>
                  <Badge variant="neutral">{unreadCount} unread</Badge>
                </div>
                {notifications.length > 0 ? (
                  <div className="divide-y divide-slate-100">
                    {notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() =>
                          void handleNotificationClick(n.id, n.destinationRoute)
                        }
                        className={`block w-full rounded-md px-2 py-2 text-left text-xs hover:bg-slate-50 ${
                          n.readAt ? "opacity-70" : "bg-[#f0fdfa]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-bold text-[#172b4d]">{n.title}</p>
                          {!n.readAt && (
                            <span className="h-2 w-2 rounded-full bg-[#0d9488]" />
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-600">
                          {n.message}
                        </p>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="py-3 text-xs text-slate-500">
                    No notifications for your role.
                  </p>
                )}
              </div>
            </Dropdown>

            <Dropdown
              trigger={
                <button
                  type="button"
                  className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left hover:bg-slate-50"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0d9488]/15 text-xs font-bold text-[#0f766e]">
                    {initials}
                  </span>
                  <span className="hidden leading-tight sm:block">
                    <span className="block text-xs font-bold text-[#172b4d]">
                      {user.full_name}
                    </span>
                    <span className="block text-[11px] text-slate-500">
                      {ROLE_LABELS[user.role]}
                    </span>
                  </span>
                </button>
              }
            >
              <div className="p-2">
                <div className="mb-1.5 border-b border-slate-100 pb-2">
                  <p className="text-xs font-bold text-[#172b4d]">
                    {user.email}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <Badge variant="teal">{ROLE_LABELS[user.role]}</Badge>
                    {user.hospital_code && (
                      <Badge variant="cyan">{user.hospital_code}</Badge>
                    )}
                  </div>
                </div>
                <Link
                  to="/settings"
                  className="flex items-center gap-2 rounded-md px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <UserCog className="h-3.5 w-3.5" />
                  Profile & Settings
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Logout
                </button>
              </div>
            </Dropdown>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
