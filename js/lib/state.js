import { storageKey } from "../config/runtime.js";

const defaultFilters = Object.freeze({
  search: "",
  region: "all",
  status: "all",
  minScore: "60"
});

const defaultTedQueryOptions = Object.freeze({
  textTerms: true,
  buyerCountry: true,
  deadline: true
});

function readJsonStorage(key, fallback) {
  try {
    const raw = window.localStorage.getItem(storageKey(key));
    return raw ? { ...fallback, ...JSON.parse(raw) } : { ...fallback };
  } catch {
    return { ...fallback };
  }
}

function writeJsonStorage(key, value) {
  try {
    window.localStorage.setItem(storageKey(key), JSON.stringify(value));
  } catch {
    /* Storage can be unavailable in private browsing; the app still runs. */
  }
}

function readStringStorage(key, fallback = "") {
  try {
    return window.localStorage.getItem(storageKey(key)) || fallback;
  } catch {
    return fallback;
  }
}

function writeStringStorage(key, value) {
  try {
    if (value) {
      window.localStorage.setItem(storageKey(key), value);
    } else {
      window.localStorage.removeItem(storageKey(key));
    }
  } catch {
    /* Storage can be unavailable in private browsing; the app still runs. */
  }
}

let state = {
  route: { path: "/", name: "landing", params: {} },
  session: null,
  user: null,
  profile: null,
  workspace: null,
  workspaces: [],
  activeWorkspaceId: readStringStorage("activeWorkspaceId"),
  members: [],
  brain: null,
  brainDraft: null,
  opportunities: [],
  matches: [],
  tracking: [],
  researchReports: [],
  tedDiagnostics: null,
  companySearchDiagnostics: null,
  paymentEvents: [],
  filters: readJsonStorage("filters", defaultFilters),
  tedQueryOptions: readJsonStorage("tedQueryOptions", defaultTedQueryOptions),
  onboardingDraft: readJsonStorage("onboardingDraft", {}),
  ui: {
    authMode: "signup",
    onboardingStep: 0,
    mobileNavOpen: false,
    busy: "",
    notice: "",
    error: "",
    brainSuggestionReview: null,
    dataStatus: "idle"
  }
};

const listeners = new Set();

export function getState() {
  return state;
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setState(patch) {
  state = typeof patch === "function" ? patch(state) : { ...state, ...patch };
  listeners.forEach((listener) => listener(state));
}

export function patchUi(patch) {
  setState((current) => ({ ...current, ui: { ...current.ui, ...patch } }));
}

export function setFilters(nextFilters) {
  const filters = { ...state.filters, ...nextFilters };
  writeJsonStorage("filters", filters);
  setState({ filters });
}

export function setTedQueryOptions(nextOptions) {
  const tedQueryOptions = {
    ...defaultTedQueryOptions,
    ...state.tedQueryOptions,
    ...nextOptions
  };
  writeJsonStorage("tedQueryOptions", tedQueryOptions);
  setState({ tedQueryOptions });
}

export function setOnboardingDraft(nextDraft) {
  const onboardingDraft = { ...state.onboardingDraft, ...nextDraft };
  writeJsonStorage("onboardingDraft", onboardingDraft);
  setState({ onboardingDraft });
}

export function clearOnboardingDraft() {
  try {
    window.localStorage.removeItem(storageKey("onboardingDraft"));
  } catch {}
  setState({ onboardingDraft: {} });
}

export function persistActiveWorkspaceId(workspaceId = "") {
  const activeWorkspaceId = String(workspaceId || "");
  writeStringStorage("activeWorkspaceId", activeWorkspaceId);
  return activeWorkspaceId;
}

export function setActiveWorkspaceId(workspaceId = "") {
  const activeWorkspaceId = persistActiveWorkspaceId(workspaceId);
  setState({ activeWorkspaceId });
}

export function mergeTrackingRecord(record) {
  const existing = state.tracking.filter((item) => item.opportunity_id !== record.opportunity_id);
  setState({ tracking: [record, ...existing] });
}

export function addResearchReport(report) {
  setState({ researchReports: [report, ...state.researchReports] });
}

export function getOpportunityModel(opportunity) {
  const match = state.matches.find((item) => item.opportunity_id === opportunity.id) || {};
  const tracking = state.tracking.find((item) => item.opportunity_id === opportunity.id) || {};
  return {
    ...opportunity,
    match,
    tracking,
    matchScore: Number(match.match_score ?? opportunity.match_score ?? 0),
    riskScore: Number(match.risk_score ?? opportunity.risk_score ?? 0),
    confidence: Number(match.confidence ?? opportunity.confidence ?? 0),
    pipelineStatus: tracking.status || "watching"
  };
}

export function getVisibleOpportunities() {
  const filters = state.filters;
  const term = filters.search.trim().toLowerCase();
  return state.opportunities
    .map(getOpportunityModel)
    .filter((item) => {
      const haystack = `${item.title} ${item.buyer} ${item.region} ${item.country}`.toLowerCase();
      const matchesTerm = !term || haystack.includes(term);
      const matchesRegion = filters.region === "all" || item.region === filters.region || item.country === filters.region;
      const matchesStatus = filters.status === "all" || item.pipelineStatus === filters.status;
      const matchesScore = item.matchScore >= Number(filters.minScore || 0);
      return matchesTerm && matchesRegion && matchesStatus && matchesScore;
    })
    .sort((a, b) => b.matchScore - a.matchScore);
}

export function getSelectedOpportunity(id) {
  const target = state.opportunities.find((item) => item.id === id || item.external_id === id);
  return target ? getOpportunityModel(target) : null;
}
