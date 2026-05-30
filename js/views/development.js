import { appConfig, functionsUrl } from "../config/runtime.js";
import { buildTedDiagnosticsPreview } from "../services/opportunities.js";
import { getBrainMissingSignals, getBrainReadinessScore, isBrainReadyForSearch, PROFILE_READY_THRESHOLD } from "../services/companyBrain.js";

const TED_WEB_SEARCH_URL = "https://ted.europa.eu/en/search/result";
const COUNTRY_LABELS = {
  SWE: "Sweden",
  DNK: "Denmark",
  FIN: "Finland",
  NOR: "Norway",
  ISL: "Iceland"
};
const CPV_LABELS = {
  "32000000": "Radio, television, communication and telecom equipment",
  "35000000": "Security, fire-fighting, police and defence equipment",
  "35400000": "Military vehicles and associated parts",
  "48000000": "Software package and information systems",
  "60000000": "Transport services",
  "60100000": "Road transport services",
  "60120000": "Taxi services",
  "60130000": "Special-purpose road passenger transport services",
  "60170000": "Hire of passenger transport vehicles with driver",
  "72000000": "IT services: consulting, software development, internet and support",
  "72200000": "Software programming and consultancy services",
  "75000000": "Public administration, defence and social security services",
  "75221000": "Military defence services",
  "80600000": "Training services in defence and security materials",
  "85000000": "Health and social work services"
};
const CPV_DIVISION_LABELS = {
  "03": "Agricultural, farming, fishing, forestry and related products",
  "09": "Petroleum products, fuel, electricity and other energy sources",
  "14": "Mining, basic metals and related products",
  "15": "Food, beverages, tobacco and related products",
  "16": "Agricultural machinery",
  "18": "Clothing, footwear, luggage articles and accessories",
  "19": "Leather, textile, plastic and rubber materials",
  "22": "Printed matter and related products",
  "24": "Chemical products",
  "30": "Office and computing machinery, equipment and supplies",
  "31": "Electrical machinery and apparatus",
  "32": "Radio, television, communication, telecommunication and related equipment",
  "33": "Medical equipment, pharmaceuticals and personal care products",
  "34": "Transport equipment and auxiliary products",
  "35": "Security, fire-fighting, police and defence equipment",
  "37": "Musical instruments, sport goods, games, toys and handicraft",
  "38": "Laboratory, optical and precision equipment",
  "39": "Furniture, furnishings, domestic appliances and cleaning products",
  "41": "Collected and purified water",
  "42": "Industrial machinery",
  "43": "Mining, quarrying, construction equipment and machinery",
  "44": "Construction structures, materials and auxiliary products",
  "45": "Construction work",
  "48": "Software package and information systems",
  "50": "Repair and maintenance services",
  "51": "Installation services",
  "55": "Hotel, restaurant and retail trade services",
  "60": "Transport services",
  "63": "Supporting and auxiliary transport services; travel agencies",
  "64": "Postal and telecommunications services",
  "65": "Public utilities",
  "66": "Financial and insurance services",
  "70": "Real estate services",
  "71": "Architectural, construction, engineering and inspection services",
  "72": "IT services: consulting, software development, internet and support",
  "73": "Research and development services and related consultancy",
  "75": "Administration, defence and social security services",
  "76": "Services related to the oil and gas industry",
  "77": "Agricultural, forestry, horticultural and environmental services",
  "79": "Business services: law, marketing, consulting, recruitment and security",
  "80": "Education and training services",
  "85": "Health and social work services",
  "90": "Sewage, refuse, cleaning and environmental services",
  "92": "Recreational, cultural and sporting services",
  "98": "Other community, social and personal services"
};

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function jsonBlock(value) {
  return escapeHtml(JSON.stringify(value || {}, null, 2));
}

function escapeAttr(value) {
  return escapeHtml(value);
}

function renderPills(items, emptyLabel = "None") {
  const values = Array.isArray(items) ? items.filter(Boolean) : [];
  if (!values.length) return `<span class="muted">${escapeHtml(emptyLabel)}</span>`;
  return `<div class="brain-chip-list">${values.map((item) => `<span class="brain-chip">${escapeHtml(item)}</span>`).join("")}</div>`;
}

function renderCompanySources(sources) {
  const values = Array.isArray(sources) ? sources.filter((source) => source?.url) : [];
  if (!values.length) return `<span class="muted">No source links returned.</span>`;
  return `
    <div class="dev-source-list">
      ${values.map((source) => `
        <a href="${escapeAttr(source.url)}" target="_blank" rel="noopener">
          <strong>${escapeHtml(source.title || "Source")}</strong>
          <span>${escapeHtml(source.url)}</span>
        </a>
      `).join("")}
    </div>
  `;
}

function renderCompanySearchResult(state) {
  if (state.ui.busy === "companySearch") {
    return `
      <div class="dev-empty">
        <strong>Running company web search...</strong>
        <span>The browser is calling the app Edge Function, which calls OpenAI web_search and returns a parsed profile.</span>
      </div>
    `;
  }
  const result = state.companySearchDiagnostics;
  if (!result) {
    return `
      <div class="dev-empty">
        <strong>No company search test has run yet</strong>
        <span>Run the test to see the web-search query, matched company, sources, and parsed Company Brain fields.</span>
      </div>
    `;
  }
  const parsed = result.parsedBrain || {};
  const parsedJson = {
    input: result.input,
    query: result.query,
    matchedCompanyName: result.matchedCompanyName,
    organizationNumber: result.organizationNumber,
    dunsNumber: result.dunsNumber,
    websiteUrl: result.websiteUrl,
    ambiguity: result.ambiguity,
    confidence: result.confidence,
    sourceCoverage: result.sourceCoverage,
    parsedBrain: parsed,
    sources: result.sources || [],
    error: result.error || ""
  };
  return `
    <div class="dev-company-search-result">
      <div class="cluster spread">
        <div>
          <h3>${escapeHtml(result.matchedCompanyName || "No matched company")}</h3>
          <p class="muted">${escapeHtml(result.searchSummary || result.message || "No summary returned.")}</p>
        </div>
        <div class="cluster">
          <span class="status-pill ${Number(result.confidence || 0) >= 70 ? "good" : "warn"}">${Number(result.confidence || 0)}% confidence</span>
          <span class="status-pill">${escapeHtml(result.sourceCoverage || "needs review")}</span>
        </div>
      </div>
      ${result.error ? `<p class="form-status" role="status">${escapeHtml(result.message || result.error)}</p>` : ""}
      <div class="dev-fact-list">
        <div><span>Search query</span><strong>${escapeHtml(result.query || "Not set")}</strong></div>
        <div><span>Org number</span><strong>${escapeHtml(result.organizationNumber || "Not found")}</strong></div>
        <div><span>D-U-N-S</span><strong>${escapeHtml(result.dunsNumber || "Not found")}</strong></div>
        <div><span>Website</span><strong>${escapeHtml(result.websiteUrl || "Not found")}</strong></div>
      </div>
      <div class="dev-two-column compact-dev-columns">
        <article>
          <span class="eyebrow">Sources found</span>
          ${renderCompanySources(result.sources)}
        </article>
        <article>
          <span class="eyebrow">Parsed tender profile</span>
          <div class="dev-signal-grid single-column">
            <div><strong>Markets</strong>${renderPills(parsed.sectors, "No markets parsed")}</div>
            <div><strong>Regions</strong>${renderPills(parsed.regions, "No regions parsed")}</div>
            <div><strong>Keywords</strong>${renderPills(parsed.keywords, "No keywords parsed")}</div>
            <div><strong>Proof / certifications</strong>${renderPills(parsed.certifications, "No proof points parsed")}</div>
          </div>
        </article>
      </div>
      <details class="brain-tools compact">
        <summary>Show parsed JSON</summary>
        <pre class="dev-code"><code>${jsonBlock(parsedJson)}</code></pre>
      </details>
      ${result.rawOutput ? `
        <details class="brain-tools compact">
          <summary>Show raw model JSON text</summary>
          <pre class="dev-code"><code>${escapeHtml(result.rawOutput)}</code></pre>
        </details>
      ` : ""}
    </div>
  `;
}

function renderCompanySearchTest(state) {
  const brain = state.brainDraft || state.brain || {};
  const previousInput = state.companySearchDiagnostics?.input || {};
  const companyName = previousInput.companyName || brain.companyName || brain.company_name || state.workspace?.name || "";
  const organizationNumber = previousInput.organizationNumber || brain.organizationNumber || brain.organization_number || "";
  const dunsNumber = previousInput.dunsNumber || brain.dunsNumber || brain.duns_number || "";
  const websiteUrl = previousInput.websiteUrl || brain.websiteUrl || brain.company_website_url || "";
  return `
    <section class="dev-panel company-search-panel">
      <div class="dev-panel-head">
        <div>
          <span class="eyebrow">Company web search test</span>
          <h2>Search company and inspect parsed profile</h2>
          <p class="muted">This is a diagnostics-only OpenAI web_search call. It does not save Company Brain data.</p>
        </div>
        <span class="status-pill">AI diagnostic</span>
      </div>
      <form class="dev-company-search-form" data-form="company-search-test">
        <label>
          <span>Company name</span>
          <input name="companyName" value="${escapeAttr(companyName)}" placeholder="Elkraftbyran AB" autocomplete="organization">
        </label>
        <label>
          <span>Org / registration number</span>
          <input name="organizationNumber" value="${escapeAttr(organizationNumber)}" placeholder="556123-4567">
        </label>
        <label>
          <span>D-U-N-S number</span>
          <input name="dunsNumber" value="${escapeAttr(dunsNumber)}" placeholder="123456789" inputmode="numeric">
        </label>
        <label>
          <span>Website</span>
          <input name="websiteUrl" value="${escapeAttr(websiteUrl)}" placeholder="https://company.se" inputmode="url">
        </label>
        <button class="btn subtle" type="submit" ${state.ui.busy === "companySearch" ? "disabled" : ""}>${state.ui.busy === "companySearch" ? "Searching..." : "Run company web search"}</button>
      </form>
      ${renderCompanySearchResult(state)}
    </section>
  `;
}

function formatCountryCode(code) {
  const clean = String(code || "").trim().toUpperCase();
  return COUNTRY_LABELS[clean] ? `${clean} - ${COUNTRY_LABELS[clean]}` : clean;
}

function cpvLabel(code) {
  const clean = String(code || "").replace(/\D/g, "");
  if (!clean) return "";
  return CPV_LABELS[clean] || CPV_DIVISION_LABELS[clean.slice(0, 2)] || "";
}

function formatCpvChip(code) {
  const clean = String(code || "").trim();
  const label = cpvLabel(clean);
  return label ? `CPV ${clean} - ${label}` : `CPV ${clean}`;
}

function supplierPortalNote(url) {
  if (!url) return "";
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    if (host.includes("tendsign.com")) return "TendSign supplier portal; account may be required";
    return "External supplier portal; account may be required";
  } catch {
    return "External supplier portal; account may be required";
  }
}

function renderNoticeExtra(notice) {
  const documentUrl = Array.isArray(notice.documentUrls) ? notice.documentUrls[0] : "";
  const submissionUrl = Array.isArray(notice.submissionUrls) ? notice.submissionUrls[0] : "";
  const documentPortalNote = notice.documentPortalNote || supplierPortalNote(documentUrl);
  const submissionPortalNote = notice.submissionPortalNote || supplierPortalNote(submissionUrl);
  const facts = [
    Array.isArray(notice.documentLanguages) && notice.documentLanguages.length ? `Documents: ${notice.documentLanguages.join(", ")}` : "",
    notice.documentAccess ? `Access: ${notice.documentAccess}` : "",
    Array.isArray(notice.receiptDeadlines) && notice.receiptDeadlines.length ? `Receipt deadline: ${notice.receiptDeadlines[0]}` : "",
    documentPortalNote ? `Procurement portal: ${documentPortalNote}` : "",
    submissionPortalNote ? `Submission portal: ${submissionPortalNote}` : "",
    notice.electronicSubmission ? `Electronic submission: ${notice.electronicSubmission}` : "",
    notice.electronicOrdering ? `Electronic ordering: ${notice.electronicOrdering}` : "",
    notice.multipleTender ? `Multiple tenders: ${notice.multipleTender}` : "",
    notice.nda ? `NDA: ${notice.nda}` : ""
  ].filter(Boolean);
  if (!documentUrl && !submissionUrl && !facts.length) return "";
  return `
    <div class="dev-notice-extra">
      <div class="dev-notice-links">
        ${documentUrl ? `<a href="${escapeHtml(documentUrl)}" target="_blank" rel="noopener">Procurement portal</a>` : ""}
        ${submissionUrl ? `<a href="${escapeHtml(submissionUrl)}" target="_blank" rel="noopener">Submission portal</a>` : ""}
      </div>
      ${facts.length ? `<div class="dev-notice-facts">${facts.map((fact) => `<span>${escapeHtml(fact)}</span>`).join("")}</div>` : ""}
    </div>
  `;
}

function renderCheckboxOption({ key, label, detail, checked, active }) {
  return `
    <label class="dev-check-item ${active ? "active" : ""}">
      <input type="checkbox" data-ted-query-option="${escapeHtml(key)}" ${checked ? "checked" : ""}>
      <span>
        <strong>${escapeHtml(label)}</strong>
        <small>${escapeHtml(detail)}</small>
      </span>
    </label>
  `;
}

function renderQueryChecklist(preview, state) {
  const options = preview.queryOptions || {};
  const activeParts = [
    preview.terms.length ? "Text terms" : "",
    preview.countryFilter ? "Buyer country" : "",
    options.deadline ? "Future deadline" : ""
  ].filter(Boolean);
  return `
    <section class="dev-panel">
      <div class="dev-panel-head">
        <div>
          <span class="eyebrow">API call checklist</span>
          <h2>Choose what this dry test sends</h2>
          <p class="muted">Toggle one filter at a time to see whether text terms, country, or deadline are removing relevant TED results.</p>
        </div>
        <span class="status-pill ${preview.query ? "good" : "warn"}">${activeParts.length || 0} active filter${activeParts.length === 1 ? "" : "s"}</span>
      </div>
      <div class="dev-checklist-grid">
        ${renderCheckboxOption({
          key: "textTerms",
          label: "Text terms",
          detail: preview.terms.length ? `${preview.terms.length} keyword/sector/certification terms` : "No terms built from the current Company Brain",
          checked: options.textTerms !== false,
          active: Boolean(preview.terms.length)
        })}
        ${renderCheckboxOption({
          key: "buyerCountry",
          label: "Buyer country",
          detail: preview.countryFilter || (preview.regions.length ? "Regions are not mapped to TED country codes" : "No region set in Company Brain"),
          checked: options.buyerCountry !== false,
          active: Boolean(preview.countryFilter)
        })}
        ${renderCheckboxOption({
          key: "deadline",
          label: "Future deadline",
          detail: `DD >= ${preview.deadlineFloor}`,
          checked: options.deadline !== false,
          active: options.deadline !== false
        })}
      </div>
      <div class="dev-test-actions">
        <span class="muted">${preview.query ? `Current test: ${activeParts.join(" + ") || "none"}` : "Select at least one API filter before running the test."}</span>
      </div>
    </section>
  `;
}

function numberValue(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

function buildTedWebsiteSearchUrl(preview, diagnostics) {
  const params = new URLSearchParams();
  const terms = diagnostics?.signals?.terms?.length ? diagnostics.signals.terms : preview.terms;
  params.set("search-scope", "ACTIVE");
  if (terms?.length) {
    params.set("FT", terms.join(" "));
  }
  return `${TED_WEB_SEARCH_URL}?${params.toString()}`;
}

function noticeUrl(notice) {
  const direct = String(notice?.url || "").trim();
  if (direct) return direct;
  const publicationNumber = String(notice?.publicationNumber || "").trim();
  return publicationNumber ? `https://ted.europa.eu/en/notice/-/detail/${encodeURIComponent(publicationNumber)}` : "";
}

function renderResponseSummary(diagnostics) {
  if (!diagnostics) {
    return `
      <div class="dev-empty">
        <strong>No diagnostics run yet</strong>
        <span>Run a dry test to see the TED query, request body, response counts, and sample notices.</span>
      </div>
    `;
  }

  const response = diagnostics.response || {};
  const imported = numberValue(diagnostics.importedCount);
  const matches = numberValue(diagnostics.matchCount);
  const total = numberValue(response.totalNoticeCount ?? diagnostics.totalNoticeCount);
  const returned = numberValue(response.noticeCount ?? diagnostics.noticeCount);
  const displayed = Array.isArray(response.sampleNotices) ? response.sampleNotices.length : 0;
  const requestLimit = numberValue(diagnostics.request?.body?.limit);
  return `
    <div class="dev-stat-grid">
      <article>
        <span>TED status</span>
        <strong>${escapeHtml(response.status || "unknown")}</strong>
      </article>
      <article>
        <span>TED total</span>
        <strong>${total}</strong>
      </article>
      <article>
        <span>API returned</span>
        <strong>${returned}</strong>
      </article>
      <article>
        <span>Displayed</span>
        <strong>${displayed}</strong>
      </article>
      <article>
        <span>Request limit</span>
        <strong>${requestLimit || "n/a"}</strong>
      </article>
      <article>
        <span>${diagnostics.diagnosticsOnly ? "Dry-run import" : "Imported"}</span>
        <strong>${diagnostics.diagnosticsOnly ? "off" : imported}</strong>
      </article>
      <article>
        <span>Match rows</span>
        <strong>${diagnostics.diagnosticsOnly ? "off" : matches}</strong>
      </article>
    </div>
  `;
}

function renderWhyNoHits(preview, diagnostics, state) {
  const response = diagnostics?.response || {};
  const total = numberValue(response.totalNoticeCount ?? diagnostics?.totalNoticeCount);
  const missing = getBrainMissingSignals(state.brain || {});
  const reasons = [];

  if (diagnostics?.searchMode === "minimal") {
    reasons.push("Minimal test mode sends no Company Brain terms. It only checks whether TED returns future-deadline notices.");
  }
  if (!preview.query) {
    reasons.push("No API filters are selected. Turn on at least one checklist item before running the dry test.");
  }
  if (!state.brain) {
    reasons.push("No saved Company Brain exists for the selected company.");
  }
  if (!isBrainReadyForSearch(state.brain)) {
    reasons.push(`Profile quality is below ${PROFILE_READY_THRESHOLD}%, so the TED function will stop before searching.`);
  }
  if (!preview.terms.length) {
    reasons.push(preview.queryOptions?.textTerms === false
      ? "Text terms are turned off for this test."
      : "No searchable TED terms were built from keywords, sectors, or certifications.");
  }
  if (preview.terms.length > 6) {
    reasons.push("The search uses many product-specific terms. Try fewer, broader phrases first.");
  }
  if (preview.countryCodes?.length) {
    reasons.push(`Buyer country filter is active: ${preview.countryFilter}.`);
  } else if (preview.queryOptions?.buyerCountry === false) {
    reasons.push("Buyer country is turned off for this test.");
  } else if (preview.regions.length && preview.searchMode !== "minimal") {
    reasons.push("Saved regions are broad or not mapped to TED country codes yet. Use a country such as Sweden to narrow buyers.");
  }
  if (preview.queryOptions?.deadline === false) {
    reasons.push("Future-deadline filtering is turned off for this test, so old or closed notices may appear.");
  }
  if (diagnostics && total === 0) {
    reasons.push("TED returned zero notices for the exact query shown below.");
    reasons.push("The deadline filter only includes notices with a future deadline.");
  }
  if (diagnostics?.error) {
    reasons.push(`The refresh function returned ${diagnostics.error}.`);
  }
  if (missing.length) {
    reasons.push(`Company Brain still flags missing signals: ${missing.join(", ")}.`);
  }
  if (!reasons.length) {
    reasons.push("The query returned notices. If none show on the dashboard, inspect import/match counts and sample notices below.");
  }

  return `
    <ul class="dev-reason-list">
      ${reasons.map((reason) => `<li>${escapeHtml(reason)}</li>`).join("")}
    </ul>
  `;
}

function queriesMatch(diagnostics, preview) {
  if (!diagnostics?.query) return false;
  return String(diagnostics.query || "") === String(preview.query || "");
}

function renderRunButton(state, preview, label = "Run this API test") {
  const disabled = state.ui.busy === "tedDiagnostics" || !preview.query;
  return `<button class="btn subtle" type="button" data-action="run-ted-diagnostics" ${disabled ? "disabled" : ""}>${state.ui.busy === "tedDiagnostics" ? "Testing..." : escapeHtml(label)}</button>`;
}

function renderSamples(diagnostics, preview, state) {
  if (state.ui.busy === "tedDiagnostics") {
    return `
      <div class="dev-empty">
        <strong>Running TED API test...</strong>
        <span>Calling the app Edge Function, which calls TED with the query shown above.</span>
      </div>
    `;
  }
  if (!diagnostics) {
    return `
      <div class="dev-empty">
        <strong>No dry test has run yet</strong>
        <span>Choose the checklist filters, then run the API test from the query panel above.</span>
      </div>
    `;
  }
  if (!queriesMatch(diagnostics, preview)) {
    return `
      <div class="dev-empty warn">
        <strong>This preview query has not been run yet</strong>
        <span>The samples below are hidden because the last executed query was different. Run the API test from the query panel above.</span>
      </div>
      <div class="dev-executed-query">
        <span>Last executed query</span>
        <pre class="dev-code single-line"><code>${escapeHtml(diagnostics.query || "No executed query")}</code></pre>
      </div>
    `;
  }
  const samples = diagnostics?.response?.sampleNotices || [];
  if (!samples.length) {
    const response = diagnostics?.response || {};
    const status = response.status || "unknown";
    const total = numberValue(response.totalNoticeCount ?? diagnostics?.totalNoticeCount);
    return `
      <div class="dev-empty warn">
        <strong>No sample notices returned</strong>
        <span>TED status: ${escapeHtml(status)}. TED total for this query: ${total}. If total is above zero, the deployed Edge Function may need to be refreshed so it returns sample rows.</span>
      </div>
    `;
  }
  const response = diagnostics?.response || {};
  const total = numberValue(response.totalNoticeCount ?? diagnostics?.totalNoticeCount);
  const returned = numberValue(response.noticeCount ?? diagnostics?.noticeCount);
  const limit = numberValue(diagnostics?.request?.body?.limit);
  return `
    <p class="muted">Showing ${samples.length} sample notice${samples.length === 1 ? "" : "s"} from ${returned} returned on API page 1${limit ? ` with limit ${limit}` : ""}. TED reports ${total} total notice${total === 1 ? "" : "s"} for this query.</p>
    <div class="dev-sample-list">
      ${samples.map((notice) => `
        <article>
          <div class="dev-sample-heading">
            <div>
              <strong>${escapeHtml(notice.title || "Untitled TED notice")}</strong>
              <span>${escapeHtml([notice.publicationNumber, notice.buyer, notice.country, notice.deadline].filter(Boolean).join(" / "))}</span>
            </div>
            ${noticeUrl(notice) ? `<a class="btn secondary" href="${escapeHtml(noticeUrl(notice))}" target="_blank" rel="noopener">Open notice</a>` : ""}
          </div>
          <div class="dev-cpv-row">
            <span>CPV category codes</span>
            ${renderPills((notice.cpvCodes || []).map(formatCpvChip), "No CPV codes in sample")}
          </div>
          ${renderNoticeExtra(notice)}
        </article>
      `).join("")}
    </div>
  `;
}

export function renderDevelopment(state) {
  const brain = state.brain || {};
  const selectedQueryOptions = state.tedQueryOptions || { textTerms: true, buyerCountry: true, deadline: true };
  const standardPreview = buildTedDiagnosticsPreview(brain, { queryOptions: selectedQueryOptions });
  const minimalPreview = buildTedDiagnosticsPreview(brain, { searchMode: "minimal" });
  const diagnostics = state.tedDiagnostics;
  const preview = diagnostics?.searchMode === "minimal" ? minimalPreview : standardPreview;
  const tedWebsiteSearchUrl = buildTedWebsiteSearchUrl(preview, diagnostics);
  const queryIsCurrent = queriesMatch(diagnostics, preview);
  const readiness = getBrainReadinessScore(brain);
  const functionUrl = functionsUrl(appConfig.tedRefreshFunction);
  const clientPayload = {
    workspaceId: state.workspace?.id || "",
    diagnosticsOnly: true,
    searchMode: preview.searchMode,
    queryOptions: preview.queryOptions,
    brain: {
      company_name: brain.company_name || "",
      organization_number: brain.organization_number || "",
      duns_number: brain.duns_number || "",
      keywords: brain.keywords || [],
      sectors: brain.sectors || [],
      certifications: brain.certifications || [],
      regions: brain.regions || []
    }
  };

  return `
    <section class="view-heading">
      <div>
        <span class="eyebrow">Development diagnostics</span>
        <h1>TED search test bench</h1>
        <p>Inspect what the selected company sends into TED search and why the current query may return zero notices.</p>
      </div>
    </section>

    ${renderCompanySearchTest(state)}

    ${renderQueryChecklist(standardPreview, state)}

    <section class="dev-panel">
      <div class="dev-panel-head">
        <div>
          <span class="eyebrow">TED query</span>
          <h2>Preview query and browser check</h2>
        </div>
        <div class="dev-query-actions">
          ${renderRunButton(state, preview)}
          <a class="btn secondary" href="${escapeHtml(tedWebsiteSearchUrl)}" target="_blank" rel="noopener">Open browser check</a>
        </div>
      </div>
      <p class="muted">The exact API query below is sent as a POST body, so it cannot be opened directly as a browser URL. The button opens the closest TED website search; the server-side API query may also include buyer-country filters such as Sweden.</p>
      <pre class="dev-code single-line"><code>${escapeHtml(preview.query)}</code></pre>
      ${diagnostics && !queryIsCurrent ? `
        <div class="dev-empty warn">
          <strong>Preview changed since last run</strong>
          <span>The preview above is different from the last executed query. Run the selected API test again to fetch matching samples.</span>
        </div>
        <div class="dev-executed-query">
          <span>Last executed query</span>
          <pre class="dev-code single-line"><code>${escapeHtml(diagnostics.query || "No executed query")}</code></pre>
        </div>
      ` : ""}
    </section>

    <section class="dev-panel">
      <span class="eyebrow">Returned sample</span>
      <h2>TED notices from the last dry test or refresh</h2>
      ${renderSamples(diagnostics, preview, state)}
    </section>

    <section class="dev-grid">
      <article class="dev-panel">
        <div class="dev-panel-head">
          <div>
            <span class="eyebrow">Selected company</span>
            <h2>${escapeHtml(preview.companyName || state.workspace?.name || "No company selected")}</h2>
          </div>
          <span class="status-pill ${readiness >= PROFILE_READY_THRESHOLD ? "good" : "risk"}">${readiness}% profile quality</span>
        </div>
        <div class="dev-fact-list">
          <div><span>Org number</span><strong>${escapeHtml(preview.organizationNumber || "Not set")}</strong></div>
          <div><span>D-U-N-S</span><strong>${escapeHtml(preview.dunsNumber || "Not set")}</strong></div>
          <div><span>Website</span><strong>${escapeHtml(preview.website || "Not set")}</strong></div>
          <div><span>Workspace</span><strong>${escapeHtml(state.workspace?.id || "Not loaded")}</strong></div>
        </div>
      </article>

      <article class="dev-panel">
        <span class="eyebrow">Search terms sent</span>
        <h2>${preview.terms.length} TED text term${preview.terms.length === 1 ? "" : "s"} (${preview.searchMode})</h2>
        ${renderPills(preview.terms, "No terms built")}
        <div class="dev-inline-meta">
          <span>Buyer country filter</span>
          ${renderPills((preview.countryCodes || []).map(formatCountryCode), preview.searchMode === "minimal" ? "Disabled in minimal test" : "No mapped country filter")}
        </div>
      </article>
    </section>

    <section class="dev-panel minimal-test-panel">
      <div class="dev-panel-head">
        <div>
          <span class="eyebrow">Minimal search check</span>
          <h2>Deadline-only TED ping</h2>
          <p class="muted">Use this when the normal Company Brain query returns zero hits. It sends no company, sector, certification, keyword, or country terms, only the future-deadline filter.</p>
        </div>
        <button class="btn subtle" type="button" data-action="run-ted-minimal-diagnostics" ${state.ui.busy === "tedDiagnostics" ? "disabled" : ""}>Test minimal search</button>
      </div>
      <pre class="dev-code single-line"><code>${escapeHtml(minimalPreview.query)}</code></pre>
    </section>

    <section class="dev-panel">
      <span class="eyebrow">Company Brain signals</span>
      <div class="dev-signal-grid">
        <div><strong>Keywords</strong>${renderPills(preview.keywords)}</div>
        <div><strong>Sectors</strong>${renderPills(preview.sectors)}</div>
        <div><strong>Certifications</strong>${renderPills(preview.certifications)}</div>
        <div><strong>Regions</strong>${renderPills(preview.regions)}</div>
        <div><strong>Mapped buyer countries</strong>${renderPills((preview.countryCodes || []).map(formatCountryCode), preview.searchMode === "minimal" ? "Disabled in minimal test" : "No mapped countries")}</div>
      </div>
    </section>

    <section class="dev-panel">
      <div class="dev-panel-head">
        <div>
          <span class="eyebrow">Why there may be no hits</span>
          <h2>Diagnostic readout</h2>
        </div>
        <button class="btn secondary" type="button" data-route="/app/brain/tender-profile">Edit tender profile</button>
      </div>
      ${renderWhyNoHits(preview, diagnostics, state)}
      ${renderResponseSummary(diagnostics)}
    </section>

    <section class="dev-two-column">
      <article class="dev-panel">
        <span class="eyebrow">Browser to Edge Function</span>
        <h2>Client request preview</h2>
        <p class="muted">Authorization is intentionally omitted. The server verifies the workspace and reloads the saved Company Brain before calling TED.</p>
        <pre class="dev-code"><code>POST ${escapeHtml(functionUrl)}
${jsonBlock(clientPayload)}</code></pre>
      </article>

      <article class="dev-panel">
        <span class="eyebrow">Edge Function to TED</span>
        <h2>TED request body</h2>
        <pre class="dev-code"><code>${jsonBlock(diagnostics?.request?.body || preview.requestBody)}</code></pre>
      </article>
    </section>
  `;
}
