import { repositoryUrlFromPagePath } from "@t3tools/source-control-core/shared/definition";

// Only the new routes use this stricter fallback; legacy page recognition remains unchanged.
const REPOSITORY_EXTRA_PAGE_PATH =
  /^\/([^/]+\/[^/]+)\/(?:stack|runs|search|find|community|contribute|codespaces|new|upload|delete|fork|insights|custom-properties|attestations|pkgs|queue|rules|contributors|archive|tarball|zipball|releases\.atom|tags\.atom)(?:\/|$)/u;
const RESERVED_PAGE_OWNERS = new Set([
  "orgs",
  "organizations",
  "enterprises",
  "settings",
  "marketplace",
  "sponsors",
  "apps",
  "topics",
  "collections",
  "users",
  "pulls",
  "issues",
  "search",
  "find",
  "community",
  "contribute",
  "codespaces",
  "new",
  "upload",
  "delete",
  "fork",
  "insights",
  "custom-properties",
  "attestations",
  "features",
  "login",
  "signup",
  "account",
  "explore",
  "trending",
  "notifications",
  "dashboard",
  "about",
  "pricing",
]);

export function forkRepositoryUrlForPage(
  url: URL,
  isRepositoryPath: (repository: string) => boolean,
): string | null {
  const repository = REPOSITORY_EXTRA_PAGE_PATH.exec(url.pathname)?.[1];
  if (!repository || !isRepositoryPath(repository)) return null;
  const owner = repository.split("/")[0];
  if (!owner || RESERVED_PAGE_OWNERS.has(owner.toLowerCase())) return null;
  return repositoryUrlFromPagePath(url, REPOSITORY_EXTRA_PAGE_PATH);
}
