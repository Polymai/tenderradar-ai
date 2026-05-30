import { appFrom, appRpc } from "../lib/supabaseClient.js";

export async function loadWorkspaceBundle(userId, activeWorkspaceId = "") {
  const { data: memberships, error: memberError } = await appFrom("workspace_members")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  if (memberError) throw new Error(memberError.message || "Could not load your tender team.");

  const workspaceIds = (memberships || [])
    .map((membership) => membership.workspace_id)
    .filter(Boolean);
  if (!workspaceIds.length) {
    return { workspace: null, workspaces: [], members: [], brain: null };
  }

  const { data: workspaces, error: workspacesError } = await appFrom("workspaces")
    .select("*")
    .in("id", workspaceIds)
    .order("created_at", { ascending: true });
  if (workspacesError) throw new Error(workspacesError.message || "Could not load your tender team.");

  const workspaceList = workspaces || [];
  const requestedWorkspace = workspaceList.find((workspace) => workspace.id === activeWorkspaceId);
  const workspace = requestedWorkspace || workspaceList[0] || null;
  if (!workspace) {
    return { workspace: null, workspaces: [], members: memberships || [], brain: null };
  }

  const { data: brain, error: brainError } = await appFrom("company_brains")
    .select("*")
    .eq("workspace_id", workspace.id)
    .maybeSingle();
  if (brainError) throw new Error(brainError.message || "Could not load your Company Brain.");

  return { workspace, workspaces: workspaceList, members: memberships || [], brain };
}

export async function createWorkspaceForUser({ workspaceName, companyName }) {
  const { data, error } = await appRpc("create_workspace_with_owner", {
    p_workspace_name: workspaceName,
    p_company_name: companyName
  });
  if (error) throw new Error(error.message || "Could not create your tender team.");
  return data;
}

export async function deleteWorkspaceOwned(workspaceId) {
  const { data, error } = await appRpc("delete_workspace_owned", {
    p_workspace_id: workspaceId
  });
  if (error) throw new Error(error.message || "Could not delete this company.");
  return data === true;
}
