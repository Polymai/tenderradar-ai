import { appFrom } from "../lib/supabaseClient.js";

export async function updatePipelineStatus({ workspaceId, opportunityId, status, ownerNote = "", nextStep = "", userId }) {
  const payload = {
    workspace_id: workspaceId,
    opportunity_id: opportunityId,
    status,
    owner_note: ownerNote,
    next_step: nextStep,
    updated_by: userId
  };

  const { data, error } = await appFrom("opportunity_tracking")
    .upsert(payload, { onConflict: "workspace_id,opportunity_id" })
    .select()
    .single();

  if (error) throw new Error(error.message || "Could not update the opportunity status.");
  return data;
}
