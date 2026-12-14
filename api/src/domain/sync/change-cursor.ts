import { validationError } from "../shared/errors";

/**
 * Position in the stream of operation changes: operations are ordered by `(modifiedAt, id)`, so two
 * changes made in the same millisecond are never skipped or repeated across pages.
 */
export interface ChangeCursor {
  readonly modifiedAt: number;
  readonly id: string;
}

const CURSOR_PATTERN = /^(\d{1,15}):([A-Za-z0-9_-]{8,64})$/;

export function formatChangeCursor(cursor: ChangeCursor): string {
  return `${cursor.modifiedAt}:${cursor.id}`;
}

/** The app sends back the opaque string it received; null or absent means "from the beginning". */
export function parseChangeCursor(value: string | null | undefined): ChangeCursor | null {
  if (value === null || value === undefined || value === "") return null;
  const match = CURSOR_PATTERN.exec(value);
  if (match === null) throw validationError("INVALID_CURSOR", "Ce curseur n'est pas valide", { field: "cursor" });
  return { modifiedAt: Number(match[1]), id: match[2] as string };
}
