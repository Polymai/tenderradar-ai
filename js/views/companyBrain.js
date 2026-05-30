import {
  brainReadinessMessage,
  getBrainMissingSignals,
  getBrainQualityGuidance,
  getBrainReadinessScore,
  isCredibleWebsite,
  isBrainReadyForSearch,
  normalizeSourceNotes,
  PROFILE_READY_THRESHOLD
} from "../services/companyBrain.js";

function escapeAttr(value) {
  return String(value ?? "").replaceAll('"', "&quot;");
}

function escapeText(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function listItems(value) {
  return Array.isArray(value)
    ? value.map((item) => String(item || "").trim()).filter(Boolean)
    : String(value || "").split(",").map((item) => item.trim()).filter(Boolean);
}

function listValue(value) {
  return listItems(value).join(", ");
}

function getCompanyName(brain) {
  return brain.company_name || brain.companyName || "Company profile";
}

function getOrganizationNumber(brain) {
  return brain.organization_number || brain.organizationNumber || "";
}

function getDunsNumber(brain) {
  return brain.duns_number || brain.dunsNumber || "";
}

function cleanText(value) {
  return String(value || "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#*_`>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function excerpt(value, fallback = "Not set", maxLength = 240) {
  const text = cleanText(value);
  if (!text) return fallback;
  return text.length > maxLength ? `${text.slice(0, maxLength - 1).trim()}...` : text;
}

function renderChipList(items, empty = "Not set", limit = 8) {
  const chips = listItems(items).slice(0, limit);
  if (!chips.length) return `<span class="muted">${escapeText(empty)}</span>`;
  return `
    <div class="brain-chip-list">
      ${chips.map((chip) => `<span class="brain-chip">${escapeText(chip)}</span>`).join("")}
    </div>
  `;
}

function renderBrainTabs(activeRoute) {
  return `
    <nav class="brain-tabs" aria-label="Company Brain sections">
      <a class="${activeRoute === "brain" ? "active" : ""}" href="#/app/brain">Company overview</a>
      <a class="${activeRoute === "brainTenderProfile" ? "active" : ""}" href="#/app/brain/tender-profile">Tender profile</a>
    </nav>
  `;
}

function renderIdentityFields(brain, sourceNotes, websiteValue, rawWebsite) {
  const dunsNumber = getDunsNumber(brain);
  return `
    <div class="brain-grid compact-brain-grid">
      <div class="form-row">
        <label for="brain-company-edit">Company name</label>
        <input id="brain-company-edit" name="companyName" value="${escapeAttr(brain.company_name || brain.companyName)}" required>
      </div>
      <div class="form-row">
        <label for="brain-org-edit">Org / registration number</label>
        <input id="brain-org-edit" name="organizationNumber" value="${escapeAttr(getOrganizationNumber(brain))}" placeholder="556123-4567">
        <span class="field-help">Used to identify the right company before AI fills the tender profile.</span>
      </div>
      <div class="form-row">
        <label for="brain-duns-edit">D-U-N-S number</label>
        <input id="brain-duns-edit" name="dunsNumber" value="${escapeAttr(dunsNumber)}" placeholder="123456789" inputmode="numeric">
        <span class="field-help">Useful for companies outside local registration systems.</span>
      </div>
      <div class="form-row wide">
        <label for="brain-website-edit">Company website</label>
        <input id="brain-website-edit" name="websiteUrl" type="url" inputmode="url" placeholder="https://your-company.com" value="${escapeAttr(websiteValue)}">
        <span class="field-help">${rawWebsite && !websiteValue ? "Placeholder or invalid websites are ignored." : "Optional, but useful when the org number is unknown."}</span>
      </div>
    </div>
    <details class="inline-details">
      <summary>Optional source material</summary>
      <div class="brain-grid compact-brain-grid">
        <div class="form-row wide">
          <label for="brain-source-notes-edit">Company brief or document text</label>
          <textarea id="brain-source-notes-edit" name="sourceNotes" placeholder="Paste a short company description, services, proof points, regions, or restrictions.">${escapeText(sourceNotes)}</textarea>
        </div>
        <div class="form-row wide">
          <label for="brain-document-edit">Upload company brief</label>
          <input id="brain-document-edit" name="companyDocument" type="file" accept=".txt,.md,.csv,.json,.html,.htm,text/*">
          <span class="field-help">${brain.source_document_name ? `Last source: ${escapeText(brain.source_document_name)}` : "Text-based files are read locally, then used for profile building."}</span>
        </div>
      </div>
    </details>
  `;
}

function renderSuggestionValue(value) {
  if (Array.isArray(value)) return value.map(escapeText).join(", ");
  return escapeText(value);
}

function renderSuggestionModal(review = {}) {
  const safeReview = review || {};
  const suggestions = Array.isArray(safeReview.suggestions) ? safeReview.suggestions : [];
  if (!suggestions.length) return "";
  return `
    <section class="brain-suggestion-backdrop" role="presentation">
      <div class="brain-suggestion-modal" role="dialog" aria-modal="true" aria-labelledby="brain-suggestions-heading">
        <div class="modal-heading">
          <div>
            <span class="eyebrow">Profile suggestions</span>
            <h2 id="brain-suggestions-heading">Review missing tender-search fields</h2>
            <p>Checked items will be added to the editable fields below. Nothing is saved until you confirm.</p>
          </div>
          <button class="icon-btn" type="button" data-action="close-brain-suggestions" aria-label="Close suggestions">X</button>
        </div>
        <div class="suggestion-review-list">
          ${suggestions.map((suggestion) => `
            <label class="suggestion-review-item">
              <input type="checkbox" name="brainSuggestion" value="${escapeAttr(suggestion.target)}" checked>
              <span>
                <strong>${escapeText(suggestion.label)}</strong>
                <small>${escapeText(suggestion.reason)}</small>
                <em>${renderSuggestionValue(suggestion.value)}</em>
              </span>
            </label>
          `).join("")}
        </div>
        <div class="modal-actions">
          <button class="btn secondary" type="button" data-action="close-brain-suggestions">Cancel</button>
          <button class="btn subtle" type="button" data-action="apply-brain-suggestions">Apply selected</button>
          <button class="btn" type="button" data-action="save-brain-suggestions">Apply and save</button>
        </div>
      </div>
    </section>
  `;
}

function renderReadinessCard(brain, score, ready, missing) {
  return `
    <section class="readiness-card ${ready ? "ready" : "locked"}">
      <div>
        <span class="eyebrow">TED search gate</span>
        <h2>${ready ? "Ready to search TED" : "Add the minimum search profile"}</h2>
        <p>${brainReadinessMessage(brain)}. TED search unlocks at ${PROFILE_READY_THRESHOLD}% profile quality.</p>
        ${missing.length ? `<p class="muted">Needed next: ${missing.slice(0, 3).map(escapeText).join(", ")}.</p>` : ""}
      </div>
      <div class="quality-meter" style="--quality: ${score}">
        <strong>${score}%</strong>
        <span>profile quality</span>
      </div>
    </section>
  `;
}

function renderCompanyOverview(state, brain, score, ready, missing, sourceNotes, rawWebsite, websiteValue) {
  const companyName = getCompanyName(brain);
  const organizationNumber = getOrganizationNumber(brain);
  const dunsNumber = getDunsNumber(brain);
  const companyBrief = excerpt(sourceNotes || brain.narrative, "Add an org number, D-U-N-S, website, or brief, then let the profile builder fill the tender profile.", 280);
  const website = isCredibleWebsite(rawWebsite) ? rawWebsite : "";
  return `
    <section class="view-heading">
      <div>
        <span class="eyebrow">Company Brain</span>
        <h1>Company overview</h1>
        <p>Keep the company identity precise. The tender profile stays separate so the overview remains readable.</p>
      </div>
      ${renderBrainTabs(state.route.name)}
    </section>
    <section class="company-profile-card simplified-profile">
      <div class="company-profile-head">
        <div>
          <span class="eyebrow">Company identity</span>
          <h2>${escapeText(companyName)}</h2>
          <div class="identity-meta">
            ${organizationNumber ? `<span>Org ${escapeText(organizationNumber)}</span>` : `<span class="warn-text">Org number missing</span>`}
            ${dunsNumber ? `<span>D-U-N-S ${escapeText(dunsNumber)}</span>` : ""}
            ${website ? `<a href="${escapeAttr(website)}" target="_blank" rel="noreferrer">${escapeText(website.replace(/^https?:\/\//, ""))}</a>` : `<span>No website saved</span>`}
          </div>
        </div>
        <span class="status-pill ${ready ? "good" : "warn"}">${score}% profile quality</span>
      </div>
      <p class="company-brief">${escapeText(companyBrief)}</p>
      <div class="company-fact-grid minimal-fact-grid">
        <article>
          <span>Identity</span>
          <strong>${organizationNumber || dunsNumber || website ? "Specific company match" : "Needs identifier"}</strong>
          <small>Use org number, D-U-N-S, or website.</small>
        </article>
        <article>
          <span>TED search</span>
          <strong>${ready ? "Unlocked" : "Locked"}</strong>
          <small>${missing.length ? missing[0] : "Profile has enough signal."}</small>
        </article>
        <article>
          <span>Search terms</span>
          <strong>${listItems(brain.keywords).length + listItems(brain.sectors).length}</strong>
          <small>Markets and keywords combined.</small>
        </article>
      </div>
    </section>
    <section class="company-focus-grid minimal-company-grid">
      <article class="company-focus-card">
        <span class="eyebrow">What TED searches for</span>
        <h2>Search terms</h2>
        ${renderChipList([...listItems(brain.keywords), ...listItems(brain.sectors)], "No search terms saved", 10)}
      </article>
      <article class="company-focus-card">
        <span class="eyebrow">Where to search</span>
        <h2>Regions</h2>
        ${renderChipList(brain.regions, "No regions saved", 6)}
      </article>
      <article class="company-focus-card">
        <span class="eyebrow">Avoid</span>
        <h2>No-bid rules</h2>
        ${renderChipList(brain.dealbreakers, "No no-bid rules saved", 5)}
      </article>
    </section>
    <form class="brain-editor compact-editor form-grid" data-form="brain">
      <section class="form-section ai-input-section compact">
        <div class="form-section-heading">
          <div>
            <span class="eyebrow">Profile builder input</span>
            <h2>Find the company and build the tender profile</h2>
            <p>Company name plus org number or D-U-N-S is enough to start. Website and source material improve the result.</p>
          </div>
          <span class="input-flag">Used by profile builder</span>
        </div>
        ${renderIdentityFields(brain, sourceNotes, websiteValue, rawWebsite)}
      </section>
      <div class="form-actions">
        <button class="btn secondary" type="button" data-route="/app/brain/tender-profile">Edit tender profile</button>
        <button class="btn subtle" type="button" data-action="build-brain" ${state.ui.busy === "brainBuild" ? "disabled" : ""}>${state.ui.busy === "brainBuild" ? "Building..." : "Find company with AI"}</button>
        <button class="btn" type="submit" ${state.ui.busy === "brain" ? "disabled" : ""}>${state.ui.busy === "brain" ? "Saving..." : "Save company"}</button>
      </div>
    </form>
  `;
}

function renderQualityItem(item) {
  return `
    <article class="quality-guidance-item ${escapeAttr(item.status)}">
      <div>
        <div class="signal-card-heading">
          <span class="quality-guidance-status">${escapeText(item.status)}</span>
          <strong>${escapeText(item.label)}</strong>
        </div>
        <p>${escapeText(item.detail)}</p>
        ${item.status !== "complete" ? `<small>${escapeText(item.action)}</small>` : ""}
      </div>
    </article>
  `;
}

function renderTenderProfile(state, brain, score, ready, missing) {
  const guidance = getBrainQualityGuidance(brain);
  return `
    <section class="view-heading">
      <div>
        <span class="eyebrow">Tender profile</span>
        <h1>TED search setup</h1>
        <p>Only the fields that drive TED search and opportunity matching live here.</p>
      </div>
      ${renderBrainTabs(state.route.name)}
    </section>
    ${renderReadinessCard(brain, score, ready, missing)}
    <section class="quality-guidance compact-quality">
      <div class="cluster spread">
        <div>
          <span class="eyebrow">Minimum profile</span>
          <h2>${guidance.nextActions.length ? `${guidance.nextActions.length} thing${guidance.nextActions.length === 1 ? "" : "s"} to improve` : "Ready profile"}</h2>
          <p>${guidance.nextActions.length ? "These are the only signals required before searching TED." : "The profile has enough company identity, terms, and geography for TED search."}</p>
        </div>
        ${guidance.nextActions.length ? `<button class="btn subtle" type="button" data-action="suggest-brain-gaps" ${state.ui.busy ? "disabled" : ""}>Fix missing fields with AI</button>` : `<span class="status-pill good">Complete</span>`}
      </div>
      <div class="quality-guidance-grid compact-guidance-grid">
        ${guidance.items.map(renderQualityItem).join("")}
      </div>
    </section>
    <form class="brain-editor form-grid" data-form="brain">
      <section class="form-section profile-field-section" aria-labelledby="profile-fields-heading">
        <div class="form-section-heading">
          <div>
            <span class="eyebrow">TED matching signals</span>
            <h2 id="profile-fields-heading">What TenderRadar should search for</h2>
            <p>Keep the profile short. Good search terms beat long company descriptions.</p>
          </div>
        </div>
        <div class="brain-grid compact-brain-grid">
          <div class="form-row wide">
            <label for="brain-keywords-edit">Search terms</label>
            <textarea id="brain-keywords-edit" name="keywords" placeholder="AI image recognition, nutrition tracking, digital health">${escapeText(listValue(brain.keywords))}</textarea>
            <span class="field-help">Use 3-8 phrases a tender notice would actually contain.</span>
          </div>
          <div class="form-row">
            <label for="brain-sectors-edit">Target markets</label>
            <textarea id="brain-sectors-edit" name="sectors" placeholder="Digital health, mobile applications">${escapeText(listValue(brain.sectors))}</textarea>
          </div>
          <div class="form-row">
            <label for="brain-regions-edit">Countries / regions</label>
            <textarea id="brain-regions-edit" name="regions" placeholder="Sweden, Nordics, EU">${escapeText(listValue(brain.regions))}</textarea>
          </div>
          <div class="form-row wide">
            <label for="brain-dealbreakers-edit">No-bid rules</label>
            <textarea id="brain-dealbreakers-edit" name="dealbreakers" placeholder="No on-site-only delivery, no unsupported language requirements">${escapeText(listValue(brain.dealbreakers))}</textarea>
          </div>
        </div>
        <details class="inline-details">
          <summary>Optional proof points</summary>
          <div class="form-row">
            <label for="brain-certifications-edit">Proof points and certifications</label>
            <textarea id="brain-certifications-edit" name="certifications" placeholder="ISO 27001, public sector case study, medical-device experience">${escapeText(listValue(brain.certifications))}</textarea>
          </div>
        </details>
      </section>
      <div class="form-actions">
        <button class="btn secondary" type="button" data-route="/app/brain">Back to company overview</button>
        <button class="btn" type="submit" ${state.ui.busy === "brain" ? "disabled" : ""}>${state.ui.busy === "brain" ? "Saving..." : "Save tender profile"}</button>
      </div>
    </form>
  `;
}

export function renderCompanyBrain(state) {
  const brain = state.brainDraft || state.brain || state.onboardingDraft || {};
  const score = getBrainReadinessScore(brain);
  const ready = isBrainReadyForSearch(brain);
  const missing = getBrainMissingSignals(brain);
  const sourceNotes = normalizeSourceNotes(brain.source_notes || brain.sourceNotes);
  const rawWebsite = brain.company_website_url || brain.websiteUrl || "";
  const websiteValue = isCredibleWebsite(rawWebsite) ? rawWebsite : "";
  const content = state.route.name === "brainTenderProfile"
    ? renderTenderProfile(state, brain, score, ready, missing)
    : renderCompanyOverview(state, brain, score, ready, missing, sourceNotes, rawWebsite, websiteValue);
  return `${content}${renderSuggestionModal(state.ui.brainSuggestionReview)}`;
}
