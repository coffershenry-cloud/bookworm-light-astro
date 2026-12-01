
import redirects from "./blogger-redirects.json";

const CANONICAL_ORIGIN = "https://www.inkglobe.com";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    // 1. Redirect old Blogger URLs to their new Astro article URLs.
    const destination = redirects[pathname];

    if (destination) {
      const target = new URL(destination, CANONICAL_ORIGIN);

      // Remove Blogger's mobile-view parameter.
      target.searchParams.delete("m");

      // Enforce trailing slashes on article URLs.
      if (
        target.pathname.startsWith("/blog/") &&
        !target.pathname.endsWith("/")
      ) {
        target.pathname += "/";
      }

      return Response.redirect(target.toString(), 301);
    }

    // 2. Remove Blogger's mobile-view parameter from other URLs.
    if (url.searchParams.has("m")) {
      url.searchParams.delete("m");
    }

    // 3. Normalize the production domain to HTTPS and www.
    if (
      url.hostname === "inkglobe.com" ||
      url.hostname === "www.inkglobe.com"
    ) {
      const canonicalUrl = new URL(
        url.pathname + url.search,
        CANONICAL_ORIGIN
      );

      if (url.origin !== CANONICAL_ORIGIN) {
        return Response.redirect(canonicalUrl.toString(), 301);
      }
    }

    // 4. Normalize the main blog listing.
    if (pathname === "/blog") {
      url.pathname = "/blog/";
      return Response.redirect(url.toString(), 301);
    }

    // 5. Normalize individual blog article URLs.
    if (
      pathname.startsWith("/blog/") &&
      !pathname.endsWith("/")
    ) {
      url.pathname = `${pathname}/`;
      return Response.redirect(url.toString(), 301);
    }

    // 6. Redirect URLs whose mobile parameter was removed.
    const originalUrl = new URL(request.url);

    if (url.search !== originalUrl.search) {
      return Response.redirect(url.toString(), 301);
    }

    // 7. Serve the requested page or asset.
    return env.ASSETS.fetch(request);
  },
};
