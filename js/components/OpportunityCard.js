function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatMoney(value, currency = "EUR") {
  if (!value) return "Value not disclosed";
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    maximumFractionDigits: 0
  }).format(value);
}

function daysUntil(deadline) {
  if (!deadline) return "No deadline";
  const diff = Math.ceil((new Date(deadline).getTime() - Date.now()) / 86400000);
  if (diff < 0) return "Closed";
  if (diff === 0) return "Due today";
  return `${diff} days left`;
}

export function renderOpportunityCard(item) {
  const score = Math.max(0, Math.min(100, Number(item.matchScore) || 0));
  const riskTone = Number(item.riskScore) > 40 ? "warn" : "good";
  return `
    <button class="opportunity-card lift-hover" type="button" data-action="open-opportunity" data-id="${escapeHtml(item.id)}">
      <span class="stack">
        <span class="cluster">
          <span class="status-pill good">${score}% match</span>
          <span class="status-pill ${riskTone}">${Number(item.riskScore) || 0}% risk</span>
          <span class="status-pill">${escapeHtml(item.pipelineStatus.replaceAll("_", " "))}</span>
        </span>
        <span>
          <h3>${escapeHtml(item.title)}</h3>
          <span class="opportunity-meta">
            <span>${escapeHtml(item.buyer)}</span>
            <span>${escapeHtml(item.region || item.country)}</span>
            <span>${daysUntil(item.deadline)}</span>
            <span>${formatMoney(item.value_estimate, item.currency)}</span>
          </span>
          <p class="opportunity-summary">${escapeHtml(item.summary)}</p>
        </span>
      </span>
      <span class="score-dial" style="--score: ${score}">
        <span>${score}</span>
      </span>
    </button>
  `;
}

export function renderOpportunityList(items) {
  if (!items.length) {
    return `
      <section class="empty-state">
        <h2>No matching tenders yet</h2>
        <p class="muted">Adjust the filters or broaden your Company Brain regions to surface more opportunities.</p>
      </section>
    `;
  }
  return `<div class="opportunity-feed">${items.map(renderOpportunityCard).join("")}</div>`;
}
