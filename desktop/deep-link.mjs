export function getSafeCallbackPath(value) {
  if (
    typeof value !== "string"
    || !value.startsWith("/")
    || value.startsWith("//")
    || value.includes("\\")
    || /[\u0000-\u001f]/.test(value)
  ) {
    return "/Account";
  }

  const baseUrl = new URL("https://aerodrift.invalid");
  const callbackUrl = new URL(value, baseUrl);
  if (callbackUrl.origin !== baseUrl.origin) return "/Account";

  return `${callbackUrl.pathname}${callbackUrl.search}${callbackUrl.hash}`;
}

export function parseDesktopAuthLink(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  const provider = url.searchParams.get("provider") || "";
  const validState = /^[a-f\d]{8}-[a-f\d]{4}-[1-8][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(state);

  if (
    url.protocol !== "aerodrift:"
    || url.hostname !== "auth"
    || (url.pathname !== "" && url.pathname !== "/")
    || !/^[\w-]{40,50}$/.test(code)
    || !validState
    || (provider !== "google" && provider !== "credentials")
  ) {
    return null;
  }

  return { code, state, provider };
}
