

import redirects from "./blogger-redirects.json";

const CANONICAL_ORIGIN = "https://www.inkglobe.com";

const ARTICLE_SLUG_REDIRECTS = {
  "/blog/4-best-business-automation-software-for":
    "/blog/best-business-automation-software-small-businesses-2027/",

  "/blog/4-best-business-automation-software-for/":
    "/blog/best-business-automation-software-small-businesses-2027/",
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    // Retire obsolete Blogger feeds and comment feeds.
    if (
      pathname.startsWith("/feeds/") ||
      pathname.startsWith("/feeds")
    ) {
      return new Response("Gone", {
        status: 410,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "public, max-age=86400",
        },
      });
    }

    // Permanently redirect the old truncated automation article URL.
    const correctedArticlePath = ARTICLE_SLUG_REDIRECTS[pathname];

    if (correctedArticlePath) {
      const target = new URL(
        correctedArticlePath,
        CANONICAL_ORIGIN,
      );

      target.search = url.search;

      return Response.redirect(target.toString(), 301);
    }

    // Redirect mapped Blogger URLs to their current article URLs.
    const destination = redirects[pathname];

    if (destination) {
      const target = new URL(destination, CANONICAL_ORIGIN);

      if (
        target.pathname.startsWith("/blog/") &&
        !target.pathname.endsWith("/")
      ) {
        target.pathname += "/";
      }

      // Do not carry Blogger mobile parameters into the new URL.
      for (const [key, value] of url.searchParams) {
        if (key !== "m") {
          target.searchParams.append(key, value);
        }
      }

      return Response.redirect(target.toString(), 301);
    }

    // Normalize domain, protocol and article trailing slashes.
    const target = new URL(
      url.pathname + url.search,
      CANONICAL_ORIGIN,
    );

    if (target.pathname === "/blog") {
      target.pathname = "/blog/";
    }

    if (
      target.pathname.startsWith("/blog/") &&
      !target.pathname.endsWith("/")
    ) {
      target.pathname += "/";
    }

    if (
      url.origin !== CANONICAL_ORIGIN ||
      target.pathname !== pathname
    ) {
      return Response.redirect(target.toString(), 301);
    }

    return env.ASSETS.fetch(request);
  },
};
