import { appConfig, functionsUrl } from "../config/runtime.js";
import { appFrom, getSupabaseClient } from "../lib/supabaseClient.js";

const COUNTRY_ALIASES = {
  sweden: ["SWE"],
  sverige: ["SWE"],
  swe: ["SWE"],
  denmark: ["DNK"],
  danmark: ["DNK"],
  dnk: ["DNK"],
  finland: ["FIN"],
  fin: ["FIN"],
  norway: ["NOR"],
  norge: ["NOR"],
  nor: ["NOR"],
  iceland: ["ISL"],
  island: ["ISL"],
  isl: ["ISL"],
  nordic: ["SWE", "DNK", "FIN", "NOR", "ISL"],
  nordics: ["SWE", "DNK", "FIN", "NOR", "ISL"],
  scandinavia: ["SWE", "DNK", "NOR"]
};

const COUNTRY_TEXT_RULES = [
  {
    codes: ["SWE"],
    needles: [
      "sweden",
      "sverige",
      "svensk",
      "gothenburg",
      "goteborg",
      "vastra gotaland",
      "stockholm",
      "malmo",
      "boras",
      "trollhattan",
      "vasteras",
      "uppsala",
      "lund",
      "umea",
      "linkoping"
    ]
  },
  {
    codes: ["DNK"],
    needles: ["denmark", "danmark", "copenhagen", "kobenhavn"]
  },
  {
    codes: ["FIN"],
    needles: ["finland", "helsinki"]
  },
  {
    codes: ["NOR"],
    needles: ["norway", "norge", "oslo"]
  },
  {
    codes: ["SWE", "DNK", "FIN", "NOR", "ISL"],
    needles: ["nordic", "nordics", "norden"]
  },
  {
    codes: ["SWE", "DNK", "NOR"],
    needles: ["scandinavia", "skandinavien"]
  }
];

const DEFAULT_TED_QUERY_OPTIONS = Object.freeze({
  textTerms: true,
  buyerCountry: true,
  deadline: true
});

function textValue(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function normalizedCountryText(value) {
  return textValue(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function listItems(value) {
  return Array.isArray(value)
    ? value.map(textValue).filter(Boolean)
    : textValue(value).split(",").map(textValue).filter(Boolean);
}

function sanitizeTerm(term) {
  return String(term || "")
    .replace(/["\\]/g, " ")
    .replace(/[^\p{L}\p{N}\s/+-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 72);
}

function uniqueTerms(terms, limit = 8) {
  const seen = new Set();
  return terms
    .map(sanitizeTerm)
    .filter((term) => term.length >= 3)
    .filter((term) => {
      const key = term.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit);
}

function normalizeTedQueryOptions(queryOptions, searchMode) {
  if (searchMode === "minimal") {
    return { textTerms: false, buyerCountry: false, deadline: true };
  }
  return {
    ...DEFAULT_TED_QUERY_OPTIONS,
    ...(queryOptions || {})
  };
}

function getPreviewTerms({ keywords, sectors, certifications, searchMode, queryOptions }) {
  if (searchMode === "minimal" || !queryOptions.textTerms) {
    return [];
  }
  return uniqueTerms([...keywords, ...sectors, ...certifications], 8);
}

function getCountryCodesFromRegions(regions, searchMode, queryOptions) {
  if (searchMode === "minimal" || !queryOptions.buyerCountry) return [];
  const seen = new Set();
  regions.forEach((region) => {
    const raw = textValue(region);
    const normalized = normalizedCountryText(region);
    const exactCodes = COUNTRY_ALIASES[normalized] || (/^[A-Z]{3}$/.test(raw) ? [raw.toUpperCase()] : []);
    exactCodes.forEach((code) => seen.add(code));
    COUNTRY_TEXT_RULES.forEach((rule) => {
      if (rule.needles.some((needle) => normalized.includes(needle))) {
        rule.codes.forEach((code) => seen.add(code));
      }
    });
  });
  return Array.from(seen);
}

function buildBuyerCountryFilter(countryCodes) {
  if (!countryCodes.length) return "";
  if (countryCodes.length === 1) return `buyer-country = ${countryCodes[0]}`;
  return `buyer-country IN (${countryCodes.join(" ")})`;
}

export function buildTedDiagnosticsPreview(brain = {}, { searchMode = "standard", queryOptions = null } = {}) {
  const options = normalizeTedQueryOptions(queryOptions, searchMode);
  const keywords = listItems(brain.keywords);
  const sectors = listItems(brain.sectors);
  const certifications = listItems(brain.certifications);
  const regions = listItems(brain.regions);
  const terms = getPreviewTerms({ keywords, sectors, certifications, searchMode, queryOptions: options });
  const countryCodes = getCountryCodesFromRegions(regions, searchMode, options);
  const deadlineFloor = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const textQuery = terms.map((term) => `FT ~ "${term}"`).join(" OR ");
  const countryFilter = buildBuyerCountryFilter(countryCodes);
  const queryParts = [
    textQuery ? `(${textQuery})` : "",
    countryFilter,
    options.deadline ? `DD >= ${deadlineFloor}` : ""
  ].filter(Boolean);
  const query = queryParts.join(" AND ");
  return {
    companyName: brain.company_name || brain.companyName || "",
    organizationNumber: brain.organization_number || brain.organizationNumber || "",
    dunsNumber: brain.duns_number || brain.dunsNumber || "",
    website: brain.company_website_url || brain.websiteUrl || "",
    keywords,
    sectors,
    certifications,
    regions,
    terms,
    countryCodes,
    countryFilter,
    queryOptions: options,
    searchMode,
    deadlineFloor,
    query,
    requestBody: {
      query,
      fields: [
        "publication-number",
        "notice-title",
        "buyer-name",
        "buyer-country",
        "deadline",
        "estimated-value-proc",
        "estimated-value-lot",
        "estimated-value-cur-proc",
        "estimated-value-cur-lot",
        "classification-cpv",
        "description-proc",
        "description-lot",
        "document-url-lot",
        "document-official-language-lot",
        "document-restricted-lot",
        "deadline-receipt-request",
        "submission-url-lot",
        "electronic-submission-lot",
        "electronic-signature-lot",
        "multiple-tender-lot",
        "non-disclosure-agreement-description-lot",
        "electronic-ordering-lot"
      ],
      page: 1,
      limit: 12,
      checkQuerySyntax: false,
      paginationMode: "PAGE_NUMBER"
    }
  };
}

export async function loadOpportunitiesForWorkspace(workspaceId) {
  try {
    const [{ data: matches, error: matchError }, { data: tracking, error: trackingError }, { data: reports, error: reportError }] =
      await Promise.all([
        appFrom("opportunity_matches").select("*").eq("workspace_id", workspaceId),
        appFrom("opportunity_tracking").select("*").eq("workspace_id", workspaceId).order("updated_at", { ascending: false }),
        appFrom("research_reports").select("*").eq("workspace_id", workspaceId).order("created_at", { ascending: false })
      ]);

    if (matchError || trackingError || reportError) {
      throw matchError || trackingError || reportError;
    }

    const workspaceMatches = matches || [];
    const opportunityIds = workspaceMatches
      .map((match) => match.opportunity_id)
      .filter(Boolean)
      .filter((id, index, ids) => ids.indexOf(id) === index);

    if (!opportunityIds.length) {
      return {
        opportunities: [],
        matches: workspaceMatches,
        tracking: [],
        researchReports: reports || [],
        source: "empty",
        warning: "No TED opportunities have been matched for this company yet. Refresh the feed after the Company Brain is ready."
      };
    }

    const { data: opportunities, error: oppError } = await appFrom("opportunities")
      .select("*")
      .eq("status", "published")
      .in("id", opportunityIds)
      .order("deadline", { ascending: true });

    if (oppError) throw oppError;

    return {
      opportunities: opportunities || [],
      matches: workspaceMatches,
      tracking: (tracking || []).filter((item) => opportunityIds.includes(item.opportunity_id)),
      researchReports: reports || [],
      source: "live"
    };
  } catch (error) {
    return {
      opportunities: [],
      matches: [],
      tracking: [],
      researchReports: [],
      source: "error",
      warning: error.message || "Tender feed could not be loaded yet."
    };
  }
}

export async function refreshTenderFeed({ workspaceId, brain, diagnosticsOnly = false, searchMode = "standard", queryOptions = null }) {
  const { data } = await getSupabaseClient().auth.getSession();
  const token = data.session && data.session.access_token;
  const response = await fetch(functionsUrl(appConfig.tedRefreshFunction), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify({ workspaceId, brain, diagnosticsOnly, searchMode, queryOptions })
  });

  let payload = {};
  try {
    payload = await response.json();
  } catch {}

  if (!response.ok) {
    const error = new Error(payload.message || "Could not refresh the TED feed.");
    error.diagnostics = payload.diagnostics || null;
    throw error;
  }

  return {
    refreshed: Number(payload.refreshed || 0),
    totalNoticeCount: Number(payload.totalNoticeCount || 0),
    query: payload.query || "",
    diagnostics: payload.diagnostics || null,
    opportunities: payload.opportunities || [],
    matches: payload.matches || []
  };
}
