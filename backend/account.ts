import { fields, requireThat } from "./stay.ts";

export const recoveryLifetimeMs = 30 * 86400000;
type Challenge = { password: string; otp: string };
export function challenge(
  body: Record<string, unknown>,
  reset = false,
): Challenge {
  fields(body, reset ? "user password otp recovery" : "password otp");
  const { password, otp } = body;
  requireThat(
    typeof password === "string" &&
      password.trim().length >= 16 &&
      password.length <= 128 &&
      typeof otp === "string" &&
      /^\d{6}$/.test(otp),
    422,
    "Use a 16-128 character passphrase and a fresh six-digit code",
  );
  if (reset)
    requireThat(
      typeof body.recovery === "string" && /^[\w-]{43}$/.test(body.recovery),
      422,
      "Check your recovery code",
    );
  return { password, otp };
}
