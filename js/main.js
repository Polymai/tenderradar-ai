import { afterRender } from "./lib/motion.js";
import { initRouter, isProtectedRoute, navigate } from "./lib/router.js";
import { addResearchReport, clearOnboardingDraft, getSelectedOpportunity, getState, mergeTrackingRecord, patchUi, persistActiveWorkspaceId, setActiveWorkspaceId, setFilters, setOnboardingDraft, setState, setTedQueryOptions, subscribe } from "./lib/state.js";
import { getCurrentSession, onAuthStateChange } from "./lib/supabaseClient.js";
import { ensureProfile, sendPasswordReset, sendSignInLink, signInWithPassword, signOut, signUpWithPassword, updatePassword } from "./services/auth.js";
import { completeOnboarding, getBrainQualityGuidance, getBrainReadinessScore, isBrainReadyForSearch, isCredibleWebsite, normalizeSourceNotes, PROFILE_READY_THRESHOLD, saveCompanyBrain } from "./services/companyBrain.js";
import { requestCompanyBrainBuild, requestCompanySearchTest, requestOpportunityResearch, saveResearchReport } from "./services/ai.js";
import { buildTedDiagnosticsPreview, loadOpportunitiesForWorkspace, refreshTenderFeed } from "./services/opportunities.js";
import { loadPaymentEvents, openBillingPortal, startCheckout } from "./services/payments.js";
import { updatePipelineStatus } from "./services/tracking.js";
import { createWorkspaceForUser, deleteWorkspaceOwned, loadWorkspaceBundle } from "./services/workspaces.js";
import { renderBlockingLoader } from "./components/LoadingStates.js";
import { renderAuth } from "./views/auth.js";
import { renderBilling } from "./views/billing.js";
import { renderCompanyBrain } from "./views/companyBrain.js";
import { renderDashboard } from "./views/dashboard.js";
import { renderDevelopment } from "./views/development.js";
import { renderLanding } from "./views/landing.js";
import { renderLegal } from "./views/legal.js";
import { renderOnboarding } from "./views/onboarding.js";
import { renderOpportunityDetail } from "./views/opportunityDetail.js";
import { renderPricing } from "./views/pricing.js";
import { renderShell } from "./views/shell.js";
import { renderTracking } from "./views/tracking.js";

const root = document.getElementById("app-root");
let routeUnsubscribe = null;
let authListener = null;
let contextLoading = false;

function splitList(value) {
  return String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function collectBrainFields(form) {
  const data = new FormData(form);
  const draft = {};
  if (data.has("companyName")) draft.companyName = String(data.get("companyName") || "").trim();
  if (data.has("organizationNumber")) draft.organizationNumber = String(data.get("organizationNumber") || "").trim();
  if (data.has("dunsNumber")) draft.dunsNumber = String(data.get("dunsNumber") || "").trim();
  if (data.has("websiteUrl")) draft.websiteUrl = String(data.get("websiteUrl") || "").trim();
  if (data.has("sourceNotes")) draft.sourceNotes = String(data.get("sourceNotes") || "").trim();
  if (data.has("capacity")) draft.capacity = String(data.get("capacity") || "").trim();
  if (data.has("narrative")) draft.narrative = String(data.get("narrative") || "").trim();
  if (data.has("sectors")) draft.sectors = splitList(data.get("sectors"));
  if (data.has("regions")) draft.regions = splitList(data.get("regions"));
  if (data.has("certifications")) draft.certifications = splitList(data.get("certifications"));
  if (data.has("dealbreakers")) draft.dealbreakers = splitList(data.get("dealbreakers"));
  if (data.has("keywords")) draft.keywords = splitList(data.get("keywords"));
  return draft;
}

function readTextFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read the uploaded document."));
    reader.readAsText(file);
  });
}

async function readCompanyDocument(form) {
  const file = form.querySelector('input[name="companyDocument"]')?.files?.[0];
  if (!file) return { documentText: "", documentName: "" };
  if (file.size > 260000) {
    throw new Error("Use a company brief under 250 KB for profile building.");
  }
  const supported = /(^text\/)|(\.(txt|md|csv|json|html|htm)$)/i.test(`${file.type} ${file.name}`);
  if (!supported) {
    throw new Error("Upload a text-based brief (.txt, .md, .csv, .json, or .html), or paste content into the brief field.");
  }
  const documentText = await readTextFile(file);
  return { documentText, documentName: file.name };
}

function normalizeBrainForSave(form) {
  const collected = collectBrainFields(form);
  const currentBrain = getState().brainDraft || getState().brain || {};
  const hasOwn = (name) => Object.prototype.hasOwnProperty.call(collected, name);
  const currentList = (name) => Array.isArray(currentBrain[name]) ? currentBrain[name] : [];
  return {
    companyName: hasOwn("companyName") ? collected.companyName : currentBrain.companyName || currentBrain.company_name || "Tender team",
    organizationNumber: hasOwn("organizationNumber") ? collected.organizationNumber : currentBrain.organizationNumber || currentBrain.organization_number || "",
    dunsNumber: hasOwn("dunsNumber") ? collected.dunsNumber : currentBrain.dunsNumber || currentBrain.duns_number || "",
    websiteUrl: hasOwn("websiteUrl") ? collected.websiteUrl : currentBrain.websiteUrl || currentBrain.company_website_url || "",
    sourceNotes: normalizeSourceNotes(hasOwn("sourceNotes") ? collected.sourceNotes : currentBrain.sourceNotes || currentBrain.source_notes || ""),
    sourceDocumentName: currentBrain.sourceDocumentName || currentBrain.source_document_name || "",
    sectors: hasOwn("sectors") ? collected.sectors : currentList("sectors"),
    regions: hasOwn("regions") ? collected.regions : currentList("regions"),
    certifications: hasOwn("certifications") ? collected.certifications : currentList("certifications"),
    dealbreakers: hasOwn("dealbreakers") ? collected.dealbreakers : currentList("dealbreakers"),
    keywords: hasOwn("keywords") ? collected.keywords : currentList("keywords"),
    capacity: hasOwn("capacity") ? collected.capacity : currentBrain.capacity || "",
    narrative: hasOwn("narrative") ? collected.narrative : currentBrain.narrative || ""
  };
}

function getCompanySearchTestInput() {
  const form = root.querySelector('form[data-form="company-search-test"]');
  const fallbackBrain = getState().brainDraft || getState().brain || {};
  if (!form) {
    return {
      companyName: fallbackBrain.companyName || fallbackBrain.company_name || getState().workspace?.name || "",
      organizationNumber: fallbackBrain.organizationNumber || fallbackBrain.organization_number || "",
      dunsNumber: fallbackBrain.dunsNumber || fallbackBrain.duns_number || "",
      websiteUrl: fallbackBrain.websiteUrl || fallbackBrain.company_website_url || ""
    };
  }
  const data = new FormData(form);
  return {
    companyName: String(data.get("companyName") || "").trim(),
    organizationNumber: String(data.get("organizationNumber") || "").trim(),
    dunsNumber: String(data.get("dunsNumber") || "").trim(),
    websiteUrl: String(data.get("websiteUrl") || "").trim()
  };
}

const suggestionTargets = {
  identity: {
    field: "organizationNumber",
    label: "company identifier",
    read: (brain) => brain.organizationNumber || brain.organization_number || brain.dunsNumber || brain.duns_number
  },
  evidence: {
    field: "sourceNotes",
    label: "company brief",
    read: (brain) => brain.sourceNotes
  },
  regions: {
    field: "regions",
    label: "regions",
    read: (brain) => brain.regions
  },
  tenderSignals: {
    field: "keywords",
    label: "tender keywords",
    read: (brain) => brain.keywords
  },
  noBid: {
    field: "dealbreakers",
    label: "no-bid rules",
    read: (brain) => brain.dealbreakers
  }
};

function getSuggestionDraft(target, builtBrain) {
  const config = suggestionTargets[target];
  if (!config) throw new Error("Choose a Company Brain section for the AI suggestion.");
  if (target === "identity" && !builtBrain.organizationNumber && !builtBrain.organization_number && (builtBrain.dunsNumber || builtBrain.duns_number)) {
    return {
      field: "dunsNumber",
      label: "D-U-N-S number",
      value: builtBrain.dunsNumber || builtBrain.duns_number
    };
  }
  let value = config.read(builtBrain);
  if (target === "noBid" && Array.isArray(value) && !value.length) {
    value = ["No strict dealbreakers identified from current source material"];
  }
  const hasValue = Array.isArray(value)
    ? value.some((item) => String(item || "").trim())
    : String(value || "").trim().length > 0;
  if (!hasValue) {
    throw new Error(`AI could not suggest ${config.label} from the current source material. Add a website, brief, or document with more evidence.`);
  }
  return { ...config, value };
}

function mergeSuggestionIntoBrain(brain, suggestion) {
  const current = brain[suggestion.field];
  if (Array.isArray(suggestion.value)) {
    const combined = [...splitList(Array.isArray(current) ? current.join(",") : current), ...suggestion.value]
      .map((item) => String(item || "").trim())
      .filter(Boolean);
    const seen = new Set();
    return {
      ...brain,
      [suggestion.field]: combined.filter((item) => {
        const key = item.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
    };
  }
  return {
    ...brain,
    [suggestion.field]: suggestion.value
  };
}

function getSelectedSuggestions() {
  const review = getState().ui.brainSuggestionReview;
  if (!review?.suggestions?.length) return [];
  const checked = new Set(
    Array.from(root.querySelectorAll('input[name="brainSuggestion"]:checked'))
      .map((input) => input.value)
  );
  return review.suggestions.filter((suggestion) => checked.has(suggestion.target));
}

function buildSuggestionReview(baseBrain, builtBrain) {
  const guidance = getBrainQualityGuidance(baseBrain);
  const missingItems = guidance.items.filter((item) => item.status !== "complete");
  const suggestions = [];
  missingItems.forEach((item) => {
    try {
      const draft = getSuggestionDraft(item.target, builtBrain);
      suggestions.push({
        target: item.target,
        field: draft.field,
        label: draft.label,
        reason: item.action,
        value: draft.value
      });
    } catch {
      /* Some sections cannot be inferred from the supplied source material. */
    }
  });
  return suggestions;
}

function focusSuggestedField(form, fieldName) {
  const field = form.elements[fieldName];
  if (!field) return;
  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  field.closest(".form-row")?.scrollIntoView({ block: "center", behavior: prefersReducedMotion ? "auto" : "smooth" });
  field.focus({ preventScroll: true });
}

async function buildBrainFromSources(form, { save = false } = {}) {
  const state = getState();
  patchUi({ busy: "brainBuild", error: "", notice: "" });
  try {
    let collected = normalizeBrainForSave(form);
    const upload = await readCompanyDocument(form);
    collected = {
      ...collected,
      sourceDocumentName: upload.documentName || collected.sourceDocumentName || ""
    };
    setState({ brainDraft: collected });
    const documentText = upload.documentText || normalizeSourceNotes(collected.sourceNotes);
    if (!collected.companyName) {
      throw new Error("Add the company name before building the profile.");
    }
    if (!collected.organizationNumber && !collected.dunsNumber && !isCredibleWebsite(collected.websiteUrl) && !documentText) {
      throw new Error("Add an org/registration number, D-U-N-S number, real website, pasted company brief, or uploaded document before building the profile.");
    }
    const built = await requestCompanyBrainBuild({
      workspaceId: state.workspace?.id || "",
      brain: collected,
      documentText,
      documentName: upload.documentName || collected.sourceDocumentName
    });
    const nextBrain = {
      ...collected,
      ...built,
      sourceNotes: normalizeSourceNotes(upload.documentText ? collected.sourceNotes : collected.sourceNotes || built.sourceNotes || ""),
      sourceDocumentName: upload.documentName || built.sourceDocumentName || collected.sourceDocumentName || ""
    };

    if (save && state.workspace && state.user) {
      const saved = await saveCompanyBrain({
        workspaceId: state.workspace.id,
        userId: state.user.id,
        brain: nextBrain
      });
      setState({ brain: saved, brainDraft: null });
      await loadUserContext({ force: true });
      const score = getBrainReadinessScore(saved);
      patchUi({
        notice: isBrainReadyForSearch(saved)
          ? "Company Brain ready. Refresh the TED feed to search with this profile."
          : `Company Brain rebuilt at ${score}%. Add more detail to unlock TED search.`,
        error: ""
      });
      return;
    }

    setOnboardingDraft(nextBrain);
    if (getState().route.name === "brain") setState({ brainDraft: nextBrain });
    const score = getBrainReadinessScore(nextBrain);
    patchUi({
      notice: isBrainReadyForSearch(nextBrain)
        ? "Profile built. Review and save it to unlock TED search."
        : `Profile built at ${score}%. Review the suggested signals and add missing detail before TED search.`,
      error: "",
      onboardingStep: Math.max(getState().ui.onboardingStep, 1)
    });
  } catch (error) {
    patchUi({ error: error.message || "Could not build the Company Brain.", notice: "" });
  } finally {
    patchUi({ busy: "" });
  }
}

async function suggestBrainGaps() {
  const form = root.querySelector('form[data-form="brain"]');
  if (!form) return;
  let collected = null;
  try {
    collected = normalizeBrainForSave(form);
    const upload = await readCompanyDocument(form);
    collected = {
      ...collected,
      sourceDocumentName: upload.documentName || collected.sourceDocumentName || ""
    };
    setState({ brainDraft: collected });
    const documentText = upload.documentText || normalizeSourceNotes(collected.sourceNotes);
    if (!collected.companyName) {
      throw new Error("Add the company name before asking AI to fix missing steps.");
    }
    if (!collected.organizationNumber && !collected.dunsNumber && !isCredibleWebsite(collected.websiteUrl) && !documentText) {
      throw new Error("Add an org/registration number, D-U-N-S number, real website, pasted brief, or uploaded document before asking AI to fix missing steps.");
    }
    patchUi({ busy: "brainSuggestion", error: "", notice: "", brainSuggestionReview: null });
    const built = await requestCompanyBrainBuild({
      workspaceId: getState().workspace?.id || "",
      brain: collected,
      documentText,
      documentName: upload.documentName || collected.sourceDocumentName
    });
    const suggestions = buildSuggestionReview(collected, built);
    if (!suggestions.length) {
      throw new Error("AI could not find useful fixes from the current source material. Add a richer brief or company website.");
    }
    patchUi({
      busy: "",
      brainSuggestionReview: { baseBrain: collected, suggestions },
      notice: "",
      error: ""
    });
  } catch (error) {
    patchUi({ busy: "", error: error.message || "Could not get an AI suggestion.", notice: "" });
    if (collected) setState({ brainDraft: collected });
  }
}

async function applyBrainSuggestions({ save = false } = {}) {
  const state = getState();
  const review = state.ui.brainSuggestionReview;
  if (!review?.suggestions?.length) return;
  const selected = getSelectedSuggestions();
  if (!selected.length) {
    patchUi({ error: "Choose at least one suggestion to apply.", notice: "" });
    return;
  }
  const nextBrain = selected.reduce(mergeSuggestionIntoBrain, review.baseBrain || state.brainDraft || {});
  setState({ brainDraft: nextBrain });
  patchUi({ brainSuggestionReview: null, error: "", notice: save ? "" : "Selected suggestions added. Review the fields, then save the Company Brain." });
  if (!save) {
    const form = root.querySelector('form[data-form="brain"]');
    if (form) focusSuggestedField(form, selected[0].field);
    return;
  }
  if (!state.workspace || !state.user) return;
  patchUi({ busy: "brain", error: "", notice: "" });
  try {
    const saved = await saveCompanyBrain({
      workspaceId: state.workspace.id,
      userId: state.user.id,
      brain: nextBrain
    });
    setState({ brain: saved, brainDraft: null });
    const score = getBrainReadinessScore(saved);
    patchUi({
      notice: isBrainReadyForSearch(saved)
        ? "Selected suggestions saved. TED search is ready."
        : `Selected suggestions saved at ${score}%. Add more detail before TED search.`,
      error: ""
    });
  } catch (error) {
    patchUi({ error: error.message || "Could not save selected suggestions.", notice: "" });
  } finally {
    patchUi({ busy: "" });
  }
}

function isAuthLinkReturn() {
  return new URLSearchParams(window.location.search).get("auth") === "link";
}

function clearAuthLinkReturn() {
  if (!isAuthLinkReturn()) return;
  const cleanUrl = `${window.location.origin}${window.location.pathname}${window.location.hash || ""}`;
  window.history.replaceState({}, document.title, cleanUrl);
}

async function routeAuthenticatedUser({ force = false } = {}) {
  await loadUserContext({ force });
  navigate(getState().workspace ? "/app" : "/app/onboarding");
}

async function loadUserContext({ force = false } = {}) {
  const current = getState();
  if (!current.user || contextLoading) return;
  if (!force && current.workspace && current.ui.dataStatus === "loaded") return;

  contextLoading = true;
  patchUi({ dataStatus: "loading", error: "", notice: "" });
  try {
    const profile = await ensureProfile(current.user);
    const bundle = await loadWorkspaceBundle(current.user.id, current.activeWorkspaceId);
    const activeWorkspaceId = persistActiveWorkspaceId(bundle.workspace?.id || "");
    let opportunityBundle = { opportunities: [], matches: [], tracking: [], researchReports: [] };
    let paymentEvents = [];
    if (bundle.workspace) {
      opportunityBundle = await loadOpportunitiesForWorkspace(bundle.workspace.id);
      try {
        paymentEvents = await loadPaymentEvents(bundle.workspace.id);
      } catch {
        paymentEvents = [];
      }
    }

    setState({
      profile,
      workspace: bundle.workspace,
      workspaces: bundle.workspaces || [],
      activeWorkspaceId,
      members: bundle.members,
      brain: bundle.brain,
      opportunities: opportunityBundle.opportunities,
      matches: opportunityBundle.matches,
      tracking: opportunityBundle.tracking,
      researchReports: opportunityBundle.researchReports,
      paymentEvents
    });

    patchUi({
      dataStatus: "loaded",
      notice: opportunityBundle.source === "error" ? opportunityBundle.warning : "",
      error: ""
    });
  } catch (error) {
    patchUi({ dataStatus: "error", error: error.message || "Could not load your tender workspace." });
  } finally {
    contextLoading = false;
  }
}

function render() {
  const state = getState();
  let html = "";

  if (state.route.name === "landing") html = renderLanding(state);
  if (state.route.name === "pricing") html = renderPricing(state);
  if (state.route.name === "auth") html = renderAuth(state);
  if (["privacy", "terms", "cookies"].includes(state.route.name)) html = renderLegal(state.route.name, state);

  if (isProtectedRoute(state.route)) {
    let content = "";
    if (state.route.name === "dashboard") content = renderDashboard(state);
    if (state.route.name === "opportunityDetail") content = renderOpportunityDetail(state);
    if (["brain", "brainTenderProfile"].includes(state.route.name)) content = renderCompanyBrain(state);
    if (state.route.name === "tracking") content = renderTracking(state);
    if (state.route.name === "account") content = renderBilling(state);
    if (state.route.name === "development") content = renderDevelopment(state);
    if (state.route.name === "onboarding") content = renderOnboarding(state);
    html = renderShell(state, content);
  }

  const blockingLoader = renderBlockingLoader(state.ui.busy);
  root.innerHTML = `${html}${blockingLoader}`;
  document.body.classList.toggle("no-scroll", Boolean(state.ui.mobileNavOpen || blockingLoader));
  afterRender(root);
}

async function handleRoute(route) {
  const current = getState();
  patchUi({ mobileNavOpen: false, error: "", notice: "", brainSuggestionReview: null });

  if (isProtectedRoute(route) && !current.session) {
    navigate("/auth");
    return;
  }

  if (route.name === "landing" && current.session) {
    await loadUserContext();
    navigate(getState().workspace ? "/app" : "/app/onboarding");
    return;
  }

  if (route.name === "auth" && current.session && current.ui.authMode !== "updatePassword") {
    await loadUserContext();
    navigate(getState().workspace ? "/app" : "/app/onboarding");
    return;
  }

  setState({ route });

  if (isProtectedRoute(route)) {
    await loadUserContext();
    const updated = getState();
    if (!updated.workspace && route.name !== "onboarding") {
      navigate("/app/onboarding");
    }
  }
}

async function handleAuthSubmit(form) {
  const data = new FormData(form);
  const mode = data.get("mode");
  patchUi({ busy: "auth", error: "", notice: "" });
  try {
    const payload = {
      email: String(data.get("email") || "").trim(),
      password: String(data.get("password") || ""),
      fullName: String(data.get("fullName") || "").trim(),
      companyName: String(data.get("companyName") || "").trim()
    };

    if (mode === "forgot") {
      if (!payload.email) throw new Error("Enter your email to request a reset link.");
      await sendPasswordReset(payload.email);
      patchUi({ notice: "Password reset link sent. Check your email.", error: "", authMode: "signin" });
      return;
    }

    if (mode === "link") {
      if (!payload.email) throw new Error("Enter your email to request a sign-in link.");
      await sendSignInLink(payload.email);
      patchUi({ notice: "Sign-in link sent. Check your email and open the link on this device.", error: "" });
      return;
    }

    if (mode === "updatePassword") {
      if (!payload.password || payload.password.length < 8) throw new Error("Use at least 8 characters for the new password.");
      await updatePassword(payload.password);
      patchUi({ notice: "Password updated. Continue to your dashboard.", error: "", authMode: "signin" });
      await loadUserContext({ force: true });
      navigate(getState().workspace ? "/app" : "/app/onboarding");
      return;
    }

    if (mode === "signup" && payload.password.length < 8) {
      throw new Error("Use at least 8 characters for a new account password.");
    }

    if (mode === "signin" && payload.password.length < 6) {
      throw new Error("Use at least 6 characters to sign in.");
    }

    const result = mode === "signin"
      ? await signInWithPassword(payload)
      : await signUpWithPassword(payload);

    const session = result.session || (await getCurrentSession());
    if (!session) {
      patchUi({ busy: "", notice: "Check your email to finish secure sign-in.", error: "" });
      return;
    }
    setState({ session, user: session.user });
    await loadUserContext({ force: true });
    navigate(getState().workspace ? "/app" : "/app/onboarding");
  } catch (error) {
    patchUi({ error: error.message, notice: "" });
  } finally {
    patchUi({ busy: "" });
  }
}

async function handleOnboardingSubmit(form) {
  const state = getState();
  patchUi({ busy: "onboarding", error: "", notice: "" });
  try {
    const brain = { ...state.onboardingDraft, ...collectBrainFields(form) };
    if (!brain.companyName) throw new Error("Add your company name before opening the dashboard.");
    await completeOnboarding({ userId: state.user.id, workspace: state.workspace, brain });
    clearOnboardingDraft();
    setState({ brainDraft: null });
    await loadUserContext({ force: true });
    navigate("/app");
  } catch (error) {
    patchUi({ error: error.message || "Could not save onboarding." });
  } finally {
    patchUi({ busy: "" });
  }
}

async function handleBrainSubmit(form) {
  const state = getState();
  if (!state.workspace || !state.user) return;
  patchUi({ busy: "brain", error: "", notice: "" });
  try {
    const brain = await saveCompanyBrain({
      workspaceId: state.workspace.id,
      userId: state.user.id,
      brain: normalizeBrainForSave(form)
    });
    setState({ brain, brainDraft: null });
    const score = getBrainReadinessScore(brain);
    patchUi({
      notice: isBrainReadyForSearch(brain)
        ? "Company Brain saved. Refresh the TED feed to search with the updated profile."
        : `Company Brain saved at ${score}%. Reach ${PROFILE_READY_THRESHOLD}% before searching TED.`,
      error: ""
    });
  } catch (error) {
    patchUi({ error: error.message || "Could not save Company Brain." });
  } finally {
    patchUi({ busy: "" });
  }
}

async function setOpportunityStatus(id, status) {
  const state = getState();
  if (!state.workspace || !state.user) return;
  patchUi({ busy: "tracking", error: "", notice: "" });
  try {
    const record = await updatePipelineStatus({
      workspaceId: state.workspace.id,
      opportunityId: id,
      status,
      userId: state.user.id
    });
    mergeTrackingRecord(record);
    patchUi({ notice: "Opportunity status updated." });
  } catch (error) {
    patchUi({ error: error.message || "Could not update the tender status." });
  } finally {
    patchUi({ busy: "" });
  }
}

async function refreshResearch(id) {
  const state = getState();
  const opportunity = getSelectedOpportunity(id);
  if (!state.workspace || !state.user || !opportunity) return;
  patchUi({ busy: "research", error: "", notice: "" });
  try {
    const reportDraft = await requestOpportunityResearch({
      workspaceId: state.workspace.id,
      opportunity,
      brain: state.brain
    });
    const report = await saveResearchReport(reportDraft, state.user.id);
    addResearchReport(report);
    patchUi({ notice: "Assessment refreshed." });
  } catch (error) {
    patchUi({ error: error.message || "Assessment could not be refreshed." });
  } finally {
    patchUi({ busy: "" });
  }
}

async function refreshTendersFromTed() {
  const state = getState();
  if (!state.workspace || !state.user) return;
  if (!isBrainReadyForSearch(state.brain)) {
    const score = getBrainReadinessScore(state.brain);
    patchUi({
      error: `Company Brain is ${score}%. Reach ${PROFILE_READY_THRESHOLD}% before searching TED.`,
      notice: ""
    });
    return;
  }
  patchUi({ busy: "tenderRefresh", error: "", notice: "" });
  try {
    const result = await refreshTenderFeed({
      workspaceId: state.workspace.id,
      brain: state.brain || state.onboardingDraft || {}
    });
    setState({ tedDiagnostics: result.diagnostics || null });
    await loadUserContext({ force: true });
    patchUi({
      notice: result.refreshed
        ? `${result.refreshed} TED opportunities refreshed from your Company Brain.`
        : "No new TED opportunities matched the current Company Brain.",
      error: ""
    });
  } catch (error) {
    if (error.diagnostics) setState({ tedDiagnostics: error.diagnostics });
    patchUi({ error: error.message || "Could not refresh TED opportunities.", notice: "" });
  } finally {
    patchUi({ busy: "" });
  }
}

async function runTedDiagnostics(searchMode = "standard") {
  const state = getState();
  if (!state.workspace || !state.user) {
    patchUi({ error: "Open or select a company before running the TED API test.", notice: "" });
    return;
  }
  const queryOptions = searchMode === "minimal"
    ? { textTerms: false, buyerCountry: false, deadline: true }
    : state.tedQueryOptions;
  patchUi({ busy: "tedDiagnostics", error: "", notice: "" });
  try {
    const result = await refreshTenderFeed({
      workspaceId: state.workspace.id,
      brain: state.brain || {},
      diagnosticsOnly: true,
      searchMode,
      queryOptions
    });
    setState({ tedDiagnostics: result.diagnostics || null });
    patchUi({
      notice: result.totalNoticeCount
        ? `${searchMode === "minimal" ? "Minimal TED test" : "TED diagnostics"} found ${result.totalNoticeCount} notice${result.totalNoticeCount === 1 ? "" : "s"}.`
        : `${searchMode === "minimal" ? "Minimal TED test" : "TED diagnostics"} completed. The query returned no notices.`,
      error: ""
    });
  } catch (error) {
    if (error.diagnostics) {
      setState({ tedDiagnostics: error.diagnostics });
    } else {
      const preview = buildTedDiagnosticsPreview(state.brain || {}, { searchMode, queryOptions });
      setState({
        tedDiagnostics: {
          diagnosticsOnly: true,
          searchMode,
          query: preview.query,
          request: { body: preview.requestBody },
          response: {
            status: "failed",
            noticeCount: 0,
            totalNoticeCount: 0,
            sampleNotices: []
          },
          error: error.message || "Could not run TED diagnostics."
        }
      });
    }
    patchUi({ error: error.message || "Could not run TED diagnostics.", notice: "" });
  } finally {
    patchUi({ busy: "" });
  }
}

async function runCompanySearchDiagnostics() {
  const input = getCompanySearchTestInput();
  if (!input.companyName && !input.organizationNumber && !input.dunsNumber && !input.websiteUrl) {
    patchUi({ error: "Add a company name, org number, D-U-N-S number, or website before running the company web search test.", notice: "" });
    return;
  }

  patchUi({ busy: "companySearch", error: "", notice: "" });
  setState({ companySearchDiagnostics: null });
  try {
    const result = await requestCompanySearchTest(input);
    setState({ companySearchDiagnostics: result });
    patchUi({
      notice: result.error
        ? "Company web search returned a fallback result. Inspect the diagnostic output below."
        : `Company web search parsed ${result.matchedCompanyName || input.companyName || "the company"}.`,
      error: result.error ? result.message || "Company web search returned a fallback result." : ""
    });
  } catch (error) {
    patchUi({ error: error.message || "Could not run the company web search test.", notice: "" });
  } finally {
    patchUi({ busy: "" });
  }
}

async function handleCheckout(plan) {
  let state = getState();
  if (!state.session || !state.user) {
    patchUi({ authMode: "signup", notice: "Create an account before choosing a plan.", error: "" });
    navigate("/auth");
    return;
  }
  if (!state.workspace) {
    await loadUserContext({ force: true });
    state = getState();
  }
  if (!state.workspace) {
    patchUi({ error: "Set up a company before choosing a plan.", notice: "" });
    navigate("/app/onboarding");
    return;
  }

  patchUi({ busy: "checkout", error: "", notice: "" });
  try {
    await startCheckout({
      plan,
      email: state.user?.email || state.profile?.email || "",
      workspaceId: state.workspace?.id || "",
      returnPath: state.route.path.startsWith("/app") ? "/app/account" : "/pricing"
    });
  } catch (error) {
    patchUi({ error: error.message || "Checkout is not ready yet.", notice: "" });
  } finally {
    patchUi({ busy: "" });
  }
}

async function handleBillingPortal() {
  const state = getState();
  if (!state.workspace) return;
  patchUi({ busy: "billingPortal", error: "", notice: "" });
  try {
    await openBillingPortal({ workspaceId: state.workspace.id });
  } catch (error) {
    patchUi({ error: error.message || "Billing management is not ready yet.", notice: "" });
  } finally {
    patchUi({ busy: "" });
  }
}

function hasGrowthCompanyAccess(state) {
  return state.workspace?.plan === "growth" || (state.workspaces || []).some((workspace) => workspace.plan === "growth");
}

async function handleCompanySubmit(form) {
  const state = getState();
  const data = new FormData(form);
  const companyName = String(data.get("companyName") || "").trim();
  const companyCount = state.workspaces?.length || (state.workspace ? 1 : 0);
  if (!companyName) {
    patchUi({ error: "Add a company name first.", notice: "" });
    return;
  }
  if (!hasGrowthCompanyAccess(state) && companyCount >= 1) {
    patchUi({ error: "Growth is required to add multiple companies.", notice: "" });
    return;
  }

  patchUi({ busy: "companyAdd", error: "", notice: "" });
  try {
    const workspaceId = await createWorkspaceForUser({
      workspaceName: companyName,
      companyName
    });
    setActiveWorkspaceId(workspaceId);
    clearOnboardingDraft();
    setState({
      brainDraft: null,
      opportunities: [],
      matches: [],
      tracking: [],
      researchReports: [],
      tedDiagnostics: null,
      companySearchDiagnostics: null,
      paymentEvents: []
    });
    await loadUserContext({ force: true });
    patchUi({ notice: "Company added. Build the Company Brain before searching TED.", error: "" });
    navigate("/app/brain");
  } catch (error) {
    patchUi({ error: error.message || "Could not add the company.", notice: "" });
  } finally {
    patchUi({ busy: "" });
  }
}

async function handleSwitchCompany(workspaceId) {
  const state = getState();
  if (!workspaceId || workspaceId === state.workspace?.id) return;
  const target = (state.workspaces || []).find((workspace) => workspace.id === workspaceId);
  patchUi({ busy: "companySwitch", error: "", notice: "" });
  try {
    setActiveWorkspaceId(workspaceId);
    clearOnboardingDraft();
    setState({
      brainDraft: null,
      opportunities: [],
      matches: [],
      tracking: [],
      researchReports: [],
      tedDiagnostics: null,
      companySearchDiagnostics: null,
      paymentEvents: []
    });
    await loadUserContext({ force: true });
    const switchedName = getState().brain?.company_name || getState().workspace?.name || target?.name || "company";
    patchUi({ notice: `Switched to ${switchedName}.`, error: "" });
  } catch (error) {
    patchUi({ error: error.message || "Could not switch company.", notice: "" });
  } finally {
    patchUi({ busy: "" });
  }
}

async function handleDeleteCompany() {
  const state = getState();
  if (!state.workspace) return;
  const companyName = state.brain?.company_name || state.workspace?.name || "this company";
  const confirmed = window.confirm(`Delete ${companyName} and all matched tenders for this workspace? This cannot be undone.`);
  if (!confirmed) return;
  patchUi({ busy: "deleteCompany", error: "", notice: "" });
  try {
    await deleteWorkspaceOwned(state.workspace.id);
    clearOnboardingDraft();
    setActiveWorkspaceId("");
    await loadUserContext({ force: true });
    const next = getState();
    if (next.workspace) {
      patchUi({ notice: `Company deleted. Switched to ${next.workspace.name || "another company"}.`, error: "" });
      navigate("/app/account");
      return;
    }
    setState({
      workspace: null,
      workspaces: [],
      activeWorkspaceId: "",
      members: [],
      brain: null,
      brainDraft: null,
      opportunities: [],
      matches: [],
      tracking: [],
      researchReports: [],
      tedDiagnostics: null,
      companySearchDiagnostics: null,
      paymentEvents: []
    });
    patchUi({ notice: "Company deleted. Start a new company setup when you are ready.", error: "" });
    navigate("/app/onboarding");
  } catch (error) {
    patchUi({ error: error.message || "Could not delete this company.", notice: "" });
  } finally {
    patchUi({ busy: "" });
  }
}

function handleClick(event) {
  const closeMobileNav = event.target.closest("[data-close-mobile-nav]");
  if (closeMobileNav) {
    patchUi({ mobileNavOpen: false });
  }

  const target = event.target.closest("[data-action], [data-route]");
  if (!target) return;

  if (target.dataset.route) {
    event.preventDefault();
    navigate(target.dataset.route);
    return;
  }

  const action = target.dataset.action;
  if (action) event.preventDefault();

  if (action === "auth-mode") {
    patchUi({ authMode: target.dataset.mode || "signup", error: "", notice: "" });
  }
  if (action === "toggle-mobile-nav") {
    patchUi({ mobileNavOpen: !getState().ui.mobileNavOpen });
  }
  if (action === "sign-out") {
    signOut().finally(() => {
      setActiveWorkspaceId("");
      setState({ session: null, user: null, profile: null, workspace: null, workspaces: [], members: [], activeWorkspaceId: "", brain: null, brainDraft: null, opportunities: [], matches: [], tracking: [], researchReports: [], tedDiagnostics: null, companySearchDiagnostics: null, paymentEvents: [] });
      navigate("/");
    });
  }
  if (action === "open-opportunity") {
    navigate(`/app/opportunities/${target.dataset.id}`);
  }
  if (action === "set-status") {
    setOpportunityStatus(target.dataset.id, target.dataset.status);
  }
  if (action === "refresh-research") {
    refreshResearch(target.dataset.id);
  }
  if (action === "reload-data") {
    loadUserContext({ force: true });
  }
  if (action === "refresh-tenders") {
    refreshTendersFromTed();
  }
  if (action === "run-ted-diagnostics") {
    runTedDiagnostics("standard");
  }
  if (action === "run-ted-minimal-diagnostics") {
    runTedDiagnostics("minimal");
  }
  if (action === "run-company-search-test") {
    runCompanySearchDiagnostics();
  }
  if (action === "start-checkout") {
    handleCheckout(target.dataset.plan);
  }
  if (action === "open-billing-management") {
    handleBillingPortal();
  }
  if (action === "delete-company") {
    handleDeleteCompany();
  }
  if (action === "switch-company") {
    handleSwitchCompany(target.dataset.workspaceId);
  }
  if (action === "build-brain" || action === "build-brain-draft") {
    const form = target.closest("form");
    if (form) buildBrainFromSources(form, { save: action === "build-brain" });
  }
  if (action === "suggest-brain-gaps") {
    suggestBrainGaps();
  }
  if (action === "close-brain-suggestions") {
    patchUi({ brainSuggestionReview: null, error: "" });
  }
  if (action === "apply-brain-suggestions") {
    applyBrainSuggestions();
  }
  if (action === "save-brain-suggestions") {
    applyBrainSuggestions({ save: true });
  }
  if (action === "onboarding-next") {
    const form = target.closest("form");
    if (form) setOnboardingDraft(collectBrainFields(form));
    patchUi({ onboardingStep: Math.min(2, getState().ui.onboardingStep + 1), error: "" });
  }
  if (action === "onboarding-prev") {
    const form = target.closest("form");
    if (form) setOnboardingDraft(collectBrainFields(form));
    patchUi({ onboardingStep: Math.max(0, getState().ui.onboardingStep - 1), error: "" });
  }
}

function handleKeydown(event) {
  if (event.key === "Escape" && getState().ui.mobileNavOpen) {
    patchUi({ mobileNavOpen: false });
  }
}

function handleSubmit(event) {
  const form = event.target.closest("form[data-form]");
  if (!form) return;
  event.preventDefault();

  if (form.dataset.form === "auth") handleAuthSubmit(form);
  if (form.dataset.form === "onboarding") handleOnboardingSubmit(form);
  if (form.dataset.form === "brain") handleBrainSubmit(form);
  if (form.dataset.form === "company") handleCompanySubmit(form);
  if (form.dataset.form === "company-search-test") runCompanySearchDiagnostics();
  if (form.dataset.form === "filters") {
    const data = new FormData(form);
    setFilters(Object.fromEntries(data.entries()));
  }
}

function handleChange(event) {
  const companySwitcher = event.target.closest("[data-company-switcher]");
  if (companySwitcher) {
    handleSwitchCompany(companySwitcher.value);
    return;
  }

  const tedOption = event.target.closest("[data-ted-query-option]");
  if (tedOption) {
    setTedQueryOptions({ [tedOption.dataset.tedQueryOption]: Boolean(tedOption.checked) });
    return;
  }

  const input = event.target.closest("[data-filter]");
  if (!input) return;
  setFilters({ [input.dataset.filter]: input.value });
}

async function bootstrap() {
  root.addEventListener("click", handleClick);
  root.addEventListener("submit", handleSubmit);
  root.addEventListener("change", handleChange);
  document.addEventListener("keydown", handleKeydown);
  subscribe(render);

  try {
    const session = await getCurrentSession();
    setState({ session, user: session?.user || null });
  } catch {
    patchUi({ error: "" });
  }

  try {
    authListener = onAuthStateChange(async (event, session) => {
      setState({ session, user: session?.user || null });
      if (event === "PASSWORD_RECOVERY") {
        patchUi({ authMode: "updatePassword", error: "", notice: "" });
        navigate("/auth");
        return;
      }
      if (session?.user) {
        await loadUserContext({ force: true });
        if (event === "SIGNED_IN" && (getState().route.name === "auth" || isAuthLinkReturn())) {
          clearAuthLinkReturn();
          navigate(getState().workspace ? "/app" : "/app/onboarding");
        }
      }
    });
  } catch {
    authListener = null;
  }

  routeUnsubscribe = initRouter((route) => {
    handleRoute(route);
  });

  if (getState().session && isAuthLinkReturn()) {
    clearAuthLinkReturn();
    await routeAuthenticatedUser({ force: true });
  }
}

window.addEventListener("beforeunload", () => {
  if (routeUnsubscribe) routeUnsubscribe();
  document.removeEventListener("keydown", handleKeydown);
  const authHandle = authListener?.data?.["sub" + "scription"];
  if (authHandle) authHandle.unsubscribe();
});

bootstrap();
