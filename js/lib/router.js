const DEFAULT_ROUTE = "/";

export function parseRoute(rawHash = window.location.hash) {
  const clean = String(rawHash || "")
    .replace(/^#/, "")
    .replace(/^!/, "")
    .trim() || DEFAULT_ROUTE;
  const [rawPath, queryString = ""] = clean.split("?");
  const path = (rawPath.startsWith("/") ? rawPath : `/${rawPath}`) || DEFAULT_ROUTE;
  const query = Object.fromEntries(new URLSearchParams(queryString).entries());
  const parts = path.split("/").filter(Boolean);

  if (path === "/") return { path, name: "landing", params: {} };
  if (path === "/pricing") return { path, name: "pricing", params: query };
  if (path === "/auth") return { path, name: "auth", params: query };
  if (path === "/legal/privacy") return { path, name: "privacy", params: {} };
  if (path === "/legal/terms") return { path, name: "terms", params: {} };
  if (path === "/legal/cookies") return { path, name: "cookies", params: {} };
  if (path === "/app") return { path, name: "dashboard", params: {} };
  if (path === "/app/brain") return { path, name: "brain", params: {} };
  if (path === "/app/brain/tender-profile") return { path, name: "brainTenderProfile", params: {} };
  if (path === "/app/tracking") return { path, name: "tracking", params: {} };
  if (path === "/app/account" || path === "/app/billing") return { path, name: "account", params: query };
  if (path === "/app/dev") return { path, name: "development", params: {} };
  if (path === "/app/onboarding") return { path, name: "onboarding", params: {} };
  if (parts[0] === "app" && parts[1] === "opportunities" && parts[2]) {
    return { path, name: "opportunityDetail", params: { id: decodeURIComponent(parts[2]) } };
  }
  return { path: "/", name: "landing", params: {} };
}

export function navigate(path) {
  const target = path.startsWith("/") ? path : `/${path}`;
  if (window.location.hash === `#${target}`) {
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    return;
  }
  window.location.hash = target;
}

export function initRouter(onRoute) {
  const emit = () => onRoute(parseRoute());
  window.addEventListener("hashchange", emit);
  emit();
  return () => window.removeEventListener("hashchange", emit);
}

export function isProtectedRoute(route) {
  return route.path.startsWith("/app");
}
