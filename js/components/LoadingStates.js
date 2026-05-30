export function renderLoadingState(label = "Loading tender workspace") {
  return `
    <section class="detail-section stack" aria-live="polite">
      <div class="skeleton" style="height: 24px; width: 42%"></div>
      <div class="skeleton" style="height: 14px; width: 78%"></div>
      <div class="skeleton" style="height: 14px; width: 64%"></div>
      <p class="muted">${label}</p>
    </section>
  `;
}

export function renderErrorState(message, actionLabel = "Try again") {
  return `
    <section class="error-state" role="alert">
      <h2>Something needs attention</h2>
      <p>${message}</p>
      <button class="btn secondary" type="button" data-action="reload-data">${actionLabel}</button>
    </section>
  `;
}

export function renderEmptyState({ title, body, actionLabel = "", route = "" }) {
  return `
    <section class="empty-state">
      <h2>${title}</h2>
      <p class="muted">${body}</p>
      ${actionLabel ? `<button class="btn subtle" type="button" data-route="${route}">${actionLabel}</button>` : ""}
    </section>
  `;
}

const blockingLoaders = {
  brainBuild: {
    title: "Finding company and building profile",
    body: "Checking the company identity and preparing TED search signals. This stops automatically if the AI service takes too long."
  },
  brainSuggestion: {
    title: "Preparing profile suggestions",
    body: "Checking missing Company Brain sections against your source material."
  },
  companySearch: {
    title: "Testing company web search",
    body: "Searching public sources and parsing the result into Company Brain fields."
  },
  research: {
    title: "Refreshing assessment",
    body: "Checking source coverage, fit, and bid risk."
  },
  checkout: {
    title: "Opening secure checkout",
    body: "Preparing plan, currency, VAT, and billing details."
  },
  billingPortal: {
    title: "Opening billing management",
    body: "Finding your billing account and preparing the management link."
  },
  companyAdd: {
    title: "Adding company",
    body: "Creating the company space and preparing an empty Company Brain."
  },
  companySwitch: {
    title: "Switching company",
    body: "Loading the selected Company Brain, tenders, tracking, and account context."
  },
  deleteCompany: {
    title: "Deleting company",
    body: "Removing the workspace, saved matches, and tracking records."
  },
  tedDiagnostics: {
    title: "Testing TED search",
    body: "Running the current Company Brain query without importing tenders."
  }
};

export function renderBlockingLoader(busy) {
  const loader = blockingLoaders[busy];
  if (!loader) return "";
  return `
    <div class="blocking-loader" role="status" aria-live="assertive" aria-busy="true">
      <div class="blocking-loader-panel">
        <div class="blocking-loader-mark" aria-hidden="true">
          <span></span>
        </div>
        <div>
          <p class="eyebrow">Please wait</p>
          <h2>${loader.title}</h2>
          <p>${loader.body}</p>
        </div>
      </div>
    </div>
  `;
}
