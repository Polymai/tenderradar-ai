import {
  brainReadinessMessage,
  getBrainMissingSignals,
  getBrainReadinessScore,
  isBrainReadyForSearch,
  PROFILE_READY_THRESHOLD
} from "../services/companyBrain.js";

const steps = [
  "Identity",
  "Tender profile",
  "Review"
];

function escapeAttr(value) {
  return String(value ?? "").replaceAll('"', "&quot;");
}

function escapeText(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function listValue(value) {
  return Array.isArray(value) ? value.join(", ") : value || "";
}

function renderStepFields(step, draft) {
  if (step === 0) {
    return `
      <section class="form-section ai-input-section compact" aria-labelledby="onboarding-ai-inputs-heading">
        <div class="form-section-heading">
          <div>
            <span class="eyebrow">Company identity</span>
            <h2 id="onboarding-ai-inputs-heading">Find the right company first</h2>
            <p>Company name plus org number or D-U-N-S is the cleanest starting point. Website or a short brief can help when identifiers are unknown.</p>
          </div>
          <span class="input-flag">Used by profile builder</span>
        </div>
        <div class="brain-grid compact-brain-grid">
          <div class="form-row">
            <label for="brain-company">Company name</label>
            <input id="brain-company" name="companyName" value="${escapeAttr(draft.companyName)}" required>
          </div>
          <div class="form-row">
            <label for="brain-org">Org / registration number</label>
            <input id="brain-org" name="organizationNumber" value="${escapeAttr(draft.organizationNumber)}" placeholder="556123-4567">
          </div>
          <div class="form-row">
            <label for="brain-duns">D-U-N-S number</label>
            <input id="brain-duns" name="dunsNumber" value="${escapeAttr(draft.dunsNumber)}" placeholder="123456789" inputmode="numeric">
          </div>
          <div class="form-row wide">
            <label for="brain-website">Company website</label>
            <input id="brain-website" name="websiteUrl" type="url" inputmode="url" placeholder="https://your-company.com" value="${escapeAttr(draft.websiteUrl)}">
          </div>
        </div>
        <details class="inline-details">
          <summary>Optional source material</summary>
          <div class="form-row">
            <label for="brain-source-notes">Company brief or document text</label>
            <textarea id="brain-source-notes" name="sourceNotes" placeholder="Paste a short company description, services, proof points, regions, or restrictions.">${escapeText(draft.sourceNotes)}</textarea>
            <span class="field-help">Useful if the company is hard to identify from name and org number alone.</span>
          </div>
          <div class="form-row">
            <label for="brain-document">Upload company brief</label>
            <input id="brain-document" name="companyDocument" type="file" accept=".txt,.md,.csv,.json,.html,.htm,text/*">
            <span class="field-help">${draft.sourceDocumentName ? `Loaded: ${escapeText(draft.sourceDocumentName)}` : "Text-based files can be used to build the profile."}</span>
          </div>
        </details>
      </section>
    `;
  }
  if (step === 1) {
    return `
      <section class="form-section">
        <div class="form-section-heading">
          <div>
            <span class="eyebrow">TED search setup</span>
            <h2>Define the search profile</h2>
            <p>Use a few phrases and regions. The profile builder can draft these from the company identity.</p>
          </div>
        </div>
        <div class="brain-grid compact-brain-grid">
          <div class="form-row wide">
            <label for="brain-keywords">Search terms</label>
            <textarea id="brain-keywords" name="keywords" placeholder="AI image recognition, nutrition tracking, digital health">${escapeText(listValue(draft.keywords))}</textarea>
          </div>
          <div class="form-row">
            <label for="brain-sectors">Target markets</label>
            <textarea id="brain-sectors" name="sectors" placeholder="Digital health, mobile applications">${escapeText(listValue(draft.sectors))}</textarea>
          </div>
          <div class="form-row">
            <label for="brain-regions">Countries / regions</label>
            <textarea id="brain-regions" name="regions" placeholder="Sweden, Nordics, EU">${escapeText(listValue(draft.regions))}</textarea>
          </div>
          <div class="form-row wide">
            <label for="brain-dealbreakers">No-bid rules</label>
            <textarea id="brain-dealbreakers" name="dealbreakers" placeholder="No on-site-only delivery, no unsupported language requirements">${escapeText(listValue(draft.dealbreakers))}</textarea>
          </div>
        </div>
      </section>
    `;
  }
  const score = getBrainReadinessScore(draft);
  const ready = isBrainReadyForSearch(draft);
  const missing = getBrainMissingSignals(draft);
  return `
    <div class="detail-section">
      <h2>Ready to open TenderRadar</h2>
      <p class="muted">TED search is unlocked only when the company identity, search terms, and regions are specific enough.</p>
      <div class="readiness-inline ${ready ? "ready" : "locked"}">
        <div>
          <strong>${score}% profile quality</strong>
          <span>${brainReadinessMessage(draft)}.</span>
        </div>
        <div class="quality-bar" aria-label="Company Brain profile quality">
          <span style="width: ${score}%"></span>
        </div>
      </div>
      ${!ready && missing.length ? `<p class="muted">Add ${missing.slice(0, 3).map(escapeText).join(", ")} before running TED search. The dashboard opens now; search unlocks at ${PROFILE_READY_THRESHOLD}%.</p>` : ""}
      <ul class="feature-list">
        <li><strong>Company:</strong> ${draft.companyName || "Not set"}</li>
        <li><strong>Org number:</strong> ${draft.organizationNumber || "Not set"}</li>
        <li><strong>D-U-N-S:</strong> ${draft.dunsNumber || "Not set"}</li>
        <li><strong>Search terms:</strong> ${listValue(draft.keywords) || listValue(draft.sectors) || "Not set"}</li>
        <li><strong>Regions:</strong> ${listValue(draft.regions) || "Not set"}</li>
      </ul>
    </div>
  `;
}

export function renderOnboarding(state) {
  const step = Math.min(state.ui.onboardingStep, steps.length - 1);
  const draft = state.onboardingDraft;
  return `
    <section class="onboarding-panel">
      <span class="eyebrow">Company Brain setup</span>
      <h1>${steps[step]}</h1>
      <p class="section-copy">Start with the minimum data needed to find the right company and search TED.</p>
      <div class="stepper" aria-label="Onboarding progress">
        ${steps.map((_, index) => `<span class="step-dot ${index <= step ? "active" : ""}"></span>`).join("")}
      </div>
      <form class="form-grid" data-form="onboarding">
        ${renderStepFields(step, draft)}
        ${state.ui.error ? `<p class="form-status error" role="alert">${state.ui.error}</p>` : ""}
        ${state.ui.notice ? `<p class="form-status success" role="status">${state.ui.notice}</p>` : ""}
        <div class="form-actions">
          <button class="btn secondary" type="button" data-action="onboarding-prev" ${step === 0 ? "disabled" : ""}>Back</button>
          ${step === 0 ? `<button class="btn subtle" type="button" data-action="build-brain-draft" ${state.ui.busy === "brainBuild" ? "disabled" : ""}>${state.ui.busy === "brainBuild" ? "Building..." : "Find company with AI"}</button>` : ""}
          ${step < steps.length - 1
            ? `<button class="btn" type="button" data-action="onboarding-next">Continue</button>`
            : `<button class="btn" type="submit" ${state.ui.busy === "onboarding" ? "disabled" : ""}>${state.ui.busy === "onboarding" ? "Saving..." : "Open dashboard"}</button>`}
        </div>
      </form>
    </section>
  `;
}
