import { SupabaseClient } from "@supabase/supabase-js";
import { removeFolder } from "./remove-folder";
import { ReceiptStorage, StoredFile, UploadTarget } from "../../application/ports/operations";

export const RECEIPTS_BUCKET = "receipts";

/** Receipt photos in the private `receipts` bucket of Supabase Storage. */
export class SupabaseReceiptStorage implements ReceiptStorage {
  constructor(private readonly admin: SupabaseClient) {}

  async createUploadTarget(path: string): Promise<UploadTarget> {
    const { data, error } = await this.admin.storage.from(RECEIPTS_BUCKET).createSignedUploadUrl(path);
    if (error || !data) throw error ?? new Error("Supabase did not return an upload URL");
    return { uploadUrl: data.signedUrl, token: data.token };
  }

  async describe(path: string): Promise<StoredFile | null> {
    const slash = path.lastIndexOf("/");
    const folder = path.slice(0, slash);
    const name = path.slice(slash + 1);
    const { data, error } = await this.admin.storage.from(RECEIPTS_BUCKET).list(folder, { search: name, limit: 10 });
    if (error) throw error;
    const file = data?.find((entry) => entry.name === name);
    if (!file) return null;
    const metadata = (file.metadata ?? {}) as { mimetype?: string; size?: number };
    return { contentType: String(metadata.mimetype ?? ""), sizeBytes: Number(metadata.size ?? 0) };
  }

  removeFolder(folder: string): Promise<void> {
    return removeFolder(this.admin, RECEIPTS_BUCKET, folder);
  }

  async remove(path: string): Promise<void> {
    const { error } = await this.admin.storage.from(RECEIPTS_BUCKET).remove([path]);
    if (error) throw error;
  }
}
