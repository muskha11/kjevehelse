import { hash, verify } from "@node-rs/argon2";

/**
 * Argon2id with OWASP's baseline parameters (m = 19 MiB, t = 2, p = 1).
 * The encoded hash carries its own parameters, so they can be raised later without
 * breaking existing passwords.
 */
const OPTIONS = {
  algorithm: 2 /* Argon2id */,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export function hashPassword(password: string): Promise<string> {
  return hash(password, OPTIONS);
}

export async function verifyPassword(input: { hash: string; password: string }): Promise<boolean> {
  try {
    return await verify(input.hash, input.password);
  } catch {
    return false;
  }
}

/** Password policy shared by registration, reset and change forms (NSM/OWASP: length over complexity). */
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;
