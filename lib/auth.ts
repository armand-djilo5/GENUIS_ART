import jwt from "jsonwebtoken";
import { cookies } from "next/headers";

const COOKIE_NAME = "admin_session";
const SESSION_DURATION = "12h";

function getSecret(): string {
  const secret = process.env.ADMIN_JWT_SECRET;
  if (!secret) {
    throw new Error("ADMIN_JWT_SECRET n'est pas défini (voir .env.local.example).");
  }
  return secret;
}

export interface AdminSessionPayload {
  adminId: string;
  email: string;
}

export function createSessionToken(payload: AdminSessionPayload): string {
  return jwt.sign(payload, getSecret(), { expiresIn: SESSION_DURATION });
}

export function verifySessionToken(token: string): AdminSessionPayload | null {
  try {
    return jwt.verify(token, getSecret()) as AdminSessionPayload;
  } catch {
    return null;
  }
}

/** À appeler depuis une route handler ou une server action après un login réussi. */
export async function setSessionCookie(payload: AdminSessionPayload) {
  const token = createSessionToken(payload);
  const store = await cookies();
  store.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12, // 12h, aligné sur SESSION_DURATION
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(COOKIE_NAME);
}

/** Renvoie la session admin si le cookie est présent et valide, sinon null. */
export async function getAdminSession(): Promise<AdminSessionPayload | null> {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export { COOKIE_NAME };

/**
 * À appeler en tête de chaque route handler admin. Lance une erreur
 * (capturée par l'appelant) si la session est absente ou invalide.
 */
export async function requireAdminSession(): Promise<AdminSessionPayload> {
  const session = await getAdminSession();
  if (!session) {
    throw new UnauthorizedError();
  }
  return session;
}

export class UnauthorizedError extends Error {
  constructor() {
    super("Session admin absente ou expirée.");
    this.name = "UnauthorizedError";
  }
}
