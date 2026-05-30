// Polymai runtime Stripe config.
// Frontend-safe only: no secret keys, webhook secrets, restricted keys, or private provider tokens.
(function () {
  const supabaseConfig = window.__POLYMAI_SUPABASE_CONFIG__ || {};
  const functionsBaseUrl = supabaseConfig.functionsBaseUrl || "https://pfnlebwkbhblytpvaokd.supabase.co/functions/v1";
  const fixedProductPrice = Object.freeze({
    key: "starter",
    name: "TenderRadar AI Starter",
    amount: 29900,
    priceAmount: 29900,
    price_amount: 29900,
    unitAmount: 29900,
    unit_amount: 29900,
    currency: "eur",
    interval: "month",
  });
  window.__POLYMAI_STRIPE_CONFIG__ = {
    appId: "app682",
    mode: "test",
    publishableKey: "",
    functionsBaseUrl: "https://pfnlebwkbhblytpvaokd.supabase.co/functions/v1",
    checkoutFunctionName: "app682-tenderradar-create-checkout-session",
    webhookFunctionName: "app682-tenderradar-stripe-webhook",
    billingPortalFunctionName: "app682-tenderradar-billing-portal",
    checkoutUrl: "https://pfnlebwkbhblytpvaokd.supabase.co/functions/v1/app682-tenderradar-create-checkout-session",
    webhookUrl: "https://pfnlebwkbhblytpvaokd.supabase.co/functions/v1/app682-tenderradar-stripe-webhook",
    billingPortalUrl: "https://pfnlebwkbhblytpvaokd.supabase.co/functions/v1/app682-tenderradar-billing-portal",
    defaultSuccessUrl: "",
    defaultCancelUrl: "",
    defaultPriceIds: [],
    fixedPriceId: "",
    fixedPriceID: "",
    priceId: "",
    priceID: "",
    fixedProductName: "TenderRadar AI Starter",
    fixedProductPriceAmount: 29900,
    fixedProductAmount: 29900,
    fixedPriceAmount: 29900,
    fixedProductUnitAmount: 29900,
    fixedUnitAmount: 29900,
    fixedProductPriceCents: 29900,
    fixedProductCurrency: "eur",
    fixedProductPriceCurrency: "eur",
    fixedCurrency: "eur",
    fixedProductInterval: "month",
    displayCurrency: "EUR",
    currency: "eur",
    billingInterval: "month",
    vatRate: 0.25,
    vatRatePercent: 25,
    taxBehavior: "exclusive",
    taxLabel: "VAT",
    taxIdCollection: true,
    billingAddressCollection: "required",
    fixedProductPrice,
    fixedProduct: {
      name: "TenderRadar AI Starter",
      priceAmount: 29900,
      price_amount: 29900,
      amount: 29900,
      unitAmount: 29900,
      unit_amount: 29900,
      currency: "eur",
      interval: "month"
    },
    products: [fixedProductPrice]
  };
  window.__POLYMAI_STRIPE_CONFIG__.functionsBaseUrl = functionsBaseUrl;
  window.__POLYMAI_STRIPE_CONFIG__.checkoutUrl = `${functionsBaseUrl}/app682-tenderradar-create-checkout-session`;
  window.__POLYMAI_STRIPE_CONFIG__.webhookUrl = `${functionsBaseUrl}/app682-tenderradar-stripe-webhook`;
  window.__POLYMAI_STRIPE_CONFIG__.billingPortalUrl = `${functionsBaseUrl}/app682-tenderradar-billing-portal`;
})();
