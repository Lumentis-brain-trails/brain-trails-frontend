/**
 * The second factor (backend `app/auth/mfa.py`, plan V6 sprint 9): a code from an app on
 * the person's phone, asked after the password.
 *
 * Anyone may turn it on. Where the backend requires it (`mfa: "required"`), an account
 * that can open somebody else's data has one page until it is on (`SECURITY_PATH`): the
 * shell leads there, and so does any call refused with `mfa_setup_required`.
 */
import { useMutation } from "@tanstack/react-query";
import { api, SECURITY_PATH } from "@/lib/api";
import type { components } from "@/lib/api-types";

export { SECURITY_PATH };

export type MfaSetup = components["schemas"]["MfaSetupOut"];
type Codes = components["schemas"]["RecoveryCodesOut"];
type Standing = components["schemas"]["MfaOut"];

/** The address an account that owes its second factor belongs to, or null to stay. */
export function mfaRedirect(
  mfa: string | null | undefined,
  pathname: string
): string | null {
  return mfa === "required" && pathname !== SECURITY_PATH
    ? SECURITY_PATH
    : null;
}

/**
 * The QR code as an image's address. The backend draws it as inline SVG, which carries
 * no namespace; a file of its own needs one or the browser shows nothing.
 */
export function qrImage(svg: string): string {
  const alone = /\sxmlns=/.test(svg)
    ? svg
    : svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  return `data:image/svg+xml,${encodeURIComponent(alone)}`;
}

/** The secret in groups of four, as it is copied from a screen to a phone by hand. */
export function inFours(secret: string): string {
  return secret.replace(/(.{4})(?=.)/g, "$1 ");
}

export function useMfaSetup() {
  return useMutation({
    mutationFn: (password: string) =>
      api.post<MfaSetup>("auth/mfa/setup", { password }),
  });
}

/** `confirm` turns it on with the first code; `recovery` replaces the spare codes. */
export function useMfaCodes(which: "confirm" | "recovery") {
  return useMutation({
    mutationFn: async (code: string) =>
      (await api.post<Codes>(`auth/mfa/${which}`, { code })).recovery_codes,
  });
}

export function useMfaOff() {
  return useMutation({
    mutationFn: async (code: string) =>
      (await api.post<Standing>("auth/mfa/off", { code })).mfa,
  });
}
