import redirects from "./blogger-redirects.json";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    // 1. Handle old Blogger URLs and other explicitly defined redirects.
    const destination = redirects[pathname];

    if (destination) {
      const target = new URL(destination, url.origin);

      // Keep blog article URLs consistent with Astro's trailing-slash setting.
      if (
        target.pathname.startsWith("/blog/") &&
        !target.pathname.endsWith("/")
      ) {
        target.pathname += "/";
      }

      // Preserve query parameters from the original request.
      if (!target.search && url.search) {
        target.search = url.search;
      }

      return Response.redirect(target.toString(), 301);
    }

    // 2. Normalize the main blog listing route.
    if (pathname === "/blog") {
      url.pathname = "/blog/";
      return Response.redirect(url.toString(), 301);
    }

    // 3. Normalize individual blog article URLs.
    if (
      pathname.startsWith("/blog/") &&
      !pathname.endsWith("/")
    ) {
      url.pathname = `${pathname}/`;
      return Response.redirect(url.toString(), 301);
    }

    // 4. Leave assets, API routes and all other requests untouched.
    return env.ASSETS.fetch(request);
  },
};
