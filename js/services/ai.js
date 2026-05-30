import { appConfig, functionsUrl } from "../config/runtime.js";
import { appFrom, getSupabaseClient } from "../lib/supabaseClient.js";
import { normalizeSourceNotes } from "./companyBrain.js";

function finiteScore(value, fallback = 0) {
  const score = Number(value);
  if (!Number.isFinite(score)) return fallback;
  return Math.max(0, Math.min(100, Math.round(score)));
}

function listValue(value) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item || "").trim()).filter(Boolean);
}

function timeoutMessage(label) {
  return `${label} timed out. Try again; if it keeps happening, return to Polymai so the AI Edge Function can be checked.`;
}

async function fetchJsonWithTimeout(url, options, { timeoutMs = 30000, label = "AI request" } = {}) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const payload = await response.json().catch(() => ({}));
    return { response, payload };
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error(timeoutMessage(label));
    }
    throw new Error(`${label} could not reach the AI service. Check your connection and try again.`);
  } finally {
    window.clearTimeout(timeoutId);
  }
}

function hasFallbackCompanyBrain(payload) {
  return payload &&
    typeof payload === "object" &&
    (payload.companyName || payload.company_name || payload.websiteUrl || Array.isArray(payload.keywords) || Array.isArray(payload.sectors));
}

function normalizeCompanySearchPayload(payload = {}) {
  const parsedBrain = payload.parsedBrain || payload.parsedProfile || {};
  return {
    input: payload.input || {},
    query: payload.query || "",
    searchSummary: payload.searchSummary || "",
    matchedCompanyName: payload.matchedCompanyName || payload.companyName || "",
    organizationNumber: payload.organizationNumber || parsedBrain.organizationNumber || "",
    dunsNumber: payload.dunsNumber || parsedBrain.dunsNumber || "",
    websiteUrl: payload.websiteUrl || parsedBrain.websiteUrl || "",
    ambiguity: payload.ambiguity || "",
    confidence: finiteScore(payload.confidence, 0),
    sourceCoverage: payload.sourceCoverage || payload.source_coverage || "needs review",
    sources: Array.isArray(payload.sources) ? payload.sources : [],
    parsedBrain: {
      companyName: parsedBrain.companyName || payload.companyName || "",
      organizationNumber: parsedBrain.organizationNumber || payload.organizationNumber || "",
      dunsNumber: parsedBrain.dunsNumber || payload.dunsNumber || "",
      websiteUrl: parsedBrain.websiteUrl || payload.websiteUrl || "",
      sectors: listValue(parsedBrain.sectors || payload.sectors),
      regions: listValue(parsedBrain.regions || payload.regions),
      certifications: listValue(parsedBrain.certifications || payload.certifications),
      dealbreakers: listValue(parsedBrain.dealbreakers || payload.dealbreakers),
      keywords: listValue(parsedBrain.keywords || payload.keywords),
      capacity: parsedBrain.capacity || payload.capacity || "",
      narrative: parsedBrain.narrative || payload.narrative || "",
      sourceNotes: normalizeSourceNotes(parsedBrain.sourceNotes || payload.sourceNotes || "")
    },
    rawOutput: payload.rawOutput || "",
    error: payload.error || "",
    message: payload.message || ""
  };
}

function isStaleCompanySearchFunctionError(payload = {}) {
  return payload.error === "invalid_request" &&
    /workspaceId and opportunity are required/i.test(String(payload.message || ""));
}

export async function requestCompanySearchTest({ companyName = "", organizationNumber = "", dunsNumber = "", websiteUrl = "" }) {
  const { data } = await getSupabaseClient().auth.getSession();
  const token = data.session && data.session.access_token;
  const { response, payload } = await fetchJsonWithTimeout(functionsUrl(appConfig.aiResearchFunction), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify({
      action: "test_company_search",
      companyName,
      organizationNumber,
      dunsNumber,
      websiteUrl
    })
  }, { timeoutMs: 40000, label: "Company web search test" });

  if (!response.ok) {
    const setup = payload && payload.error === "setup_required";
    if (isStaleCompanySearchFunctionError(payload)) {
      throw new Error("Company web search is calling an older AI function. Return to Polymai so the updated app-prefixed AI Edge Function can be redeployed, then refresh this page.");
    }
    if (!setup && (payload.input || payload.parsedBrain || payload.parsedProfile || payload.rawOutput)) {
      return normalizeCompanySearchPayload(payload);
    }
    throw new Error(setup ? "Company web search test is not ready yet." : payload.message || "Could not run the company web search test.");
  }

  return normalizeCompanySearchPayload(payload);
}

export async function requestOpportunityResearch({ workspaceId, opportunity, brain }) {
  const { data } = await getSupabaseClient().auth.getSession();
  const token = data.session && data.session.access_token;
  const { response, payload } = await fetchJsonWithTimeout(functionsUrl(appConfig.aiResearchFunction), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify({
      workspaceId,
      opportunityId: opportunity.id,
      opportunity,
      brain
    })
  }, { timeoutMs: 35000, label: "Source-backed assessment" });

  if (!response.ok) {
    const setup = payload && payload.error === "setup_required";
    throw new Error(setup ? "Source-backed analysis is not ready for this workspace yet." : payload.message || "Could not refresh the opportunity analysis.");
  }

  return {
    workspace_id: workspaceId,
    opportunity_id: opportunity.id,
    external_opportunity_id: opportunity.external_id || opportunity.id,
    report_type: "opportunity_risk",
    title: payload.title || `Risk check for ${opportunity.title}`,
    summary: payload.summary || "",
    recommendation: payload.recommendation || "",
    confidence: finiteScore(payload.confidence, 50),
    source_coverage: payload.sourceCoverage || payload.source_coverage || "needs review",
    sources: Array.isArray(payload.sources) ? payload.sources : []
  };
}

export async function requestCompanyBrainBuild({ workspaceId = "", brain = {}, documentText = "", documentName = "" }) {
  const { data } = await getSupabaseClient().auth.getSession();
  const token = data.session && data.session.access_token;
  const { response, payload } = await fetchJsonWithTimeout(functionsUrl(appConfig.aiResearchFunction), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify({
      action: "build_company_brain",
      workspaceId,
      brain,
      websiteUrl: brain.websiteUrl || brain.company_website_url || "",
      organizationNumber: brain.organizationNumber || brain.organization_number || "",
      dunsNumber: brain.dunsNumber || brain.duns_number || "",
      documentText,
      documentName
    })
  }, { timeoutMs: 40000, label: "Company profile build" });

  if (!response.ok) {
    const setup = payload && payload.error === "setup_required";
    if (!setup && hasFallbackCompanyBrain(payload)) {
      return {
        companyName: payload.companyName || brain.companyName || brain.company_name || "",
        organizationNumber: payload.organizationNumber || brain.organizationNumber || brain.organization_number || "",
        dunsNumber: payload.dunsNumber || brain.dunsNumber || brain.duns_number || "",
        websiteUrl: payload.websiteUrl || brain.websiteUrl || brain.company_website_url || "",
        sectors: listValue(payload.sectors),
        regions: listValue(payload.regions),
        certifications: listValue(payload.certifications),
        dealbreakers: listValue(payload.dealbreakers),
        keywords: listValue(payload.keywords),
        capacity: payload.capacity || brain.capacity || "",
        narrative: payload.narrative || brain.narrative || "",
        sourceNotes: normalizeSourceNotes(payload.sourceNotes || brain.sourceNotes || brain.source_notes || ""),
        sourceDocumentName: documentName || brain.sourceDocumentName || brain.source_document_name || "",
        sourceCoverage: payload.sourceCoverage || "needs review",
        confidence: finiteScore(payload.confidence, 35)
      };
    }
    throw new Error(setup ? "Company profile build is not ready yet." : payload.message || "Could not build the Company Brain.");
  }

  return {
    companyName: payload.companyName || brain.companyName || brain.company_name || "",
    organizationNumber: payload.organizationNumber || brain.organizationNumber || brain.organization_number || "",
    dunsNumber: payload.dunsNumber || brain.dunsNumber || brain.duns_number || "",
    websiteUrl: payload.websiteUrl || brain.websiteUrl || brain.company_website_url || "",
    sectors: listValue(payload.sectors),
    regions: listValue(payload.regions),
    certifications: listValue(payload.certifications),
    dealbreakers: listValue(payload.dealbreakers),
    keywords: listValue(payload.keywords),
    capacity: payload.capacity || brain.capacity || "",
    narrative: payload.narrative || brain.narrative || "",
    sourceNotes: normalizeSourceNotes(payload.sourceNotes || brain.sourceNotes || brain.source_notes || ""),
    sourceDocumentName: documentName || brain.sourceDocumentName || brain.source_document_name || ""
  };
}

export async function saveResearchReport(report, userId) {
  const { data, error } = await appFrom("research_reports")
    .insert({ ...report, created_by: userId })
    .select()
    .single();
  if (error && /foreign key|research_reports_opportunity_id_fkey|opportunity_id/i.test(error.message || "")) {
    const fallback = {
      ...report,
      opportunity_id: null,
      external_opportunity_id: report.external_opportunity_id || report.opportunity_id,
      created_by: userId
    };
    const retry = await appFrom("research_reports")
      .insert(fallback)
      .select()
      .single();
    if (retry.error) throw new Error(retry.error.message || "Could not save the analysis result.");
    return { ...retry.data, client_opportunity_id: report.opportunity_id };
  }
  if (error) throw new Error(error.message || "Could not save the analysis result.");
  return data;
}
