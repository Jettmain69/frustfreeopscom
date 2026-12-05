import { supabase } from "@/integrations/supabase/client";

/** Largest single file the task storage accepts (the storage's own ceiling; there is no smaller app limit). */
export const MAX_UPLOAD_BYTES = 2 * 1024 ** 3;
export const UPLOAD_LIMIT_LABEL = "2 GB";
export const uploadTooBig = (size: number) => size > MAX_UPLOAD_BYTES;
export const UPLOAD_TOO_BIG = `Files can be up to ${UPLOAD_LIMIT_LABEL} each.`;

export const safeFileName = (name: string) => name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120) || "file";
/** Chat and dispute files live under <task_id>/chat/ and <task_id>/evidence/ so storage rules can check the task. */
export const taskFilePath = (taskId: string, folder: "chat" | "evidence", fileName: string, id: string = crypto.randomUUID()) => `${taskId}/${folder}/${id}-${safeFileName(fileName)}`;

export async function uploadTaskFile(taskId: string, folder: "chat" | "evidence", file: File): Promise<{ path: string } | { error: string }> {
  if (uploadTooBig(file.size)) return { error: UPLOAD_TOO_BIG };
  const path = taskFilePath(taskId, folder, file.name);
  const { error } = await supabase.storage.from("submission-files").upload(path, file);
  return error ? { error: "Your file could not be uploaded. Try again." } : { path };
}

/** Opens a private task file in a new tab through a short-lived link. */
export async function openTaskFile(path: string): Promise<boolean> {
  const { data, error } = await supabase.storage.from("submission-files").createSignedUrl(path, 300);
  if (error || !data) return false;
  window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  return true;
}
