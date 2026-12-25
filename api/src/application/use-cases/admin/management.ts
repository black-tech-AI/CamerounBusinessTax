import { Admin, AdminRole, assertValidAdminPassword, isAdminRole, normalizeEmail } from "../../../domain/admin/admin";
import { INITIAL_LOGIN_ATTEMPTS } from "../../../domain/auth/login-attempts";
import { conflictError, forbiddenError, notFoundError, validationError } from "../../../domain/shared/errors";
import { AdminIdentity, AdminRepository, AdminSessionRepository } from "../../ports/admin";

/**
 * Administrator accounts, managed by a super admin (DECISIONS D56). Safety rules shared by every action:
 * nobody acts on their own account (except the existing change-password route), and the platform never
 * ends up without an active super admin.
 */
type Deps = { admins: AdminRepository; sessions: AdminSessionRepository };

/** What the portal may see of an administrator: same shape as the list. */
export const adminRow = (admin: Admin) => ({
  id: admin.id,
  email: admin.email,
  displayName: admin.displayName,
  role: admin.role,
  status: admin.status,
  totpConfirmed: admin.totpConfirmed,
});

const notFound = () => notFoundError("ADMIN_NOT_FOUND", "Cet administrateur n'existe pas");
const lastSuperAdmin = () => conflictError("LAST_SUPER_ADMIN", "Il doit rester au moins un super administrateur actif");

async function load({ admins }: Deps, adminId: string): Promise<Admin> {
  const found = await admins.find(adminId);
  if (found === null) throw notFound();
  return found;
}

function refuseSelf(actor: Admin, adminId: string, code: string): void {
  if (actor.id === adminId) {
    throw forbiddenError(code, "Cette action ne peut pas viser votre propre compte");
  }
}

/** True when losing this administrator's super admin power would leave none active. */
async function wouldLeaveNoSuperAdmin(deps: Deps, target: Admin): Promise<boolean> {
  return (
    target.role === "super_admin" && target.status === "ACTIVE" && (await deps.admins.countActiveSuperAdmins()) <= 1
  );
}

export class AdminCreateAdmin {
  constructor(private readonly deps: Deps & { identity: AdminIdentity }) {}

  async execute(input: { actor: Admin; email: string; displayName: string; role: AdminRole; password: string }) {
    const email = normalizeEmail(input.email);
    if (email === null) throw validationError("INVALID_EMAIL", "Adresse e-mail invalide", { field: "email" });
    const password = assertValidAdminPassword(input.password, "password");
    if (!isAdminRole(input.role)) throw validationError("INVALID_ROLE", "Rôle inconnu", { field: "role" });
    const taken = () =>
      conflictError("ADMIN_EMAIL_TAKEN", "Cette adresse e-mail est déjà utilisée", { field: "email" });
    if ((await this.deps.admins.findByEmail(email)) !== null) throw taken();

    const id = await this.deps.identity.createIdentity(email, password);
    if (id === null) throw taken();
    const admin: Admin = {
      id,
      email,
      displayName: input.displayName,
      role: input.role,
      status: "ACTIVE",
      totpSecretSealed: null,
      totpConfirmed: false,
      lastTotpStep: 0,
      attempts: INITIAL_LOGIN_ATTEMPTS,
    };
    try {
      if (!(await this.deps.admins.create(admin, input.actor.id))) throw taken();
    } catch (error) {
      // Nothing half-created: remove the identity, whatever went wrong.
      await this.deps.identity.deleteIdentity(id).catch(() => undefined);
      throw error;
    }
    return { admin: adminRow(admin) };
  }
}

export class AdminUpdateAdmin {
  constructor(private readonly deps: Deps) {}

  async execute(input: { actor: Admin; adminId: string; role?: AdminRole; displayName?: string }) {
    const target = await load(this.deps, input.adminId);
    const changesRole = input.role !== undefined && input.role !== target.role;
    if (changesRole) {
      refuseSelf(input.actor, input.adminId, "CANNOT_CHANGE_OWN_ROLE");
      if (await wouldLeaveNoSuperAdmin(this.deps, target)) throw lastSuperAdmin();
    }
    const updated = await this.deps.admins.update(input.adminId, (current) => ({
      ...current,
      role: input.role ?? current.role,
      displayName: input.displayName ?? current.displayName,
    }));
    if (updated === null) throw notFound();
    // A new role starts a new session: nothing keeps the powers of the old one.
    if (changesRole) await this.deps.sessions.deleteAllOf(input.adminId);
    return { admin: adminRow(updated), previousRole: target.role };
  }
}

/** Disables (cannot sign in, sessions ended) or re-enables an administrator. Repeating the call changes nothing. */
export class AdminSetAdminStatus {
  constructor(private readonly deps: Deps) {}

  async execute(input: { actor: Admin; adminId: string; status: "ACTIVE" | "DISABLED" }) {
    const target = await load(this.deps, input.adminId);
    if (input.status === "DISABLED") {
      refuseSelf(input.actor, input.adminId, "CANNOT_DISABLE_SELF");
      if (await wouldLeaveNoSuperAdmin(this.deps, target)) throw lastSuperAdmin();
    }
    const updated = await this.deps.admins.update(input.adminId, (current) => ({
      ...current,
      status: input.status,
      // Coming back, a person starts from a clean slate of failed attempts.
      attempts: input.status === "ACTIVE" ? INITIAL_LOGIN_ATTEMPTS : current.attempts,
    }));
    if (updated === null) throw notFound();
    if (input.status === "DISABLED") await this.deps.sessions.deleteAllOf(input.adminId);
    return { admin: adminRow(updated) };
  }
}

/** Lost or replaced phone: the next sign-in enrols a new authenticator. */
export class AdminResetTotp {
  constructor(private readonly deps: Deps) {}

  async execute(input: { actor: Admin; adminId: string }) {
    await load(this.deps, input.adminId);
    refuseSelf(input.actor, input.adminId, "CANNOT_RESET_OWN_TOTP");
    const updated = await this.deps.admins.update(input.adminId, (current) => ({
      ...current,
      totpSecretSealed: null,
      totpConfirmed: false,
      lastTotpStep: 0,
      attempts: INITIAL_LOGIN_ATTEMPTS,
    }));
    if (updated === null) throw notFound();
    await this.deps.sessions.deleteAllOf(input.adminId);
    return { admin: adminRow(updated) };
  }
}

/** Replaces "forgot password by e-mail" (AUTH-04): a super admin sets a new one and passes it on. */
export class AdminResetAdminPassword {
  constructor(private readonly deps: Deps & { identity: AdminIdentity }) {}

  async execute(input: { actor: Admin; adminId: string; password: string }) {
    await load(this.deps, input.adminId);
    refuseSelf(input.actor, input.adminId, "CANNOT_RESET_OWN_PASSWORD");
    const password = assertValidAdminPassword(input.password, "password");
    await this.deps.identity.setPassword(input.adminId, password);
    const updated = await this.deps.admins.update(input.adminId, (current) => ({
      ...current,
      attempts: INITIAL_LOGIN_ATTEMPTS,
    }));
    if (updated === null) throw notFound();
    await this.deps.sessions.deleteAllOf(input.adminId);
    return { admin: adminRow(updated) };
  }
}
