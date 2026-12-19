import { SupabaseClient } from "@supabase/supabase-js";

/** Deletes every file under `folder` in a bucket, going down into sub-folders. */
export async function removeFolder(admin: SupabaseClient, bucket: string, folder: string): Promise<void> {
  const prefix = folder.replace(/\/+$/, "");
  const files: string[] = [];
  const pending = [prefix];

  while (pending.length > 0) {
    const current = pending.pop() as string;
    for (let offset = 0; ; offset += 100) {
      const { data, error } = await admin.storage.from(bucket).list(current, { limit: 100, offset });
      if (error) throw error;
      if (!data || data.length === 0) break;
      for (const entry of data) {
        // Folders have no id; files do.
        if (entry.id === null) pending.push(`${current}/${entry.name}`);
        else files.push(`${current}/${entry.name}`);
      }
      if (data.length < 100) break;
    }
  }

  for (let index = 0; index < files.length; index += 100) {
    const { error } = await admin.storage.from(bucket).remove(files.slice(index, index + 100));
    if (error) throw error;
  }
}
