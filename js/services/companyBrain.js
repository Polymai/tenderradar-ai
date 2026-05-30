import { appConfig, functionsUrl } from "../config/runtime.js";
import { getCurrentSession } from "../lib/supabaseClient.js";
import { createWorkspaceForUser } from "./workspaces.js";

export const PROFILE_READY_THRESHOLD = 80;
const LOW_VALUE_SOURCE_NOTE_PATTERNS = [
  /all fields derived solely/i,
  /not externally verified/i,
  /no company website or supporting documents/i,
  /review the source material/i,
  /setup required/i
];

function clampScore(value) {
  const score = Number(value);
  if (!Number.isFinite(score)) return 0;
  return Math.max(0, Math.min(100, Math.round(score)));
}

function hasText(value) {
  return String(value || "").trim().length > 0;
}

function textValue(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function listItems(value) {
  return Array.isArray(value)
    ? value.map(textValue).filter(Boolean)
    : textValue(value).split(",").map(textValue).filter(Boolean);
}

function hasList(value) {
  return listItems(value).length > 0;
}

function wordCount(value) {
  return textValue(value).split(/\s+/).filter(Boolean).length;
}

function organizationNumberValue(brain) {
  return textValue(brain?.organizationNumber || brain?.organization_number || brain?.registrationNumber || brain?.registration_number);
}

function dunsNumberValue(brain) {
  return textValue(brain?.dunsNumber || brain?.duns_number);
}

export function normalizeSourceNotes(value) {
  const notes = textValue(value);
  if (!notes) return "";
  if (LOW_VALUE_SOURCE_NOTE_PATTERNS.some((pattern) => pattern.test(notes))) return "";
  return notes;
}

export function isCredibleWebsite(value) {
  const raw = textValue(value);
  if (!raw) return false;
  try {
    const url = new URL(raw);
    const host = url.hostname.replace(/^www\./, "").toLowerCase();
    return /^https?:$/.test(url.protocol) &&
      host.includes(".") &&
      !["example.com", "example.org", "example.net", "localhost"].includes(host);
  } catch {
    return false;
  }
}

export function isUsefulSourceNotes(value) {
  const notes = normalizeSourceNotes(value);
  return notes.length >= 140 || wordCount(notes) >= 22;
}

function listScore(value, { perItem, max, minLength = 2 }) {
  const useful = listItems(value).filter((item) => item.length >= minLength).length;
  return Math.min(max, useful * perItem);
}

function textDepthScore(value, tiers) {
  const words = wordCount(value);
  for (const [minimumWords, score] of tiers) {
    if (words >= minimumWords) return score;
  }
  return 0;
}

function withTimeout(operation, message, ms = 15000) {
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = globalThis.setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([
    Promise.resolve(operation).finally(() => globalThis.clearTimeout(timeoutId)),
    timeout
  ]);
}

function shouldReportSetupError(error) {
  return error?.status === 404 || error?.status === 503 || error?.code === "setup_required";
}

async function saveCompanyBrainViaFunction(payload) {
  const session = await getCurrentSession();
  if (!session?.access_token) {
    throw new Error("Sign in before saving Company Brain.");
  }

  const response = await withTimeout(
    fetch(functionsUrl(appConfig.companyBrainSaveFunction), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`
      },
      body: JSON.stringify({
        workspaceId: payload.workspace_id,
        brain: payload
      })
    }),
    "Saving Company Brain timed out. Try again; if this keeps happening, return to Polymai so the save endpoint can be checked.",
    20000
  );

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.message || "Could not save your Company Brain.");
    error.status = response.status;
    error.code = body.error || "";
    throw error;
  }

  if (!body.brain) {
    throw new Error("Company Brain save finished without returning the saved profile.");
  }
  return body.brain;
}

export function calculateReadinessScore(brain) {
  if (!brain) return 0;
  const website = brain.websiteUrl || brain.company_website_url;
  const sourceNotes = brain.sourceNotes || brain.source_notes;
  const sourceDocumentName = brain.sourceDocumentName || brain.source_document_name;
  const organizationNumber = organizationNumberValue(brain);
  const dunsNumber = dunsNumberValue(brain);
  const sectors = listItems(brain.sectors);
  const keywords = listItems(brain.keywords);
  const regions = listItems(brain.regions);
  const certifications = listItems(brain.certifications);
  const dealbreakers = listItems(brain.dealbreakers);
  const hasCompanyName = hasText(brain.companyName || brain.company_name);
  const hasWebsite = isCredibleWebsite(website);
  const hasEvidence = hasWebsite || isUsefulSourceNotes(sourceNotes) || hasText(sourceDocumentName);
  const hasIdentifier = hasText(organizationNumber) || hasText(dunsNumber) || hasEvidence;
  const hasSearchTerms = keywords.length >= 3 || sectors.length >= 1;
  const hasRegions = regions.length >= 1;

  let score = 0;
  if (hasCompanyName) score += 20;
  if (hasText(organizationNumber) || hasText(dunsNumber)) score += 20;
  if (hasWebsite) score += 10;
  if (isUsefulSourceNotes(sourceNotes) || hasText(sourceDocumentName)) score += 10;
  score += listScore(sectors, { perItem: 8, max: 16, minLength: 3 });
  score += listScore(keywords, { perItem: 7, max: 28, minLength: 3 });
  score += listScore(regions, { perItem: 12, max: 16, minLength: 2 });
  score += listScore(dealbreakers, { perItem: 5, max: 5, minLength: 3 });
  score += listScore(certifications, { perItem: 4, max: 5, minLength: 3 });

  if (!hasCompanyName) score = Math.min(score, 40);
  if (!hasIdentifier) score = Math.min(score, 64);
  if (!hasSearchTerms) score = Math.min(score, 72);
  if (!hasRegions) score = Math.min(score, 78);
  if (!hasEvidence) score = Math.min(score, 90);
  return clampScore(score);
}

export function getBrainReadinessScore(brain) {
  return calculateReadinessScore(brain);
}

export function isBrainReadyForSearch(brain) {
  return getBrainReadinessScore(brain) >= PROFILE_READY_THRESHOLD;
}

export function getBrainMissingSignals(brain) {
  const missing = [];
  if (!hasText(brain?.companyName || brain?.company_name)) missing.push("company name");
  if (!organizationNumberValue(brain) && !dunsNumberValue(brain) && !isCredibleWebsite(brain?.websiteUrl || brain?.company_website_url) && !isUsefulSourceNotes(brain?.sourceNotes || brain?.source_notes) && !hasText(brain?.sourceDocumentName || brain?.source_document_name)) {
    missing.push("org number, D-U-N-S, website, or company brief");
  }
  if (listItems(brain?.keywords).length < 3 && listItems(brain?.sectors).length < 1) missing.push("three search terms or one target sector");
  if (!hasList(brain?.regions)) missing.push("preferred regions");
  return missing;
}

function qualityStatus(complete, partial = false) {
  if (complete) return "complete";
  return partial ? "partial" : "missing";
}

export function getBrainQualityGuidance(brain) {
  const score = getBrainReadinessScore(brain);
  const website = brain?.websiteUrl || brain?.company_website_url;
  const sourceNotes = normalizeSourceNotes(brain?.sourceNotes || brain?.source_notes);
  const sourceDocumentName = brain?.sourceDocumentName || brain?.source_document_name;
  const organizationNumber = organizationNumberValue(brain);
  const dunsNumber = dunsNumberValue(brain);
  const hasCompanyName = hasText(brain?.companyName || brain?.company_name);
  const sectors = listItems(brain?.sectors);
  const keywords = listItems(brain?.keywords);
  const regions = listItems(brain?.regions);
  const certifications = listItems(brain?.certifications);
  const dealbreakers = listItems(brain?.dealbreakers);
  const hasWebsite = isCredibleWebsite(website);
  const hasSourceDepth = wordCount(sourceNotes) >= 22 || hasText(sourceDocumentName);
  const hasIdentity = hasCompanyName && (hasText(organizationNumber) || hasText(dunsNumber) || hasWebsite || hasSourceDepth);
  const hasSearchTerms = keywords.length >= 3 || sectors.length >= 1;
  const items = [
    {
      target: "identity",
      label: "Company identity",
      status: qualityStatus(hasIdentity, hasCompanyName || hasText(organizationNumber) || hasText(dunsNumber) || hasWebsite),
      detail: hasIdentity ? "Company identity is specific enough to find the right business." : "Needs company name plus org number, D-U-N-S, website, or source material.",
      action: "Add the company name and org/registration number, D-U-N-S number, or real website."
    },
    {
      target: "tenderSignals",
      label: "TED search terms",
      status: qualityStatus(hasSearchTerms, keywords.length >= 1 || sectors.length >= 1),
      detail: `${keywords.length} keyword${keywords.length === 1 ? "" : "s"} and ${sectors.length} market${sectors.length === 1 ? "" : "s"} set.`,
      action: "Add three precise search terms, or one clear target market."
    },
    {
      target: "regions",
      label: "Search geography",
      status: qualityStatus(regions.length >= 1),
      detail: `${regions.length} preferred region${regions.length === 1 ? "" : "s"} set.`,
      action: "Add the countries or regions where the company wants public tenders."
    },
    {
      target: "evidence",
      label: "Source evidence",
      status: qualityStatus(hasWebsite || hasSourceDepth, hasWebsite || isUsefulSourceNotes(sourceNotes)),
      detail: hasWebsite ? "Website is available for source-backed profile building." : hasSourceDepth ? "Company brief is available for profile building." : "No useful source material saved yet.",
      action: "Add the public website or paste/upload a short company brief."
    },
    {
      target: "noBid",
      label: "No-bid rules",
      status: qualityStatus(dealbreakers.length >= 1, certifications.length >= 1),
      detail: `${dealbreakers.length} dealbreaker${dealbreakers.length === 1 ? "" : "s"} set.`,
      action: "Add one no-bid rule, or state that there are no strict dealbreakers."
    }
  ];
  const nextActions = items
    .filter((item) => item.status !== "complete")
    .map((item) => item.action);
  return {
    score,
    gap: Math.max(0, 100 - score),
    items,
    nextActions
  };
}

export function getBrainOverview(brain) {
  return [
    {
      label: "Company identifier",
      value: [organizationNumberValue(brain), dunsNumberValue(brain) ? `D-U-N-S ${dunsNumberValue(brain)}` : ""].filter(Boolean).join(" / ") || "Not set"
    },
    {
      label: "Evidence",
      value: isCredibleWebsite(brain?.websiteUrl || brain?.company_website_url)
        ? "Website verified as a usable input"
        : isUsefulSourceNotes(brain?.sourceNotes || brain?.source_notes)
          ? "Company brief available"
          : hasText(brain?.sourceDocumentName || brain?.source_document_name)
            ? "Uploaded document available"
            : "Needs website or brief"
    },
    { label: "Markets", value: listItems(brain?.sectors).join(", ") || "Not set" },
    { label: "Regions", value: listItems(brain?.regions).join(", ") || "Not set" },
    { label: "Tender signals", value: listItems(brain?.keywords).join(", ") || "Not set" },
    { label: "No-bid rules", value: listItems(brain?.dealbreakers).join(", ") || "Not set" }
  ];
}

export function brainReadinessMessage(brain) {
  const score = getBrainReadinessScore(brain);
  if (score >= PROFILE_READY_THRESHOLD) return "Ready for TED search";
  const missing = getBrainMissingSignals(brain).slice(0, 2);
  return missing.length
    ? `Add ${missing.join(" and ")} to unlock TED search`
    : `Reach ${PROFILE_READY_THRESHOLD}% profile quality to unlock TED search`;
}

export async function saveCompanyBrain({ workspaceId, userId, brain }) {
  const sourceNotes = normalizeSourceNotes(brain.sourceNotes || brain.source_notes || "");
  const payload = {
    workspace_id: workspaceId,
    company_name: brain.companyName || "Tender team",
    organization_number: brain.organizationNumber || brain.organization_number || "",
    duns_number: brain.dunsNumber || brain.duns_number || "",
    sectors: brain.sectors || [],
    regions: brain.regions || [],
    certifications: brain.certifications || [],
    dealbreakers: brain.dealbreakers || [],
    keywords: brain.keywords || [],
    capacity: brain.capacity || "",
    narrative: brain.narrative || "",
    company_website_url: brain.websiteUrl || brain.company_website_url || "",
    source_notes: sourceNotes,
    source_document_name: brain.sourceDocumentName || brain.source_document_name || "",
    readiness_score: calculateReadinessScore({ ...brain, sourceNotes }),
    updated_by: userId
  };

  try {
    return await saveCompanyBrainViaFunction(payload);
  } catch (error) {
    if (shouldReportSetupError(error)) {
      throw new Error("Company Brain save endpoint is not deployed yet. Return to Polymai so the app can provision the latest save function.");
    }
    if (error?.name === "TypeError") {
      throw new Error("Company Brain save endpoint could not be reached. Return to Polymai so the latest save function can be deployed, then try again.");
    }
    throw error;
  }
}

export async function completeOnboarding({ userId, workspace, brain }) {
  let workspaceId = workspace && workspace.id;
  if (!workspaceId) {
    workspaceId = await createWorkspaceForUser({
      workspaceName: brain.companyName || "Tender team",
      companyName: brain.companyName || "Tender team"
    });
  }
  return saveCompanyBrain({ workspaceId, userId, brain });
}
