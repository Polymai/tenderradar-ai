import { renderPublicHeader } from "../components/BrandHeader.js";
import { formatMinorAmount, getPlanCatalog, getVatRate } from "../services/payments.js";

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function renderPriceBreakdown(plan) {
  return `
    <div class="price">${formatMinorAmount(plan.netAmount, plan.currency)} <span>/${escapeHtml(plan.interval)}</span></div>
    <dl class="price-breakdown">
      <div><dt>Plan price</dt><dd>${formatMinorAmount(plan.netAmount, plan.currency)} excl. VAT</dd></div>
      <div><dt>Estimated VAT ${Math.round(getVatRate() * 100)}%</dt><dd>${formatMinorAmount(plan.vatAmount, plan.currency)}</dd></div>
      <div><dt>Estimated total</dt><dd>${formatMinorAmount(plan.grossAmount, plan.currency)} ${String(plan.currency).toUpperCase()}</dd></div>
    </dl>
    <p class="price-note">Final VAT is calculated in checkout from billing country and VAT ID.</p>
  `;
}

export function renderPricing(state = {}) {
  const checkoutStatus = state.ui?.busy === "checkout" ? "Preparing checkout..." : "";
  const checkoutResult = state.route?.params?.checkout;
  const plans = getPlanCatalog();
  const actionLabel = state.session ? "Start checkout" : "Start trial";
  return `
    <div class="page-shell">
      ${renderPublicHeader({ authenticated: Boolean(state.session) })}
      <main class="pricing-section">
        <div class="container">
          <div class="section-heading">
            <span class="section-kicker">Plans</span>
            <h1 class="section-title">Tender coverage that matches your bid rhythm.</h1>
            <p class="section-copy">Prices are shown in EUR per month, excluding VAT. Each plan shows the VAT estimate and total before you open checkout.</p>
            ${checkoutResult === "success" ? `<p class="form-status success" role="status">Checkout returned successfully. Your plan updates after payment confirmation.</p>` : ""}
            ${checkoutResult === "cancelled" ? `<p class="form-status" role="status">Checkout was cancelled. You can choose a plan when ready.</p>` : ""}
            ${state.ui?.error ? `<p class="form-status error" role="alert">${state.ui.error}</p>` : ""}
            ${state.ui?.notice ? `<p class="form-status success" role="status">${state.ui.notice}</p>` : ""}
            ${checkoutStatus ? `<p class="form-status" role="status">${checkoutStatus}</p>` : ""}
          </div>
          <div class="pricing-grid">
            ${plans.map((plan, index) => `
              <article class="pricing-card ${index === 1 ? "featured" : ""}">
                <h3>${escapeHtml(plan.name)}</h3>
                <p>${escapeHtml(plan.fit)}</p>
                ${renderPriceBreakdown(plan)}
                <ul class="feature-list">
                  <li>Company Brain fit scoring</li>
                  <li>Tender tracking board</li>
                  <li>Source coverage cues</li>
                </ul>
                <button class="btn ${index === 1 ? "" : "secondary"}" type="button" data-action="start-checkout" data-plan="${plan.id}" ${state.ui?.busy === "checkout" ? "disabled" : ""}>${actionLabel}</button>
              </article>
            `).join("")}
          </div>
        </div>
      </main>
    </div>
  `;
}
