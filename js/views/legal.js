import { renderPublicHeader } from "../components/BrandHeader.js";

const policies = {
  privacy: {
    title: "Privacy Policy",
    sections: [
      ["What we collect", "TenderRadar AI stores account details, Company Brain inputs, tender tracking notes, and source-backed assessment results needed to run the service."],
      ["How we use data", "We use your data to authenticate users, score tender fit, keep pursuit status current, and show saved workspace content to authorized team members."],
      ["Retention", "Workspace records remain available while your account is active. You can request deletion of app-level workspace data from your owner account."]
    ]
  },
  terms: {
    title: "Terms of Service",
    sections: [
      ["Use of the service", "TenderRadar AI supports tender discovery and qualification. Your team remains responsible for bid decisions and final submissions."],
      ["Acceptable use", "Do not upload confidential third-party information unless your team has permission to process it in the workspace."],
      ["Availability", "The app depends on configured platform services. Some provider-backed actions may show a setup-required state until provisioning is complete."]
    ]
  },
  cookies: {
    title: "Cookie Policy",
    sections: [
      ["Essential storage", "TenderRadar AI uses app-scoped browser storage for secure sessions, pending signup details, filters, and onboarding drafts."],
      ["Preferences", "Filter and draft values are stored only for this app so they do not interfere with other Polymai apps on the same browser origin."],
      ["Controls", "You can clear browser storage at any time. Doing so may sign you out or reset local preferences."]
    ]
  }
};

export function renderLegal(routeName, state = {}) {
  const policy = policies[routeName] || policies.privacy;
  return `
    <div class="legal-page">
      ${renderPublicHeader({ authenticated: Boolean(state.session) })}
      <main class="container legal-document">
        <span class="eyebrow">TenderRadar AI</span>
        <h1>${policy.title}</h1>
        ${policy.sections.map(([title, body]) => `
          <section>
            <h2>${title}</h2>
            <p>${body}</p>
          </section>
        `).join("")}
      </main>
    </div>
  `;
}
