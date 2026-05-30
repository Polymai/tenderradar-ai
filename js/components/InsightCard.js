function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function renderInsightCard({ title, body, tone = "", actionLabel = "", action = "", id = "" }) {
  return `
    <article class="insight-card ${tone}">
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(body)}</p>
      ${actionLabel ? `<button class="btn subtle" type="button" data-action="${action}" data-id="${escapeHtml(id)}">${escapeHtml(actionLabel)}</button>` : ""}
    </article>
  `;
}

export function renderInsightRail(state, visibleOpportunities) {
  const best = visibleOpportunities[0];
  const dueSoon = visibleOpportunities.filter((item) => item.deadline && new Date(item.deadline).getTime() - Date.now() < 10 * 86400000);
  const sourceNeedsReview = visibleOpportunities.filter((item) => Number(item.confidence) < 72);
  return `
    <aside class="insight-rail" aria-label="Tender recommendations">
      ${renderInsightCard({
        title: best ? "Best next bid" : "No bid priority yet",
        body: best ? `${best.title} has the strongest fit. Move it to qualifying and confirm proof points.` : "Once tenders match your Company Brain, the strongest fit will appear here.",
        actionLabel: best ? "Open tender" : "",
        action: "open-opportunity",
        id: best?.id || ""
      })}
      ${renderInsightCard({
        title: "Deadline pressure",
        body: dueSoon.length ? `${dueSoon.length} tender${dueSoon.length === 1 ? "" : "s"} need a decision inside 10 days.` : "No high-fit tender is inside a 10-day deadline window.",
        tone: dueSoon.length ? "warn" : ""
      })}
      ${renderInsightCard({
        title: "Human review",
        body: sourceNeedsReview.length ? `${sourceNeedsReview.length} match score${sourceNeedsReview.length === 1 ? "" : "s"} need extra source coverage before bid commitment.` : "Current recommendations have enough source coverage for triage.",
        tone: sourceNeedsReview.length ? "warn" : ""
      })}
    </aside>
  `;
}
