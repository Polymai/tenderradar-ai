function activeClass(routeName, target) {
  return routeName === target ? "active" : "";
}

function brainActiveClass(routeName) {
  return ["brain", "brainTenderProfile"].includes(routeName) ? "active" : "";
}

function accountActiveClass(routeName) {
  return ["account", "billing"].includes(routeName) ? "active" : "";
}

function devActiveClass(routeName) {
  return routeName === "development" ? "active" : "";
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function renderBrand() {
  return `
    <a class="brand-wordmark" href="#/" aria-label="TenderRadar AI home">
      <span>TenderRadar</span><span>AI</span>
    </a>
  `;
}

export function renderPublicHeader({ authenticated = false } = {}) {
  return `
    <header class="public-header">
      <div class="container public-header-inner">
        <div>
          ${renderBrand()}
          <div class="brand-subline">Tender intelligence</div>
        </div>
        <nav class="public-nav" aria-label="Public navigation">
          <a href="#features">Features</a>
          <a href="#/pricing">Pricing</a>
          ${authenticated
            ? `
              <button class="btn secondary compact-visible" type="button" data-route="/app">Dashboard</button>
              <button class="btn compact-visible" type="button" data-action="sign-out">Sign out</button>
            `
            : `
              <a class="compact-visible" href="#/auth">Sign in</a>
              <button class="btn compact-visible" type="button" data-route="/auth">Start trial</button>
            `}
        </nav>
      </div>
    </header>
  `;
}

export function renderAppSidebar({ route, workspace, brain, profile, mobileOpen }) {
  const routeName = route.name;
  const activeCompanyName = String(brain?.company_name || brain?.companyName || workspace?.name || "").trim();
  const workspaceName = activeCompanyName || "No company selected";
  const accountLabel = profile?.email || "Secure account";
  return `
    ${mobileOpen ? '<button class="mobile-scrim" type="button" aria-label="Close navigation" data-action="toggle-mobile-nav"></button>' : ""}
    <aside class="app-sidebar ${mobileOpen ? "open" : ""}" id="app-sidebar" aria-label="TenderRadar navigation">
      <div>
        ${renderBrand()}
        <div class="brand-subline">Opportunity command</div>
      </div>
      <nav class="side-nav" aria-label="Main navigation">
        <a class="${activeClass(routeName, "dashboard")}" href="#/app" data-close-mobile-nav>Dashboard</a>
        <a class="${activeClass(routeName, "tracking")}" href="#/app/tracking" data-close-mobile-nav>Tracking</a>
        <a class="${brainActiveClass(routeName)}" href="#/app/brain" data-close-mobile-nav>Company Brain</a>
        <a class="${accountActiveClass(routeName)}" href="#/app/account" data-close-mobile-nav>Account</a>
        <a class="${devActiveClass(routeName)}" href="#/app/dev" data-close-mobile-nav>Diagnostics</a>
      </nav>
      <div class="sidebar-footer">
        <div class="workspace-chip">
          <strong>${escapeHtml(workspaceName)}</strong>
          <span>${escapeHtml(accountLabel)}</span>
        </div>
        <button class="btn secondary" type="button" data-action="sign-out">Sign out</button>
      </div>
    </aside>
  `;
}

export function renderMobileAppBar({ mobileOpen = false } = {}) {
  return `
    <header class="mobile-appbar">
      ${renderBrand()}
      <button
        class="mobile-menu-button"
        type="button"
        aria-label="${mobileOpen ? "Close navigation" : "Open navigation"}"
        aria-controls="app-sidebar"
        aria-expanded="${mobileOpen ? "true" : "false"}"
        data-action="toggle-mobile-nav"
      >
        <span class="mobile-menu-lines" aria-hidden="true"><span></span><span></span><span></span></span>
        <span>Menu</span>
      </button>
    </header>
  `;
}
