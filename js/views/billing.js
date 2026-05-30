import { formatMinorAmount, getPlanCatalog, getVatRate, planById } from "../services/payments.js";

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function statusLabel(status = "") {
  const labels = {
    checkout_completed: "Checkout complete",
    subscription_active: "Subscription active",
    subscription_cancelled: "Subscription cancelled",
    invoice_paid: "Invoice paid",
    payment_failed: "Payment failed",
    async_payment_failed: "Payment failed",
    async_payment_succeeded: "Payment received"
  };
  return labels[status] || "Recorded";
}

function formatDate(value) {
  if (!value) return "Not recorded";
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function safeExternalUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function isSettledPayment(event) {
  return ["checkout_completed", "subscription_active", "invoice_paid", "async_payment_succeeded"].includes(event?.status);
}

function renderInvoiceLinks(event) {
  const invoiceUrl = safeExternalUrl(event.invoice_url);
  const pdfUrl = safeExternalUrl(event.invoice_pdf_url);
  if (!invoiceUrl && !pdfUrl) return "";
  return `
    <div class="billing-activity-links">
      ${invoiceUrl ? `<a class="btn subtle compact-btn" href="${escapeHtml(invoiceUrl)}" target="_blank" rel="noopener noreferrer">Open Stripe invoice</a>` : ""}
      ${pdfUrl ? `<a class="btn secondary compact-btn" href="${escapeHtml(pdfUrl)}" target="_blank" rel="noopener noreferrer">Download PDF</a>` : ""}
    </div>
  `;
}

function renderPlanPrice(plan) {
  return `
    <div class="price">${formatMinorAmount(plan.netAmount, plan.currency)} <span>/${escapeHtml(plan.interval)}</span></div>
    <dl class="price-breakdown compact">
      <div><dt>Excl. VAT</dt><dd>${formatMinorAmount(plan.netAmount, plan.currency)}</dd></div>
      <div><dt>Est. VAT ${Math.round(getVatRate() * 100)}%</dt><dd>${formatMinorAmount(plan.vatAmount, plan.currency)}</dd></div>
      <div><dt>Est. total</dt><dd>${formatMinorAmount(plan.grossAmount, plan.currency)} ${String(plan.currency).toUpperCase()}</dd></div>
    </dl>
  `;
}

function renderActivity(events) {
  if (!events.length) {
    return `
      <div class="empty-state compact">
        <h2>No payment activity yet</h2>
        <p class="muted">Completed checkout and invoice updates will appear here after payment confirmation.</p>
      </div>
    `;
  }
  return `
    <div class="billing-activity-list">
      ${events.map((event) => `
        <article class="billing-activity">
          <div>
            <strong>${escapeHtml(statusLabel(event.status))}</strong>
            <span>${escapeHtml(formatDate(event.processed_at || event.created_at))}</span>
            ${renderInvoiceLinks(event)}
          </div>
          <dl class="activity-amounts">
            <div><dt>Subtotal</dt><dd>${formatMinorAmount(event.amount_subtotal ?? event.amount_total, event.currency || "eur")}</dd></div>
            <div><dt>VAT</dt><dd>${formatMinorAmount(event.amount_tax ?? 0, event.currency || "eur")}</dd></div>
            <div><dt>Total</dt><dd>${formatMinorAmount(event.amount_total, event.currency || "eur")}</dd></div>
          </dl>
        </article>
      `).join("")}
    </div>
  `;
}

function renderCompaniesSection(state, currentPlanId) {
  const workspaces = state.workspaces?.length
    ? state.workspaces
    : state.workspace
      ? [state.workspace]
      : [];
  const activeWorkspaceId = state.workspace?.id || state.activeWorkspaceId;
  const hasGrowthAccess = currentPlanId === "growth" || workspaces.some((workspace) => workspace.plan === "growth");
  const canAddCompany = hasGrowthAccess || workspaces.length < 1;
  const busy = state.ui?.busy || "";

  return `
    <section class="detail-section account-companies">
      <div class="account-section-heading">
        <div>
          <span class="eyebrow">Companies</span>
          <h2>Company access</h2>
          <p class="muted">Starter includes 1 company. Growth supports multiple companies and company switching.</p>
        </div>
        <span class="status-pill ${hasGrowthAccess ? "good" : "warn"}">${hasGrowthAccess ? "Growth multi-company" : "Starter: 1 company"}</span>
      </div>
      <div class="company-switch-list" aria-label="Companies">
        ${workspaces.map((workspace) => {
          const isActive = workspace.id === activeWorkspaceId;
          return `
            <article class="company-switch-row ${isActive ? "active" : ""}">
              <div>
                <h3>${escapeHtml(workspace.name || "Untitled company")}</h3>
                <p>${escapeHtml(planById(workspace.plan || "starter")?.name || "Starter")} plan</p>
              </div>
              <div class="company-switch-actions">
                ${isActive ? `<span class="status-pill good">Active</span>` : `<button class="btn secondary" type="button" data-action="switch-company" data-workspace-id="${escapeHtml(workspace.id)}" ${busy ? "disabled" : ""}>Switch company</button>`}
              </div>
            </article>
          `;
        }).join("")}
      </div>
      <form class="company-add-form" data-form="company">
        <label>
          <span>New company name</span>
          <input type="text" name="companyName" placeholder="Example AB" autocomplete="organization" ${canAddCompany || !workspaces.length ? "" : "disabled"}>
        </label>
        <button class="btn" type="submit" ${busy || (!canAddCompany && workspaces.length) ? "disabled" : ""}>${busy === "companyAdd" ? "Adding..." : "Add company"}</button>
      </form>
      ${canAddCompany
        ? `<p class="muted compact-copy">New companies start empty. Build the Company Brain before refreshing TED.</p>`
        : `
          <div class="company-upgrade-callout">
            <p>Upgrade to Growth to add and switch between multiple companies.</p>
            <button class="btn subtle" type="button" data-action="start-checkout" data-plan="growth" ${busy === "checkout" ? "disabled" : ""}>${busy === "checkout" ? "Preparing..." : "Upgrade to Growth"}</button>
          </div>
        `}
    </section>
  `;
}

export function renderBilling(state) {
  const events = state.paymentEvents || [];
  const latest = events[0] || null;
  const settled = isSettledPayment(latest);
  const currentPlan = planById(state.workspace?.plan || "starter");
  const currentPlanId = currentPlan?.id || "starter";
  const plans = getPlanCatalog();
  const checkoutResult = state.route?.params?.checkout;
  const canManageBilling = Boolean(latest?.customer_id);
  const companyName = state.brain?.company_name || state.workspace?.name || "Current company";
  const userEmail = state.profile?.email || state.user?.email || "Secure account";

  return `
    <section class="view-heading">
      <div>
        <span class="eyebrow">Account</span>
        <h1>Account settings</h1>
        <p>Manage plan, payment status, company settings, and testing actions from one place.</p>
      </div>
    </section>
    ${checkoutResult === "success" ? `<p class="form-status success" role="status">Checkout returned successfully. Billing updates after payment confirmation.</p>` : ""}
    ${checkoutResult === "cancelled" ? `<p class="form-status" role="status">Checkout was cancelled. No plan change was recorded.</p>` : ""}
    <section class="billing-summary-grid">
      <article class="detail-section">
        <span class="eyebrow">User account</span>
        <h2>${escapeHtml(userEmail)}</h2>
        <p class="muted">Sign-in is handled securely. App access is still scoped to this TenderRadar company.</p>
        <button class="btn secondary" type="button" data-action="sign-out">Sign out</button>
      </article>
      <article class="detail-section">
        <span class="eyebrow">Company</span>
        <h2>${escapeHtml(companyName)}</h2>
        <p class="muted">The active company controls Company Brain, TED searches, matches, tracking, reports, and plan context.</p>
        <button class="btn secondary" type="button" data-route="/app/brain">Edit company profile</button>
      </article>
    </section>
    ${renderCompaniesSection(state, currentPlanId)}
    <section class="billing-summary-grid">
      <article class="detail-section">
        <span class="eyebrow">Current plan</span>
        <h2>${escapeHtml(currentPlan?.name || "Starter")}</h2>
        <p class="muted">${settled ? "Payment is recorded for this company." : "Checkout has not been confirmed for this company yet."}</p>
        <div class="cluster">
          <span class="status-pill ${settled ? "good" : "warn"}">${settled ? statusLabel(latest.status) : "Payment pending"}</span>
          <span class="status-pill">${String(currentPlan?.currency || "eur").toUpperCase()}</span>
        </div>
        <button class="btn subtle" type="button" data-action="open-billing-management" ${state.ui?.busy === "billingPortal" || !canManageBilling ? "disabled" : ""}>${state.ui?.busy === "billingPortal" ? "Opening..." : canManageBilling ? "Manage billing" : "Complete checkout first"}</button>
      </article>
      <article class="detail-section">
        <span class="eyebrow">Tax and currency</span>
        <h2>EUR, VAT-exclusive</h2>
        <p class="muted">Plan prices are stored and shown in EUR excluding VAT. Checkout collects billing address and VAT ID, then calculates final tax from billing details.</p>
        <dl class="price-breakdown compact">
          <div><dt>Display currency</dt><dd>EUR</dd></div>
          <div><dt>Planning VAT estimate</dt><dd>${Math.round(getVatRate() * 100)}%</dd></div>
          <div><dt>Tax behavior</dt><dd>VAT added at checkout</dd></div>
        </dl>
      </article>
    </section>
    <section class="billing-plan-grid">
      ${plans.map((plan, index) => {
        const isCurrent = plan.id === currentPlanId;
        const disabled = isCurrent && settled;
        const label = disabled ? "Current plan" : isCurrent ? "Start checkout" : `Choose ${plan.name}`;
        return `
          <article class="pricing-card ${index === 1 ? "featured" : ""}">
            <div class="cluster spread">
              <h3>${escapeHtml(plan.name)}</h3>
              ${isCurrent ? `<span class="status-pill good">Selected</span>` : ""}
            </div>
            <p>${escapeHtml(plan.fit)}</p>
            ${renderPlanPrice(plan)}
            <button class="btn ${index === 1 ? "" : "secondary"}" type="button" data-action="start-checkout" data-plan="${escapeHtml(plan.id)}" ${state.ui?.busy === "checkout" || disabled ? "disabled" : ""}>${state.ui?.busy === "checkout" ? "Preparing..." : label}</button>
          </article>
        `;
      }).join("")}
    </section>
    <section class="detail-section">
      <div class="cluster spread">
        <div>
          <span class="eyebrow">Payment activity</span>
          <h2>Recent payments</h2>
        </div>
      </div>
      ${renderActivity(events)}
    </section>
    <section class="detail-section danger-zone account-danger-zone">
      <div class="danger-zone-body">
        <div>
          <span class="eyebrow">Danger zone</span>
          <h2>Delete company</h2>
          <p>Removes this company workspace, Company Brain, matched tenders, tracking records, and reports for testing.</p>
        </div>
        <button class="btn danger" type="button" data-action="delete-company" ${state.ui?.busy ? "disabled" : ""}>Delete company</button>
      </div>
    </section>
  `;
}
