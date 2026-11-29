

import redirects from "./blogger-redirects.json";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Preserve existing Blogger redirects.
    const destination = redirects[url.pathname];

    if (destination) {
      return Response.redirect(
        new URL(destination, url.origin).toString(),
        301
      );
    }

    // Redirect blog URLs without trailing slashes.
    if (
      url.pathname.startsWith("/blog/") &&
      !url.pathname.endsWith("/")
    ) {
      url.pathname += "/";
      return Response.redirect(url.toString(), 301);
    }

    return env.ASSETS.fetch(request);
  }
};
