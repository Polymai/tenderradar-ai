import { renderPublicHeader } from "../components/BrandHeader.js";
import { formatMinorAmount, getPlanCatalog, getVatRate } from "../services/payments.js";

function renderLandingPrice(plan) {
  return `${formatMinorAmount(plan.netAmount, plan.currency)} <span>/${plan.interval}</span>`;
}

function renderLandingTaxNote(plan) {
  return `Excl. VAT. Est. total ${formatMinorAmount(plan.grossAmount, plan.currency)} with ${Math.round(getVatRate() * 100)}% VAT.`;
}

export function renderLanding(state = {}) {
  const plans = getPlanCatalog();
  return `
    <div class="page-shell">
      ${renderPublicHeader({ authenticated: Boolean(state.session) })}
      <main>
        <section class="hero">
          <div class="container hero-grid">
            <div class="hero-copy motion-fade-up">
              <span class="eyebrow">Public tender radar for bid teams</span>
              <h1>TenderRadar AI</h1>
              <p class="hero-lede">Find the public tenders worth your bid effort, score them against your Company Brain, and move the right opportunities into a visible pursuit plan.</p>
              <div class="hero-actions">
                <button class="btn" type="button" data-route="/auth">Start trial</button>
                <button class="btn secondary" type="button" data-route="/pricing">View plans</button>
              </div>
              <div class="hero-signals" aria-label="TenderRadar outcomes">
                <div class="hero-signal"><strong>92%</strong><span>top match in preview feed</span></div>
                <div class="hero-signal"><strong>10 days</strong><span>deadline pressure surfaced</span></div>
                <div class="hero-signal"><strong>4 stages</strong><span>from watchlist to submitted</span></div>
              </div>
            </div>
            <div class="hero-media motion-fade-up">
              <span class="hero-media-label">Actual app dashboard preview</span>
              <img src="/assets/hero-dashboard.png" alt="Actual TenderRadar AI dashboard preview with KPI cards, tender filters, match scores, and recommendations">
            </div>
          </div>
        </section>
        <section class="trust-band">
          <div class="container trust-row">
            <div class="trust-item"><strong>TED-sourced workflow</strong><span>Designed for European public tender triage.</span></div>
            <div class="trust-item"><strong>Source coverage cues</strong><span>See where a recommendation needs review.</span></div>
            <div class="trust-item"><strong>Company Brain fit</strong><span>Weight sectors, regions, credentials, and dealbreakers.</span></div>
            <div class="trust-item"><strong>Team tracking</strong><span>Keep every pursuit in one decision board.</span></div>
          </div>
        </section>
        <section class="value-section" id="features">
          <div class="container">
            <div class="section-heading">
              <span class="section-kicker">What changes</span>
              <h2 class="section-title">Bid only where your evidence is strongest.</h2>
              <p class="section-copy">TenderRadar AI turns raw notices into ranked decisions, clear risks, and practical next actions for the team responsible for winning public work.</p>
            </div>
            <div class="value-grid">
              <article class="value-card lift-hover">
                <h3>Fit scoring</h3>
                <p>Compare every tender against your sectors, certifications, delivery capacity, and regional focus.</p>
              </article>
              <article class="value-card lift-hover">
                <h3>Risk checks</h3>
                <p>Flag missing proof, deadline pressure, and low-confidence recommendations before a bid lead commits.</p>
              </article>
              <article class="value-card lift-hover">
                <h3>Pursuit board</h3>
                <p>Move tenders from watching to submitted with visible status, owner notes, and next steps.</p>
              </article>
            </div>
          </div>
        </section>
        <section class="pricing-section">
          <div class="container">
            <div class="section-heading">
              <span class="section-kicker">Plans</span>
              <h2 class="section-title">Start focused, scale when coverage grows.</h2>
            </div>
            <div class="pricing-grid">
              ${plans.map((plan, index) => `
                <article class="pricing-card ${index === 1 ? "featured" : ""}">
                  <h3>${plan.name}</h3>
                  <p>${plan.id === "starter" ? "One focused team building a reliable qualification habit." : "Multiple bid owners, wider region coverage, and weekly shortlist reviews."}</p>
                  <div class="price">${renderLandingPrice(plan)}</div>
                  <p class="price-note">${renderLandingTaxNote(plan)}</p>
                  <button class="btn ${index === 1 ? "" : "secondary"}" type="button" data-route="/auth">${index === 1 ? "Choose Growth" : "Start"}</button>
                </article>
              `).join("")}
            </div>
          </div>
        </section>
      </main>
    </div>
  `;
}
