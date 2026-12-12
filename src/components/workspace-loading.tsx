import { Brand } from "@/components/brand";

function LoadingBar({ className = "" }: { className?: string }) {
  return <span className={`route-loading-bar ${className}`} aria-hidden="true" />;
}

export function WorkspaceLoading() {
  return (
    <div className="app-layout route-loading" role="status" aria-busy="true" aria-label="Loading workspace page">
      <aside className="sidebar route-loading-sidebar" aria-hidden="true" inert>
        <Brand />
        <LoadingBar className="route-loading-nav-label" />
        <div className="route-loading-nav"><LoadingBar /><LoadingBar /><LoadingBar /><LoadingBar /></div>
        <div className="route-loading-sidebar-bottom"><LoadingBar /><LoadingBar /></div>
      </aside>
      <main className="app-main">
        <div className="mobile-topbar"><Brand /><LoadingBar className="route-loading-button" /></div>
        <div className="demo-banner"><LoadingBar className="route-loading-banner" /></div>
        <div className="app-content route-loading-content" aria-hidden="true">
          <div className="route-loading-heading"><LoadingBar /><LoadingBar /><LoadingBar /></div>
          <div className="route-loading-card"><LoadingBar /><LoadingBar /><LoadingBar /></div>
          <div className="route-loading-columns"><div className="route-loading-card"><LoadingBar /><LoadingBar /><LoadingBar /><LoadingBar /></div><div className="route-loading-card"><LoadingBar /><LoadingBar /><LoadingBar /></div></div>
        </div>
      </main>
      <span className="sr-only">Loading workspace page…</span>
    </div>
  );
}
