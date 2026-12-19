import { DomainError } from "../../src/domain/shared/errors";

/** Asserts that `action` throws a DomainError with the given stable code. */
export function expectDomainError(action: () => unknown, code: string): DomainError {
  try {
    action();
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).code).toBe(code);
    return error as DomainError;
  }
  throw new Error(`Expected a DomainError with code ${code}, but nothing was thrown`);
}

/** Same as `expectDomainError` for asynchronous actions. */
export async function expectDomainErrorAsync(action: () => Promise<unknown>, code: string): Promise<DomainError> {
  try {
    await action();
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).code).toBe(code);
    return error as DomainError;
  }
  throw new Error(`Expected a DomainError with code ${code}, but nothing was thrown`);
}
