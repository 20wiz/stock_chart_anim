/**
 * Git Bash(Windows)에서 `BASE_PATH=/` 가 MSYS 루트(예: Program Files/Git)로
 * 치환되어 넘어오는 경우가 있어, Vite `base`는 웹 루트 `/`로 정규화한다.
 * @see https://github.com/git-for-windows/git/wiki/FAQ#some-native-windows-programs-dont-find-bashs-path-translation-convincing
 */
export function normalizeViteBasePath(raw: string): string {
  const s = raw.trim();
  if (!s) {
    return "/";
  }

  const posix = s.replace(/\\/g, "/");
  if (/program\s+files/i.test(posix) && /\/git(\/|$)/i.test(posix)) {
    return "/";
  }

  if (s === "//") {
    return "/";
  }

  let out = posix.startsWith("/") ? posix : `/${posix}`;
  if (out.length > 1 && !out.endsWith("/")) {
    out += "/";
  }
  return out;
}
