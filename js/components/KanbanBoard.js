function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function renderKanbanBoard(items, columns) {
  return `
    <section class="kanban-board" aria-label="Opportunity tracking board">
      ${columns.map((column) => {
        const cards = items.filter((item) => item.pipelineStatus === column.id);
        return `
          <div class="kanban-column">
            <h2>${column.label} <span class="muted">${cards.length}</span></h2>
            ${cards.length ? cards.map((item) => `
              <button class="kanban-card lift-hover" type="button" data-action="open-opportunity" data-id="${escapeHtml(item.id)}">
                <strong>${escapeHtml(item.title)}</strong>
                <span class="muted">${escapeHtml(item.buyer)}</span>
                <span class="status-pill good">${item.matchScore}% match</span>
              </button>
            `).join("") : '<p class="muted">No tenders here yet.</p>'}
          </div>
        `;
      }).join("")}
    </section>
  `;
}
