export const APP_SCHEMA = "app682_tenderradar";

export const appConfig = Object.freeze({
  appId: "app682",
  name: "TenderRadar AI",
  schema: APP_SCHEMA,
  aiResearchFunction: "app682-tenderradar-ai-app-prefixed",
  companyBrainSaveFunction: "app682-tenderradar-save-company-brain",
  tedRefreshFunction: "app682-tenderradar-refresh-tenders",
  statusColumns: [
    { id: "watching", label: "Watching" },
    { id: "qualifying", label: "Qualifying" },
    { id: "bid_ready", label: "Bid ready" },
    { id: "submitted", label: "Submitted" }
  ],
  plans: [
    { id: "starter", name: "Starter", price: "299", unitAmount: 29900, currency: "eur", interval: "month", fit: "Focused teams validating tender fit" },
    { id: "growth", name: "Growth", price: "749", unitAmount: 74900, currency: "eur", interval: "month", fit: "Bid teams covering multiple regions" }
  ]
});

export function getRuntimeConfig() {
  const config = window.__POLYMAI_SUPABASE_CONFIG__;
  if (!config) {
    throw new Error("TenderRadar AI runtime configuration is missing.");
  }
  return config;
}

export function storageKey(name) {
  return `${getRuntimeConfig().appStoragePrefix}${name}`;
}

export function getEmailRedirectTo() {
  const config = getRuntimeConfig();
  if (config.siteUrl) return config.siteUrl;
  return `${window.location.origin}${window.location.pathname}`;
}

export function functionsUrl(functionName) {
  const config = getRuntimeConfig();
  return `${config.functionsBaseUrl}/${functionName}`;
}
