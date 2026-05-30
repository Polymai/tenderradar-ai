import { renderAppSidebar, renderMobileAppBar } from "../components/BrandHeader.js";

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function activeCompanyName(state) {
  return String(state.brain?.company_name || state.brain?.companyName || state.workspace?.name || "No company selected").trim();
}

function renderCompanyContextBar(state) {
  if (!state.workspace) return "";
  const workspaces = state.workspaces?.length ? state.workspaces : [state.workspace];
  const activeId = state.workspace.id;
  const canSwitch = workspaces.length > 1;
  const planName = String(state.workspace.plan || "").trim();
  const planLabel = planName ? `${planName.slice(0, 1).toUpperCase()}${planName.slice(1)} plan` : "Company workspace";
  return `
    <section class="app-context-bar" aria-label="Active company context">
      <div class="app-context-copy">
        <span>Active company</span>
        <strong>${escapeHtml(activeCompanyName(state))}</strong>
        <small>${escapeHtml(planLabel)}</small>
      </div>
      <div class="app-context-actions">
        ${canSwitch ? `
          <label class="company-context-select">
            <span>Switch company</span>
            <select data-company-switcher aria-label="Switch active company" ${state.ui.busy === "companySwitch" ? "disabled" : ""}>
            ${workspaces.map((workspace) => `
              <option value="${escapeHtml(workspace.id)}" ${workspace.id === activeId ? "selected" : ""}>${escapeHtml(workspace.id === activeId ? activeCompanyName(state) : workspace.name || "Untitled company")}</option>
            `).join("")}
            </select>
          </label>
        ` : `<span class="app-context-single">Single company</span>`}
        <button class="btn secondary compact-context-action" type="button" data-route="/app/account">Manage</button>
      </div>
    </section>
  `;
}

export function renderShell(state, content) {
  return `
    <div class="app-shell">
      ${renderMobileAppBar({ mobileOpen: state.ui.mobileNavOpen })}
      ${renderAppSidebar({
        route: state.route,
        workspace: state.workspace,
        brain: state.workspace ? state.brain : null,
        profile: state.profile || state.user,
        mobileOpen: state.ui.mobileNavOpen
      })}
      <main class="app-main" id="main-content">
        <div class="content-panel">
          ${renderCompanyContextBar(state)}
          ${state.ui.notice ? `<div class="status-pill good" role="status">${state.ui.notice}</div>` : ""}
          ${state.ui.error ? `<div class="status-pill risk" role="alert">${state.ui.error}</div>` : ""}
          ${content}
        </div>
      </main>
    </div>
  `;
}
