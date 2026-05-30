import { appConfig } from "../config/runtime.js";
import { renderKanbanBoard } from "../components/KanbanBoard.js";
import { getOpportunityModel } from "../lib/state.js";

export function renderTracking(state) {
  const items = state.opportunities.map(getOpportunityModel);
  return `
    <section class="view-heading">
      <div>
        <span class="eyebrow">Pipeline tracking</span>
        <h1>Tender pursuit board</h1>
        <p>Keep the team focused on the next qualification decision for every active tender.</p>
      </div>
      <button class="btn subtle" type="button" data-route="/app">Open feed</button>
    </section>
    ${renderKanbanBoard(items, appConfig.statusColumns)}
  `;
}
