
import redirects from "./blogger-redirects.json";

const CANONICAL_ORIGIN = "https://www.inkglobe.com";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    // Send mapped legacy URLs directly to the canonical HTTPS destination.
    const destination = redirects[pathname];

    if (destination) {
      const target = new URL(destination, CANONICAL_ORIGIN);

      if (
        target.pathname.startsWith("/blog/") &&
        !target.pathname.endsWith("/")
      ) {
        target.pathname += "/";
      }

      if (!target.search && url.search) {
        target.search = url.search;
      }

      return Response.redirect(target.toString(), 301);
    }

    // Normalize the domain and protocol.
    const target = new URL(url.pathname + url.search, CANONICAL_ORIGIN);

    if (target.pathname === "/blog") {
      target.pathname = "/blog/";
    }

    if (
      target.pathname.startsWith("/blog/") &&
      !target.pathname.endsWith("/")
    ) {
      target.pathname += "/";
    }

    if (url.origin !== CANONICAL_ORIGIN ||
        target.pathname !== pathname) {
      return Response.redirect(target.toString(), 301);
    }

    return env.ASSETS.fetch(request);
  },
};

