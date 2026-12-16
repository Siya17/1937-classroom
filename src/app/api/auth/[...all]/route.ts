import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authenticate, currentTeacher, teacherCookie } from "@/lib/auth";
import { rateLimited, teacherAuth } from "@/lib/db";

const login = z.object({
  email: z.email(),
  password: z.string().min(1).max(4096),
});
const change = z.object({
  currentPassword: z.string().min(1).max(4096),
  newPassword: z.string().min(12).max(4096),
});

function denied() {
  return NextResponse.json({ error: "Sign-in failed" }, { status: 401 });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ all: string[] }> },
) {
  if (req.headers.get("origin") !== req.nextUrl.origin)
    return NextResponse.json(
      { error: "Invalid request origin" },
      { status: 403 },
    );
  const path = (await params).all.join("/");
  const response = NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
  if (path === "sign-out") {
    response.cookies.delete(teacherCookie);
    return response;
  }
  if (path !== "sign-in/email" && path !== "change-password")
    return new NextResponse(null, { status: 404 });
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
    const key = createHash("sha256")
      .update("auth:" + ip)
      .digest("hex");
    if (await rateLimited(key, 3, 10))
      return NextResponse.json(
        { error: "Try again shortly" },
        { status: 429, headers: { "X-Retry-After": "10" } },
      );
    const body = await req.json().catch(() => null);
    const auth = teacherAuth();
    let credentials;
    if (path === "change-password") {
      const teacher = await currentTeacher();
      const input = change.safeParse(body);
      if (!teacher || !input.success) return denied();
      const verified = await authenticate(
        teacher.email,
        input.data.currentPassword,
      );
      if (verified?.uid !== teacher.id) return denied();
      await auth.updateUser(teacher.id, { password: input.data.newPassword });
      credentials = await authenticate(teacher.email, input.data.newPassword);
    } else {
      const input = login.safeParse(body);
      if (!input.success) return denied();
      credentials = await authenticate(input.data.email, input.data.password);
    }
    if (!credentials) return denied();
    const maxAge = 7 * 86400;
    const cookie = await auth.createSessionCookie(credentials.idToken, {
      expiresIn: maxAge * 1000,
    });
    response.cookies.set(teacherCookie, cookie, {
      maxAge,
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: req.nextUrl.protocol === "https:",
    });
    return response;
  } catch (error) {
    console.error(
      "teacher_auth_failed",
      error instanceof Error && "code" in error ? error.code : "unknown",
    );
    return NextResponse.json({ error: "Sign-in unavailable" }, { status: 503 });
  }
}
