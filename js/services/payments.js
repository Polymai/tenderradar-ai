import { appConfig, functionsUrl } from "../config/runtime.js";
import { appFrom, getSupabaseClient } from "../lib/supabaseClient.js";

function getStripeRuntimeConfig() {
  return window.__POLYMAI_STRIPE_CONFIG__ || {};
}

export function getVatRate() {
  const stripeConfig = getStripeRuntimeConfig();
  const rate = Number(stripeConfig.vatRate);
  return Number.isFinite(rate) && rate >= 0 ? rate : 0.25;
}

export function formatMinorAmount(amount, currency = "eur") {
  if (amount === null || amount === undefined || amount === "") return "Not set";
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return "Not set";
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency: String(currency || "eur").toUpperCase(),
    maximumFractionDigits: numeric % 100 === 0 ? 0 : 2
  }).format(numeric / 100);
}

export function getPlanCatalog() {
  return appConfig.plans.map((plan) => {
    const currency = plan.currency || "eur";
    const net = Number(plan.unitAmount);
    const hasPrice = Number.isFinite(net) && net > 0;
    const vat = hasPrice ? Math.round(net * getVatRate()) : null;
    return {
      ...plan,
      currency,
      interval: plan.interval || "month",
      netAmount: hasPrice ? net : null,
      vatAmount: vat,
      grossAmount: hasPrice ? net + vat : null
    };
  });
}

export function planById(planId) {
  return getPlanCatalog().find((plan) => plan.id === planId) || getPlanCatalog()[0];
}

export async function loadPaymentEvents(workspaceId) {
  if (!workspaceId) return [];
  const { data, error } = await appFrom("payment_events")
    .select("id,event_type,status,amount_total,amount_subtotal,amount_tax,currency,created_at,processed_at,session_id,subscription_id,customer_id,invoice_id,invoice_url,invoice_pdf_url")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false })
    .limit(12);
  if (error) throw new Error(error.message || "Could not load billing activity.");
  return data || [];
}

export async function startCheckout({ plan, email = "", workspaceId = "", returnPath = "/pricing" }) {
  const stripeConfig = getStripeRuntimeConfig();
  const functionName = stripeConfig.checkoutFunctionName || "app682-tenderradar-create-checkout-session";
  const endpoint = stripeConfig.functionsBaseUrl
    ? `${stripeConfig.functionsBaseUrl}/${functionName}`
    : functionsUrl(functionName);
  const safeReturnPath = String(returnPath || "/pricing").startsWith("/app") ? "/app/account" : "/pricing";

  const { data } = await getSupabaseClient().auth.getSession();
  const token = data.session && data.session.access_token;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify({
      plan,
      email,
      workspaceId,
      successUrl: `${window.location.origin}${window.location.pathname}#${safeReturnPath}?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${window.location.origin}${window.location.pathname}#${safeReturnPath}?checkout=cancelled`
    })
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.message || "Checkout is not ready yet.");
  }
  if (!payload.checkoutUrl) {
    throw new Error("Checkout did not return a payment link.");
  }
  window.location.assign(payload.checkoutUrl);
  return payload;
}

export async function openBillingPortal({ workspaceId = "" }) {
  const stripeConfig = getStripeRuntimeConfig();
  const functionName = stripeConfig.billingPortalFunctionName || "app682-tenderradar-billing-portal";
  const endpoint = stripeConfig.functionsBaseUrl
    ? `${stripeConfig.functionsBaseUrl}/${functionName}`
    : functionsUrl(functionName);
  const { data } = await getSupabaseClient().auth.getSession();
  const token = data.session && data.session.access_token;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify({
      workspaceId,
      returnUrl: `${window.location.origin}${window.location.pathname}#/app/account`
    })
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.message || "Billing management is not ready yet.");
  }
  if (!payload.portalUrl && !payload.url) {
    throw new Error("Billing management did not return a link.");
  }
  window.location.assign(payload.portalUrl || payload.url);
  return payload;
}
