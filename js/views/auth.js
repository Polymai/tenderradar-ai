import { renderPublicHeader } from "../components/BrandHeader.js";

export function renderAuth(state) {
  const mode = state.ui.authMode;
  const isSignup = mode === "signup";
  const isSignin = mode === "signin";
  const isLink = mode === "link";
  const isForgot = mode === "forgot";
  const isUpdate = mode === "updatePassword";
  const passwordMinLength = isSignup || isUpdate ? 8 : 6;
  const passwordHelp = isSignup || isUpdate ? "Use at least 8 characters." : "Use at least 6 characters.";
  return `
    <div class="auth-page">
      ${renderPublicHeader()}
      <main class="container auth-layout">
        <section class="auth-copy stack">
          <span class="eyebrow">Secure team access</span>
          <h1>${isForgot ? "Reset your password." : isUpdate ? "Choose a new password." : isLink ? "Use a secure sign-in link." : isSignup ? "Build your Company Brain." : "Welcome back."}</h1>
          <p class="section-copy">${isForgot ? "Enter your email and TenderRadar will send a secure reset link." : isUpdate ? "Set a new password for your TenderRadar account, then continue to your dashboard." : isLink ? "Enter your account email and TenderRadar will send a one-time link for this sign-in." : isSignup ? "Create your TenderRadar account, then capture the facts that decide which tenders deserve bid effort." : "Sign in to your tender command center and continue qualification work."}</p>
          <div class="trust-row">
            <div class="trust-item"><strong>Scoped access</strong><span>Your app profile is separate from other services on the same account.</span></div>
            <div class="trust-item"><strong>Team-ready</strong><span>Workspace access starts after app-level signup is complete.</span></div>
          </div>
        </section>
        <section class="auth-panel" aria-label="${isForgot ? "Reset password" : isUpdate ? "Update password" : isLink ? "Email sign-in link" : isSignup ? "Create account" : "Sign in"}">
          ${isUpdate || isForgot ? "" : `<div class="segmented" role="tablist" aria-label="Authentication mode">
            <button type="button" class="${isSignup ? "active" : ""}" data-action="auth-mode" data-mode="signup">Start trial</button>
            <button type="button" class="${isSignin ? "active" : ""}" data-action="auth-mode" data-mode="signin">Password</button>
            <button type="button" class="${isLink ? "active" : ""}" data-action="auth-mode" data-mode="link">Email link</button>
          </div>`}
          <form class="form-grid" data-form="auth">
            <input type="hidden" name="mode" value="${mode}">
            ${isSignup ? `
              <div class="form-row">
                <label for="auth-full-name">Full name</label>
                <input id="auth-full-name" name="fullName" autocomplete="name" required>
              </div>
              <div class="form-row">
                <label for="auth-company">Company</label>
                <input id="auth-company" name="companyName" autocomplete="organization" required>
              </div>
            ` : ""}
            ${isUpdate ? "" : `<div class="form-row">
              <label for="auth-email">Email</label>
              <input id="auth-email" name="email" type="email" autocomplete="email" required>
            </div>`}
            ${isForgot || isLink ? "" : `<div class="form-row">
              <label for="auth-password">Password</label>
              <input id="auth-password" name="password" type="password" autocomplete="${isSignup || isUpdate ? "new-password" : "current-password"}" minlength="${passwordMinLength}" required>
              <span class="field-help">${passwordHelp}</span>
            </div>`}
            ${state.ui.error ? `<p class="form-status error" role="alert">${state.ui.error}</p>` : ""}
            ${state.ui.notice ? `<p class="form-status success" role="status">${state.ui.notice}</p>` : ""}
            <button class="btn" type="submit" ${state.ui.busy === "auth" ? "disabled" : ""}>${state.ui.busy === "auth" ? "Working..." : isForgot ? "Send reset link" : isUpdate ? "Update password" : isLink ? "Send sign-in link" : isSignup ? "Create account" : "Sign in"}</button>
            ${!isSignup && !isForgot && !isUpdate ? `<button class="btn secondary" type="button" data-action="auth-mode" data-mode="forgot">Reset password</button>` : ""}
            ${isForgot ? `<button class="btn secondary" type="button" data-action="auth-mode" data-mode="signin">Back to sign in</button>` : ""}
          </form>
          <p class="trust-note">Sign-in is handled securely by Supabase. If you have used another service from the same provider, the same account may work here.</p>
        </section>
      </main>
    </div>
  `;
}
