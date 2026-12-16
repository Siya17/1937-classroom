import "dotenv/config";
import { teacherAuth } from "../src/lib/db";

async function main() {
  const email = process.env.TEACHER_EMAIL?.trim().toLowerCase();
  const password = process.env.TEACHER_PASSWORD;
  if (!email || !password || password.length < 12)
    throw new Error(
      "Set TEACHER_EMAIL and TEACHER_PASSWORD (at least 12 characters). Existing accounts have their password reset.",
    );
  const auth = teacherAuth();
  const existing = await auth.getUserByEmail(email).catch((error) => {
    if (error.code === "auth/user-not-found") return null;
    throw error;
  });
  const user = existing
    ? await auth.updateUser(existing.uid, { password })
    : await auth.createUser({ email, password, displayName: "Teacher" });
  await auth.revokeRefreshTokens(user.uid);
  await auth.setCustomUserClaims(user.uid, {
    ...user.customClaims,
    teacher: true,
  });
  console.log("Teacher ready. Remove TEACHER_PASSWORD from your environment.");
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
