import { APP_SCHEMA, getRuntimeConfig } from "../config/runtime.js";

let supabaseClient;

export function getSupabaseClient() {
  if (supabaseClient) return supabaseClient;

  const config = getRuntimeConfig();
  const factory = window.supabase && window.supabase.createClient;
  if (!factory) {
    throw new Error("The secure data client did not load. Check your network connection and refresh.");
  }

  supabaseClient = factory(config.url, config.anonKey, {
    db: { schema: APP_SCHEMA },
    auth: {
      storageKey: config.authStorageKey,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });

  return supabaseClient;
}

export function appFrom(tableName) {
  return getSupabaseClient().from(tableName);
}

export function appRpc(functionName, args = {}) {
  return getSupabaseClient().rpc(functionName, args);
}

export async function getCurrentSession() {
  const { data, error } = await getSupabaseClient().auth.getSession();
  if (error) throw error;
  return data.session || null;
}

export function onAuthStateChange(callback) {
  return getSupabaseClient().auth.onAuthStateChange(callback);
}
