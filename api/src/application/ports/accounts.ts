/** Persistent suspension of an entrepreneur's account, decided by an administrator (DECISIONS D55). */
export interface Suspension {
  readonly at: number;
  /** Administrator id. */
  readonly by: string;
  readonly reason: string;
}

export interface AccountControl {
  /** The current suspension, or null when the account may be used. */
  suspension(userId: string): Promise<Suspension | null>;
  suspend(userId: string, suspension: Suspension): Promise<"DONE" | "ALREADY_SUSPENDED" | "NOT_FOUND">;
  reactivate(userId: string): Promise<"DONE" | "NOT_SUSPENDED" | "NOT_FOUND">;
}

export type LoginOutcome = "SUCCESS" | "FAILURE" | "LOCKED" | "SUSPENDED";

/** What the server knows of the request that tried to sign in. All optional, all short. */
export interface LoginContext {
  readonly ip?: string;
  readonly userAgent?: string;
  readonly appVersion?: string;
}

export interface LoginEvent {
  readonly id: number;
  readonly at: number;
  readonly result: LoginOutcome;
  readonly ip: string | null;
  readonly userAgent: string | null;
  readonly appVersion: string | null;
}

export interface LoginHistory {
  record(userId: string, result: LoginOutcome, context: LoginContext): Promise<void>;
  /** Most recent first. */
  recent(userId: string, limit: number): Promise<LoginEvent[]>;
}
