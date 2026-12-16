import type { APIRequestContext, APIResponse } from "@playwright/test";

const origin =
  "http://localhost:" + (process.env.CLASSROOM_TEST_PORT ?? "3000");

/**
 * Signs the test teacher in. The sign-in route allows 3 sign-ins per 10 seconds
 * from one address, and every test runs from localhost, so a quick run of
 * specs can hit that limit; wait as long as the server asks and try again.
 */
export async function signInTeacher(
  client: APIRequestContext,
): Promise<APIResponse> {
  for (let attempt = 0; ; attempt++) {
    const response = await client.post("/api/auth/sign-in/email", {
      headers: { Origin: origin },
      data: {
        email: process.env.TEACHER_EMAIL,
        password: process.env.TEACHER_PASSWORD,
      },
    });
    if (response.status() !== 429 || attempt >= 4) return response;
    const wait = Number(response.headers()["x-retry-after"]) || 10;
    await new Promise((done) => setTimeout(done, (wait + 1) * 1000));
  }
}
