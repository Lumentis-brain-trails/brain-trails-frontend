/** Browser-side API client: everything goes through the same-origin BFF. */

export interface ApiError {
  code: string;
  message: string;
}

export class ApiRequestError extends Error {
  constructor(
    public status: number,
    public error: ApiError
  ) {
    super(error.message);
  }
}

/**
 * A 401 `unauthorized` from the BFF means the session is gone, not that the call was
 * wrong: the access token ran out and nothing renews it, because the person did not ask
 * to stay signed in or the backend says that sign-in is over (`src/lib/session.ts`; a
 * renewal that could not be asked is a 503, never this). Other 401s, such as
 * `invalid_credentials` for a wrong password, are the caller's to show.
 */
function isSessionLost(path: string, status: number, error: ApiError): boolean {
  return (
    status === 401 &&
    error.code === "unauthorized" &&
    path.startsWith("/api/backend/")
  );
}

/**
 * Send the visitor to sign in again and back here afterwards, as the middleware does on
 * navigation. A page left open past the cookie's lifetime never navigates, so without
 * this every call (the builder's autosave included) fails with the raw backend message.
 */
function redirectToLogin(): void {
  if (typeof window === "undefined") return;
  const { pathname, search } = window.location;
  if (pathname === "/login") return;
  const login = new URLSearchParams({ from: pathname + search });
  // A full load on purpose: no router out here, and the cache of the lost session goes.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/login?${login}`);
}

/** The one page of an account that owes its second factor (`src/lib/mfa.ts`). */
export const SECURITY_PATH = "/account/security";

/**
 * Lead an account the backend refuses until its second factor is on (403
 * `mfa_setup_required`) to the page where it is set up. The shell does the same from
 * `GET /auth/me`; this is for a page that was open when the rule came into force.
 */
function redirectToSetup(): void {
  if (typeof window === "undefined") return;
  if (window.location.pathname === SECURITY_PATH) return;
  window.location.assign(SECURITY_PATH);
}

/**
 * How many things on the page asked not to be thrown away by that full load. While any
 * does, a lost sign-in redirects nobody: every call fails like any other, and the one
 * that asked says what happened when it is ready to.
 */
let stays = 0;

/**
 * Keep the visitor on the page through a lost sign-in, until the returned function is
 * called. For a screen in the middle of something a full page load would destroy (a
 * training session being played): not only its own writes, any call the page makes
 * meanwhile (the next exercise's files, a query asked again, a usage batch) would
 * otherwise take the person to the sign-in page under their feet.
 */
export function stayOnLostSignIn(): () => void {
  stays += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    stays -= 1;
  };
}

/**
 * Whether an error is the sign-in having gone (the 401 `unauthorized` described above),
 * for a caller that asked to be told (`lostSignIn: "throw"`) and now has to say so.
 */
export function isSignInLost(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    error.status === 401 &&
    error.error.code === "unauthorized"
  );
}

/** How one call is made, whatever its method. */
export interface CallOptions {
  /**
   * What a lost sign-in does. By default the visitor is sent to sign in again, with a
   * full page load. A caller holding work that such a load would throw away (a training
   * session being saved) asks for `"throw"`: the error reaches it like any other, and
   * it is the caller's to say what happened and to keep the work.
   */
  lostSignIn?: "redirect" | "throw";
  /** Gives the call up when it fires: a deadline, a screen that is gone. */
  signal?: AbortSignal;
  /**
   * Lets the request outlive the page (a save sent as the page goes away). The browser
   * allows such requests about 64 KB in all, so only for a small body.
   */
  keepalive?: boolean;
}

/** One call, answered or thrown: what every method below is made of. */
async function send(
  path: string,
  init?: RequestInit,
  options: CallOptions = {}
): Promise<Response> {
  const response = await fetch(path, {
    ...init,
    ...(options.signal ? { signal: options.signal } : {}),
    ...(options.keepalive ? { keepalive: true } : {}),
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) {
    let error: ApiError = { code: "unknown", message: response.statusText };
    try {
      const body = await response.json();
      if (body?.error) error = body.error;
    } catch {
      /* non-JSON error body */
    }
    if (
      options.lostSignIn !== "throw" &&
      stays === 0 &&
      isSessionLost(path, response.status, error)
    )
      redirectToLogin();
    if (stays === 0 && error.code === "mfa_setup_required") redirectToSetup();
    throw new ApiRequestError(response.status, error);
  }
  return response;
}

async function request<T>(
  path: string,
  init?: RequestInit,
  options: CallOptions = {}
): Promise<T> {
  const response = await send(path, init, options);
  // 204 No Content (e.g. storing a session's plan) has no body to parse.
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

/** Per-call options for writes. */
export interface WriteOptions extends CallOptions {
  /**
   * Optimistic concurrency: the revision the caller last saw. The backend answers 409
   * `conflict` when the object changed since (e.g. an experiment draft edited in two
   * tabs, plan V3 decision V3-0004).
   */
  ifMatch?: string | number;
}

function write<T>(
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body: unknown,
  options: WriteOptions = {}
): Promise<T> {
  return request<T>(
    `/api/backend/${path}`,
    {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers:
        options.ifMatch === undefined
          ? undefined
          : { "If-Match": String(options.ifMatch) },
    },
    options
  );
}

/** What a sign-in may carry besides the address and the password. */
export interface SignInOptions {
  /** The second factor's, asked for with a 401 `mfa_code_required`. */
  code?: string;
  /**
   * Stay signed in on this browser: the server keeps a second cookie that renews the
   * first (`src/lib/session.ts`). Without it the sign-in ends with the access token.
   */
  keepSignedIn?: boolean;
}

/** A page of a list, as the backend pages every list (`X-Next-Cursor`). */
export interface Page<T> {
  items: T[];
  next: string | null;
}

export const api = {
  get: <T>(path: string) => request<T>(`/api/backend/${path}`),
  /** One page of a paged list, with the cursor of the next one: null at the end. */
  page: async <T>(path: string): Promise<Page<T>> => {
    const response = await send(`/api/backend/${path}`);
    return {
      items: (await response.json()) as T[],
      next: response.headers.get("x-next-cursor"),
    };
  },
  post: <T>(path: string, body?: unknown, options?: WriteOptions) =>
    write<T>("POST", path, body, options),
  put: <T>(path: string, body?: unknown, options?: WriteOptions) =>
    write<T>("PUT", path, body, options),
  patch: <T>(path: string, body?: unknown, options?: WriteOptions) =>
    write<T>("PATCH", path, body, options),
  /** For `signIn` (`src/lib/account.ts`), which keeps whose sign-in it is. */
  login: (
    email: string,
    password: string,
    { code, keepSignedIn = false }: SignInOptions = {}
  ) =>
    request<{ status: string; account?: string | null }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email,
        password,
        ...(code ? { code } : {}),
        ...(keepSignedIn ? { keep_signed_in: true } : {}),
      }),
    }),
  delete: <T>(path: string, body?: unknown, options?: WriteOptions) =>
    write<T>("DELETE", path, body, options),
  logout: () =>
    request<{ status: string }>("/api/auth/logout", { method: "POST" }),
};
