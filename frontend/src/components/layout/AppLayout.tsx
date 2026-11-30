import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, Link, useLocation } from "react-router-dom";
import {
  Activity,
  Scan,
  TextSearch,
  ChartNoAxesCombined,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
} from "lucide-react";
import { Brand } from "../ui/Brand";
import { WorkspaceAssistant } from "../ui/WorkspaceAssistant";
import { useModelStatus } from "../../hooks/useModelStatus";
import { useSavedCapture } from "../../hooks/useSavedCapture";
import { publishStatus } from "../../lib/pipContext";
export const navigation = [
  { to: "/dashboard", label: "Dashboard", icon: Activity },
  { to: "/verify", label: "Cheque verification", icon: Scan },
  { to: "/recognize", label: "Amount recognition", icon: TextSearch },
  {
    to: "/benchmarks",
    label: "Research benchmarks",
    icon: ChartNoAxesCombined,
  },
];
export function AppLayout() {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem("chequeverify.sidebar") === "collapsed";
    } catch {
      return false;
    }
  });
  const location = useLocation();
  const toggle = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const status = useModelStatus();
  const capture = useSavedCapture();
  useEffect(() => {
    setOpen(false);
    if (!first.current) heading.current?.focus({ preventScroll: true });
    first.current = false;
    window.scrollTo(0, 0);
  }, [location.pathname]);
  const title =
    navigation.find((n) => n.to === location.pathname)?.label ??
    "Page not found";
  const backendState = status.loading
    ? "loading"
    : status.errors.some((e) => e.kind === "network")
      ? "offline"
      : status.health
        ? "ok"
        : "error";
  const modelState = status.loading
    ? "loading"
    : backendState === "offline"
      ? "offline"
      : status.health?.model_loaded === false || status.info?.ready === false
        ? "unavailable"
        : status.readiness === "ready"
          ? "ok"
          : "error";
  useEffect(() => {
    document.title = `${title} | ChequeVerify`;
  }, [title]);
  // Pip reads the same two indicators the header shows.
  useEffect(() => publishStatus(backendState, modelState), [backendState, modelState]);
  return (
    <div className={`app-shell${collapsed ? " sidebar-collapsed" : ""}`}>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <aside className="sidebar">
        <div className="sidebar-identity">
          <Link to="/" aria-label="ChequeVerify introduction">
            <Brand dark />
          </Link>
          <button
            className="sidebar-collapse"
            data-pip-target="nav.sidebar-toggle"
            onClick={() => {
              setCollapsed(!collapsed);
              try {
                localStorage.setItem(
                  "chequeverify.sidebar",
                  !collapsed ? "collapsed" : "expanded",
                );
              } catch {
                /* The current toggle still works. */
              }
            }}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            aria-controls="desktop-navigation"
          >
            {collapsed ? (
              <PanelLeftOpen size={18} />
            ) : (
              <PanelLeftClose size={18} />
            )}
          </button>
        </div>
        <div className="sidebar-section">YOUR WORKSPACE</div>
        <nav id="desktop-navigation" aria-label="Main navigation">
          {navigation.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              aria-label={label}
              title={collapsed ? label : undefined}
            >
              <Icon size={19} aria-hidden="true" />
              <span className="nav-label">{label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="workspace">
        <header className="workspace-bar">
          <span>
            Workspace <span className="slash">/</span> <strong>{title}</strong>
          </span>
          {/* Two honest indicators: is the server reachable, is the model loaded. */}
          <span className="header-status" role="status">
            <span className="header-system" data-state={backendState}>
              <span aria-hidden="true" />
              Backend{" "}
              {backendState === "loading" ? "checking" : backendState === "ok" ? "connected" : backendState === "offline" ? "offline" : "error"}
            </span>
            <span className="header-system" data-state={modelState}>
              <span aria-hidden="true" />
              Model{" "}
              {modelState === "loading" ? "checking" : modelState === "ok" ? "ready" : modelState === "unavailable" ? "unavailable" : "not ready"}
            </span>
            <button
              className="header-recheck"
              data-pip-target="header.recheck"
              onClick={() => void status.refresh()}
              disabled={status.loading}
              aria-label="Check the backend connection again"
              title="Check the backend connection again"
            >
              <RefreshCw size={13} aria-hidden="true" />
            </button>
          </span>
          <button
            ref={toggle}
            className="mobile-toggle"
            data-pip-target="nav.mobile-menu"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Close navigation" : "Open navigation"}
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </header>
        <nav
          id="mobile-nav"
          className="mobile-nav"
          aria-label="Mobile navigation"
          hidden={!open}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              toggle.current?.focus();
            }
          }}
        >
          {navigation.map((n) => (
            <NavLink key={n.to} to={n.to}>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <main id="main-content" className="workspace-content">
          <div tabIndex={-1} ref={heading} className="route-focus">
            <Outlet context={{ ...status, capture }} />
          </div>
        </main>
        <footer className="workspace-footer">
          <span>Recognition. Comparison. Human review.</span>
          <span>LoGo-HTR / ATHN</span>
        </footer>
      </div>
      <div className="assistant-dock">
        <WorkspaceAssistant />
      </div>
    </div>
  );
}
