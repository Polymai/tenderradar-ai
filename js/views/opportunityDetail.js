import { appConfig } from "../config/runtime.js";
import { getSelectedOpportunity } from "../lib/state.js";
import { renderEmptyState } from "../components/LoadingStates.js";

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function renderSources(sources = []) {
  const items = sources.length ? sources : [{ title: "TED notice", url: "https://ted.europa.eu/" }];
  return items.map((source) => `
    <li><a href="${escapeHtml(source.url || "#")}" target="_blank" rel="noreferrer">${escapeHtml(source.title || source.url || "Source")}</a></li>
  `).join("");
}

function clampNumber(value, min = 0, max = 100, fallback = 0) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}

function asArray(value) {
  return Array.isArray(value) ? value.filter(Boolean) : [];
}

function listItems(value) {
  return Array.isArray(value)
    ? value.map((item) => String(item || "").trim()).filter(Boolean)
    : String(value || "").split(",").map((item) => item.trim()).filter(Boolean);
}

function normalize(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function formatMoney(value, currency = "EUR") {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return "Value not disclosed";
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency: String(currency || "EUR").toUpperCase(),
      maximumFractionDigits: 0
    }).format(amount);
  } catch {
    return `${Math.round(amount).toLocaleString("en")} ${currency || "EUR"}`;
  }
}

function daysUntil(deadline) {
  if (!deadline) return null;
  const diff = Math.ceil((new Date(deadline).getTime() - Date.now()) / 86400000);
  return Number.isFinite(diff) ? diff : null;
}

function daysLabel(deadline) {
  const days = daysUntil(deadline);
  if (days === null) return "No deadline returned";
  if (days < 0) return "Closed";
  if (days === 0) return "Due today";
  return `${days} days left`;
}

function cleanUrl(url) {
  return String(url || "").replace(/[),.;\]]+$/g, "");
}

function extractUrl(text) {
  const match = String(text || "").match(/https?:\/\/\S+/);
  return match ? cleanUrl(match[0]) : "";
}

function extractUrls(requirements, keyword = "") {
  const key = normalize(keyword);
  return asArray(requirements)
    .filter((item) => !key || normalize(item).includes(key))
    .map(extractUrl)
    .filter(Boolean)
    .filter((url, index, items) => items.indexOf(url) === index);
}

function extractEmail(...values) {
  const text = values.flat().join(" ");
  const match = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return match ? match[0] : "";
}

function hasPortalAccountNote(text) {
  const value = normalize(text);
  return value.includes("supplier portal") || value.includes("account may be required") || value.includes("tendsign");
}

function renderActionLink({ label, url, type = "link", note = "" }) {
  const safeUrl = type === "email" ? `mailto:${url}` : cleanUrl(url);
  if (!safeUrl) return "";
  return `
    <a class="btn secondary compact-link" href="${escapeHtml(safeUrl)}" ${type === "email" ? "" : 'target="_blank" rel="noreferrer"'}>
      ${escapeHtml(label)}
    </a>
    ${note ? `<span class="submission-note">${escapeHtml(note)}</span>` : ""}
  `;
}

function getTenderLinks(opportunity, report) {
  const requirements = asArray(opportunity.requirements);
  const reportSources = Array.isArray(report?.sources) ? report.sources : [];
  const sourceUrl = opportunity.source_url || reportSources.find((source) => source?.url)?.url || "";
  const procurementUrls = extractUrls(requirements, "procurement documents");
  const submissionUrls = extractUrls(requirements, "submission portal");
  const allText = [
    opportunity.summary,
    opportunity.title,
    opportunity.buyer,
    ...requirements
  ];
  const email = extractEmail(allText);
  return {
    sourceUrl,
    procurementUrls,
    submissionUrls,
    email,
    needsAccount: requirements.some(hasPortalAccountNote)
  };
}

function calculatePriceGuidance(opportunity) {
  const value = Number(opportunity.value_estimate || 0);
  const currency = opportunity.currency || "EUR";
  const match = clampNumber(opportunity.matchScore, 0, 100, 72);
  const risk = clampNumber(opportunity.riskScore, 0, 100, 24);
  const confidence = clampNumber(opportunity.confidence, 0, 100, 78);

  if (!Number.isFinite(value) || value <= 0) {
    return {
      hasRange: false,
      valueLabel: "Value not disclosed",
      rangeLabel: "Range needs buyer documents",
      targetLabel: "Set after cost review",
      notes: [
        "TED did not return a published estimated value for this notice.",
        "Use the procurement documents, your delivery cost, risk reserve, and target margin before setting a bid price.",
        "Treat any price discussion as a bid-planning aid, not a guaranteed winning price."
      ]
    };
  }

  const fitAdjustment = (match - 70) / 1000;
  const riskAdjustment = (risk - 25) / 1200;
  const confidenceAdjustment = (confidence - 70) / 1800;
  const midpointPercent = clampNumber(0.9 + fitAdjustment - riskAdjustment + confidenceAdjustment, 0.78, 0.97, 0.9);
  const spreadPercent = clampNumber(0.04 + (risk / 100) * 0.03 + ((100 - confidence) / 100) * 0.02, 0.04, 0.09, 0.06);
  const low = Math.round(value * clampNumber(midpointPercent - spreadPercent, 0.65, 1.04, 0.84));
  const high = Math.round(value * clampNumber(midpointPercent + spreadPercent, 0.72, 1.08, 0.96));
  const target = Math.round(value * midpointPercent);

  return {
    hasRange: true,
    valueLabel: formatMoney(value, currency),
    rangeLabel: `${formatMoney(low, currency)} - ${formatMoney(high, currency)}`,
    targetLabel: formatMoney(target, currency),
    notes: [
      "Range starts from the published TED value and adjusts for match score, risk, and confidence.",
      "Higher risk or lower source coverage widens the range and lowers the recommended target.",
      "Validate VAT, exclusions, subcontractor costs, and buyer-specific evaluation rules before submitting."
    ]
  };
}

function getBrainTerms(brain) {
  if (!brain) return [];
  return [
    ...listItems(brain.keywords),
    ...listItems(brain.sectors),
    ...listItems(brain.certifications)
  ].filter((item) => item.length >= 3);
}

function countryName(codeOrName) {
  const codes = {
    SWE: "sweden",
    BEL: "belgium",
    GBR: "united kingdom",
    DNK: "denmark",
    FIN: "finland",
    NOR: "norway",
    ISL: "iceland",
    FRA: "france",
    DEU: "germany",
    NLD: "netherlands"
  };
  const raw = String(codeOrName || "").trim();
  return codes[raw.toUpperCase()] || normalize(raw);
}

function buildRequirementChecklist(opportunity, brain, links) {
  const requirements = asArray(opportunity.requirements);
  const haystack = normalize([
    opportunity.title,
    opportunity.summary,
    opportunity.buyer,
    opportunity.region,
    opportunity.country,
    ...requirements,
    ...asArray(opportunity.cpv_codes)
  ].join(" "));
  const brainTerms = getBrainTerms(brain);
  const hits = brainTerms.filter((term) => haystack.includes(normalize(term))).slice(0, 4);
  const brainRegions = listItems(brain?.regions);
  const opportunityCountry = countryName(opportunity.country || opportunity.region);
  const regionMatch = brainRegions.some((region) => {
    const value = normalize(region);
    return value.includes(opportunityCountry) ||
      value.includes("europe") ||
      value.includes("eu") ||
      (opportunityCountry === "sweden" && (value.includes("sverige") || value.includes("sweden") || value.includes("nordic")));
  });
  const deadlineDays = daysUntil(opportunity.deadline);
  const certificationNeeded = /certif|iso|licen[cs]e|accredit/i.test(requirements.join(" "));
  const hasCertifications = listItems(brain?.certifications).length > 0;
  const hasValue = Number(opportunity.value_estimate || 0) > 0;

  return [
    {
      title: "Scope and CPV fit",
      status: hits.length ? "covered" : "review",
      detail: hits.length
        ? `Company Brain matches: ${hits.join(", ")}.`
        : "No direct Company Brain terms matched the returned title, summary, or CPV labels."
    },
    {
      title: "Buyer region",
      status: regionMatch ? "covered" : brainRegions.length ? "review" : "missing",
      detail: regionMatch
        ? `The buyer country/region fits the saved regions (${brainRegions.slice(0, 3).join(", ")}).`
        : brainRegions.length
          ? `Buyer region is ${opportunity.country || opportunity.region || "not returned"}; confirm it fits the company search area.`
          : "Add preferred regions to the Company Brain before making a go/no-go decision."
    },
    {
      title: "Deadline pressure",
      status: deadlineDays === null ? "review" : deadlineDays < 0 ? "missing" : deadlineDays <= 14 ? "partial" : "covered",
      detail: `${daysLabel(opportunity.deadline)}. ${deadlineDays !== null && deadlineDays <= 14 && deadlineDays >= 0 ? "Confirm the team can prepare a compliant bid in time." : "Use this to size bid effort."}`
    },
    {
      title: "Tender documents",
      status: links.procurementUrls.length || opportunity.source_url ? "covered" : "review",
      detail: links.procurementUrls.length
        ? "Procurement document link returned by TED; supplier account may be required."
        : opportunity.source_url
          ? "Open the TED notice and confirm whether extra buyer documents are required."
          : "No document link was returned; verify on TED or the buyer portal."
    },
    {
      title: "Submission route",
      status: links.submissionUrls.length || links.email ? "covered" : opportunity.source_url ? "partial" : "review",
      detail: links.submissionUrls.length
        ? "Submission portal returned by TED."
        : links.email
          ? `Submission/contact email detected: ${links.email}.`
          : "No email or submission portal was returned; open the notice to confirm where bids are submitted."
    },
    {
      title: "Published value",
      status: hasValue ? "covered" : "review",
      detail: hasValue
        ? `TED value returned: ${formatMoney(opportunity.value_estimate, opportunity.currency)}. Use it as the starting point for price strategy.`
        : "TED did not disclose a value. Pricing needs buyer documents or internal assumptions."
    },
    {
      title: "Certifications and proof",
      status: !certificationNeeded ? "partial" : hasCertifications ? "covered" : "review",
      detail: !certificationNeeded
        ? "No explicit certification requirement was detected in the returned fields; still verify the full documents."
        : hasCertifications
          ? "The notice mentions certification/proof language and the Company Brain has certification signals."
          : "The notice may require certifications or proof. Add certifications to Company Brain if relevant."
    }
  ];
}

function buildScoreReasoning(opportunity, checklist, report) {
  const match = clampNumber(opportunity.matchScore, 0, 100, 72);
  const risk = clampNumber(opportunity.riskScore, 0, 100, 24);
  const confidence = clampNumber(opportunity.confidence, 0, 100, 78);
  const covered = checklist.filter((item) => item.status === "covered").length;
  const review = checklist.filter((item) => item.status === "review" || item.status === "missing").length;
  const partial = checklist.filter((item) => item.status === "partial").length;
  const valueMissing = !(Number(opportunity.value_estimate || 0) > 0);
  const deadlineDays = daysUntil(opportunity.deadline);

  return [
    {
      label: `${match}% match`,
      title: match >= 80 ? "Strong fit" : match >= 60 ? "Workable fit" : "Weak fit",
      body: report?.rationale || opportunity.match.rationale || `${covered} requirement checks look covered, ${partial} are partial, and ${review} need review.`
    },
    {
      label: `${risk}% risk`,
      title: risk >= 45 ? "Higher bid risk" : risk >= 25 ? "Moderate risk" : "Lower risk",
      body: [
        deadlineDays !== null && deadlineDays <= 14 && deadlineDays >= 0 ? "Short deadline pressure is present." : "",
        valueMissing ? "No published value was returned." : "Published value is available for price planning.",
        review ? `${review} checklist item${review === 1 ? "" : "s"} need manual review.` : "No major checklist gaps were detected."
      ].filter(Boolean).join(" ")
    },
    {
      label: `${confidence}% confidence`,
      title: confidence >= 75 ? "Good source coverage" : confidence >= 55 ? "Usable with review" : "Needs source review",
      body: report?.source_coverage
        ? `Source coverage: ${report.source_coverage}.`
        : "Confidence is based on TED fields returned to the app, available source links, and Company Brain overlap."
    }
  ];
}

function renderChecklistItem(item) {
  const label = {
    covered: "Covered",
    partial: "Check",
    review: "Review",
    missing: "Missing"
  }[item.status] || "Review";
  return `
    <li class="checklist-item ${escapeHtml(item.status)}">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(item.title)}</strong>
      <p>${escapeHtml(item.detail)}</p>
    </li>
  `;
}

function renderPriceGuidance(price) {
  return `
    <article class="detail-section price-guidance">
      <span class="eyebrow">Price strategy</span>
      <h2>${price.hasRange ? "Possible winning price range" : "Price range unavailable"}</h2>
      <div class="price-range">${escapeHtml(price.rangeLabel)}</div>
      <div class="price-metrics">
        <span><strong>${escapeHtml(price.valueLabel)}</strong><small>published value</small></span>
        <span><strong>${escapeHtml(price.targetLabel)}</strong><small>planning target</small></span>
      </div>
      <ul>
        ${price.notes.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}
      </ul>
    </article>
  `;
}

function renderScoreReasoning(items) {
  return `
    <article class="detail-section">
      <h2>Score reasoning</h2>
      <div class="score-reason-grid">
        ${items.map((item) => `
          <section class="score-reason-card">
            <span>${escapeHtml(item.label)}</span>
            <strong>${escapeHtml(item.title)}</strong>
            <p>${escapeHtml(item.body)}</p>
          </section>
        `).join("")}
      </div>
    </article>
  `;
}

function renderSubmissionPanel(links) {
  return `
    <article class="detail-section">
      <h3>Tender links</h3>
      <div class="submission-actions">
        ${renderActionLink({ label: "Open TED notice", url: links.sourceUrl || "https://ted.europa.eu/" })}
        ${links.procurementUrls.slice(0, 2).map((url) => renderActionLink({
          label: "Open documents",
          url,
          note: links.needsAccount ? "Supplier account may be required." : ""
        })).join("")}
        ${links.submissionUrls.slice(0, 2).map((url) => renderActionLink({
          label: "Open submission portal",
          url,
          note: links.needsAccount ? "Supplier account may be required." : ""
        })).join("")}
        ${links.email ? renderActionLink({ label: "Email tender contact", url: links.email, type: "email" }) : ""}
      </div>
      ${!links.email && !links.submissionUrls.length ? `<p class="muted compact-copy">No submission email or portal was returned in the TED fields. Use the TED notice or documents link to confirm the submission route.</p>` : ""}
    </article>
  `;
}

export function renderOpportunityDetail(state) {
  const opportunity = getSelectedOpportunity(state.route.params.id);
  if (!opportunity) {
    return renderEmptyState({
      title: "Tender not found",
      body: "Return to the dashboard and open a current opportunity.",
      actionLabel: "Back to dashboard",
      route: "/app"
    });
  }

  const report = state.researchReports.find((item) =>
    item.opportunity_id === opportunity.id ||
    item.client_opportunity_id === opportunity.id ||
    item.external_opportunity_id === opportunity.external_id ||
    item.external_opportunity_id === opportunity.id
  );
  const links = getTenderLinks(opportunity, report);
  const price = calculatePriceGuidance(opportunity);
  const checklist = buildRequirementChecklist(opportunity, state.brain, links);
  const scoreReasoning = buildScoreReasoning(opportunity, checklist, report);
  return `
    <section class="view-heading opportunity-detail-heading">
      <div>
        <span class="eyebrow">${escapeHtml(opportunity.buyer)}</span>
        <h1>${escapeHtml(opportunity.title)}</h1>
        <p>${escapeHtml(opportunity.summary)}</p>
      </div>
      <button class="btn secondary" type="button" data-route="/app">Back</button>
    </section>
    <section class="detail-grid">
      <div class="stack">
        <article class="detail-section">
          <div class="cluster">
            <span class="status-pill good">${opportunity.matchScore}% match</span>
            <span class="status-pill ${opportunity.riskScore > 40 ? "warn" : "good"}">${opportunity.riskScore}% risk</span>
            <span class="status-pill">${opportunity.confidence}% confidence</span>
          </div>
          <h2>Recommendation</h2>
          <p>${escapeHtml(opportunity.match.recommendation || "Qualify the opportunity against proof points, delivery capacity, and deadline pressure before moving to bid-ready.")}</p>
          <p class="muted">${escapeHtml(opportunity.match.rationale || "TenderRadar is using available fit signals and source coverage to guide the next decision.")}</p>
        </article>
        ${renderPriceGuidance(price)}
        ${renderScoreReasoning(scoreReasoning)}
        <article class="detail-section">
          <h2>Bid requirement checklist</h2>
          <p class="muted compact-copy">This is a first-pass fit check from TED fields and the selected Company Brain. Open the documents before committing the bid.</p>
          <ul class="requirement-checklist">
            ${checklist.map(renderChecklistItem).join("")}
          </ul>
        </article>
        <article class="detail-section">
          <h2>Bid strategy</h2>
          <p>Confirm mandatory credentials, document access, submission route, and price range before moving this tender to bid-ready.</p>
          <div class="cluster">
            ${appConfig.statusColumns.map((column) => `<button class="btn ${opportunity.pipelineStatus === column.id ? "" : "secondary"}" type="button" data-action="set-status" data-status="${column.id}" data-id="${opportunity.id}">${column.label}</button>`).join("")}
          </div>
        </article>
      </div>
      <aside class="stack">
        ${renderSubmissionPanel(links)}
        <article class="detail-section">
          <h3>Source-backed assessment</h3>
          ${report ? `
            <p>${escapeHtml(report.summary)}</p>
            <p><strong>${escapeHtml(report.recommendation)}</strong></p>
            <span class="status-pill ${report.confidence < 60 ? "warn" : "good"}">${report.confidence}% confidence</span>
          ` : `
            <p class="muted">Refresh the assessment when you need the latest source coverage before a bid review.</p>
          `}
          <button class="btn subtle" type="button" data-action="refresh-research" data-id="${opportunity.id}" ${state.ui.busy === "research" ? "disabled" : ""}>${state.ui.busy === "research" ? "Refreshing..." : "Refresh assessment"}</button>
        </article>
        <article class="detail-section">
          <h3>Sources</h3>
          <ul class="source-list">${renderSources(report?.sources || opportunity.match.citations)}</ul>
        </article>
      </aside>
    </section>
  `;
}
