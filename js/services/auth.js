import { getEmailRedirectTo, storageKey } from "../config/runtime.js";
import { appFrom, getSupabaseClient } from "../lib/supabaseClient.js";

function friendlyAuthError(error) {
  const message = String(error && error.message ? error.message : error || "");
  if (/already registered|already exists|user already/i.test(message)) {
    return "This email may already work for sign-in. Sign in instead, or reset your password.";
  }
  if (/invalid login|invalid credentials/i.test(message)) {
    return "The email or password did not match. Check the details and try again.";
  }
  return message || "Something went wrong. Try again.";
}

function authLinkRedirectTo() {
  const url = new URL(getEmailRedirectTo(), window.location.origin);
  url.searchParams.set("auth", "link");
  return url.toString();
}

export function readPendingSignup() {
  try {
    const raw = window.sessionStorage.getItem(storageKey("pendingSignup"));
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function clearPendingSignup() {
  try {
    window.sessionStorage.removeItem(storageKey("pendingSignup"));
  } catch {}
}

export async function signUpWithPassword({ email, password, fullName, companyName }) {
  try {
    window.sessionStorage.setItem(
      storageKey("pendingSignup"),
      JSON.stringify({ email, fullName, companyName, savedAt: Date.now() })
    );
  } catch {}

  const { data, error } = await getSupabaseClient().auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: getEmailRedirectTo(),
      data: { full_name: fullName, company_name: companyName }
    }
  });
  if (error) throw new Error(friendlyAuthError(error));
  if (data.session && data.user) await ensureProfile(data.user, { fullName, companyName });
  return data;
}

export async function signInWithPassword({ email, password }) {
  const { data, error } = await getSupabaseClient().auth.signInWithPassword({ email, password });
  if (error) throw new Error(friendlyAuthError(error));
  if (data.user) await ensureProfile(data.user, readPendingSignup());
  clearPendingSignup();
  return data;
}

export async function sendSignInLink(email) {
  const { data, error } = await getSupabaseClient().auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: authLinkRedirectTo(),
      shouldCreateUser: false
    }
  });
  if (error) throw new Error(friendlyAuthError(error));
  return data;
}

export async function sendPasswordReset(email) {
  const { data, error } = await getSupabaseClient().auth.resetPasswordForEmail(email, {
    redirectTo: getEmailRedirectTo()
  });
  if (error) throw new Error(friendlyAuthError(error));
  return data;
}

export async function updatePassword(password) {
  const { data, error } = await getSupabaseClient().auth.updateUser({ password });
  if (error) throw new Error(friendlyAuthError(error));
  return data;
}

export async function signOut() {
  const { error } = await getSupabaseClient().auth.signOut();
  if (error) throw new Error(friendlyAuthError(error));
}

export async function ensureProfile(user, metadata = {}) {
  if (!user) return null;
  const pending = readPendingSignup();
  const fullName = metadata.fullName || pending.fullName || user.user_metadata?.full_name || "";
  const companyName = metadata.companyName || pending.companyName || user.user_metadata?.company_name || "";
  const { data, error } = await appFrom("profiles")
    .upsert(
      {
        id: user.id,
        email: user.email || "",
        full_name: fullName,
        company_name: companyName
      },
      { onConflict: "id" }
    )
    .select()
    .single();

  if (error) throw new Error(error.message || "Could not load your TenderRadar profile.");
  return data;
}
