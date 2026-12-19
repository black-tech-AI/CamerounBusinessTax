import { SupabaseClient } from "@supabase/supabase-js";
import { removeFolder } from "./remove-folder";
import { ExportStorage } from "../../application/ports/operations";

export const EXPORTS_BUCKET = "exports";

/** Generated PDF and Excel files in the private `exports` bucket of Supabase Storage. */
export class SupabaseExportStorage implements ExportStorage {
  constructor(private readonly admin: SupabaseClient) {}

  async save(path: string, content: Uint8Array, contentType: string): Promise<void> {
    const { error } = await this.admin.storage
      .from(EXPORTS_BUCKET)
      .upload(path, content, { contentType, upsert: true });
    if (error) throw error;
  }

  removeFolder(folder: string): Promise<void> {
    return removeFolder(this.admin, EXPORTS_BUCKET, folder);
  }

  async createDownloadUrl(path: string, validForSeconds: number): Promise<string> {
    const { data, error } = await this.admin.storage.from(EXPORTS_BUCKET).createSignedUrl(path, validForSeconds);
    if (error || !data) throw error ?? new Error("Supabase did not return a download URL");
    return data.signedUrl;
  }
}
