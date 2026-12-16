import { cookies } from "next/headers";
import { teacherAuth } from "./db";

export const teacherCookie = "classroom_teacher";

export async function currentTeacher() {
  const cookie = (await cookies()).get(teacherCookie)?.value;
  if (!cookie) return null;
  try {
    const claims = await teacherAuth().verifySessionCookie(cookie, true);
    return claims.teacher === true && claims.email
      ? { id: claims.uid, email: claims.email, name: claims.name ?? "Teacher" }
      : null;
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      [
        "auth/session-cookie-expired",
        "auth/session-cookie-revoked",
        "auth/invalid-session-cookie",
        "auth/argument-error",
        "auth/user-disabled",
        "auth/user-not-found",
      ].includes(String(error.code))
    )
      return null;
    throw error;
  }
}

// Firebase's password endpoint is also implemented by the Auth emulator.
export async function authenticate(email: string, password: string) {
  const emulator = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const auth = teacherAuth();
  if (!apiKey) throw new Error("Missing Firebase API key");
  const host = emulator ? "http://" + emulator + "/" : "https://";
  const response = await fetch(
    host +
      "identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" +
      encodeURIComponent(apiKey),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
      cache: "no-store",
    },
  );
  if (!response.ok) {
    if (response.status >= 500) throw new Error("Firebase sign-in unavailable");
    return null;
  }
  const { idToken } = await response.json();
  const claims = await auth.verifyIdToken(idToken, true);
  return claims.teacher === true ? { uid: claims.uid, idToken } : null;
}
