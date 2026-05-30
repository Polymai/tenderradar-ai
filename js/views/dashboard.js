import { renderFilters } from "../components/Filters.js";
import { renderInsightRail } from "../components/InsightCard.js";
import { renderKpiCard } from "../components/KpiCard.js";
import { renderOpportunityList } from "../components/OpportunityCard.js";
import { renderEmptyState, renderErrorState, renderLoadingState } from "../components/LoadingStates.js";
import { getVisibleOpportunities } from "../lib/state.js";
import { brainReadinessMessage, getBrainReadinessScore, isBrainReadyForSearch, PROFILE_READY_THRESHOLD } from "../services/companyBrain.js";

export function renderDashboard(state) {
  if (state.ui.dataStatus === "loading") return renderLoadingState("Refreshing your tender radar");
  if (state.ui.dataStatus === "error") return renderErrorState(state.ui.error || "Your tender workspace could not be loaded.");
  if (!state.workspace) {
    return renderEmptyState({
      title: "Complete your Company Brain",
      body: "TenderRadar needs company fit signals before ranking opportunities.",
      actionLabel: "Start setup",
      route: "/app/onboarding"
    });
  }

  const visible = getVisibleOpportunities();
  const allModels = state.opportunities.map((item) => {
    const match = state.matches.find((candidate) => candidate.opportunity_id === item.id) || {};
    return { ...item, matchScore: Number(match.match_score ?? item.match_score ?? 0), confidence: Number(match.confidence ?? item.confidence ?? 0) };
  });
  const dueSoon = allModels.filter((item) => item.deadline && new Date(item.deadline).getTime() - Date.now() < 10 * 86400000).length;
  const averageScore = allModels.length ? Math.round(allModels.reduce((sum, item) => sum + item.matchScore, 0) / allModels.length) : 0;
  const hasOpportunities = allModels.length > 0;
  const profileScore = getBrainReadinessScore(state.brain);
  const profileReady = isBrainReadyForSearch(state.brain);
  const companyName = state.brain?.company_name || state.brain?.companyName || state.workspace?.name || "selected company";
  const refreshDisabled = state.ui.busy === "tenderRefresh";
  const refreshLabel = state.ui.busy === "tenderRefresh" ? "Refreshing..." : "Refresh TED feed";
  const headingActions = hasOpportunities
    ? `
      <div class="view-actions">
        ${profileReady
          ? `<button class="btn subtle" type="button" data-action="refresh-tenders" ${refreshDisabled ? "disabled" : ""}>${refreshLabel}</button>`
          : `<button class="btn subtle" type="button" data-route="/app/brain">Improve Company Brain</button>`}
        ${profileReady ? `<button class="btn subtle" type="button" data-route="/app/brain">Edit Company Brain</button>` : ""}
      </div>
    `
    : "";

  return `
    <section class="view-heading">
      <div>
        <span class="eyebrow">Aha dashboard</span>
        <h1>Today's tender decisions</h1>
        <p>Prioritize opportunities for ${companyName} with strong fit, acceptable risk, and enough source coverage for a bid owner to act.</p>
      </div>
      ${headingActions}
    </section>
    <section class="kpi-grid">
      ${renderKpiCard({ label: "Matched tenders", value: allModels.length, delta: "active feed" })}
      ${renderKpiCard({ label: "Profile quality", value: `${profileScore}%`, delta: profileReady ? "TED search ready" : `needs ${PROFILE_READY_THRESHOLD}%` })}
      ${renderKpiCard({ label: "Average fit", value: averageScore, delta: "score" })}
      ${renderKpiCard({ label: "Due soon", value: dueSoon, delta: "inside 10 days" })}
    </section>
    ${hasOpportunities ? `
      <section class="profile-gate ${profileReady ? "ready" : "locked"}">
        <div>
          <span class="eyebrow">Company Brain</span>
          <h2>${profileReady ? "TED search is unlocked" : "TED search is locked"}</h2>
          <p>${brainReadinessMessage(state.brain)}.</p>
        </div>
        <div class="quality-meter" style="--quality: ${profileScore}">
          <strong>${profileScore}%</strong>
          <span>profile quality</span>
        </div>
      </section>
      ${renderFilters(state.filters, state.opportunities)}
      <section class="dashboard-layout">
        ${renderOpportunityList(visible)}
        ${renderInsightRail(state, visible)}
      </section>
    ` : `
      <section class="empty-state dashboard-empty-state ${profileReady ? "ready" : "locked"}">
        <div class="empty-state-copy">
          <h2>${profileReady ? "No live TED tenders yet" : "Build a stronger Company Brain first"}</h2>
          <p class="muted">${profileReady
            ? "This workspace starts empty. Refresh the TED feed to import real public notices."
            : `Profile quality is ${profileScore}%. Reach ${PROFILE_READY_THRESHOLD}% before searching TED, so the first feed is based on a useful customer profile.`}</p>
        </div>
        ${profileReady ? "" : `
          <div class="quality-bar" aria-label="Company Brain profile quality">
            <span style="width: ${profileScore}%"></span>
          </div>
        `}
        <div class="empty-state-actions cluster center">
          ${profileReady ? `<button class="btn" type="button" data-action="refresh-tenders" ${state.ui.busy === "tenderRefresh" ? "disabled" : ""}>${state.ui.busy === "tenderRefresh" ? "Refreshing..." : "Refresh TED feed"}</button>` : ""}
          <button class="btn secondary" type="button" data-route="/app/brain">Edit Company Brain</button>
          ${profileReady ? `<button class="btn secondary" type="button" data-route="/app/dev">Diagnose TED search</button>` : ""}
        </div>
      </section>
    `}
  `;
}
