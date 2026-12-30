

import redirects from "./blogger-redirects.json";

const CANONICAL_ORIGIN = "https://www.inkglobe.com";

const CONTACT_INBOX = "inkglobe.ops@gmail.com";
const PARTNERSHIP_INBOX = "derrickatcj.inc@gmail.com";
const SENDER = "InkGlobe Website <website@inkglobe.com>";

const ARTICLE_SLUG_REDIRECTS = {
  "/blog/4-best-business-automation-software-for":
    "/blog/best-business-automation-software-small-businesses-2027/",

  "/blog/4-best-business-automation-software-for/":
    "/blog/best-business-automation-software-small-businesses-2027/",
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function clean(value, maxLength = 6000) {
  return String(value ?? "").trim().slice(0, maxLength);
}

function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => {
    const replacements = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return replacements[character];
  });
}

async function sendWebsiteEmail(env, { to, subject, replyTo, text }) {
  if (!env.RESEND_API_KEY) {
    throw new Error("Email delivery has not been configured.");
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: SENDER,
      to: [to],
      subject,
      reply_to: replyTo,
      text,
      html: `<div style="font-family:Arial,sans-serif;line-height:1.7;color:#172334">
        <h2 style="color:#263f29">${escapeHtml(subject)}</h2>
        <div style="white-space:pre-wrap">${escapeHtml(text)}</div>
        <hr style="border:0;border-top:1px solid #e5e7eb;margin:24px 0">
        <p style="font-size:12px;color:#667085">Sent through the InkGlobe website.</p>
      </div>`,
    }),
  });

  if (!response.ok) {
    const details = await response.text();
    console.error("Email provider error:", response.status, details);
    throw new Error("The email service could not deliver your message.");
  }
}

async function handleForm(request, env, type) {
  const origin = request.headers.get("Origin");

  if (
    origin &&
    origin !== "https://www.inkglobe.com" &&
    origin !== "https://inkglobe.com"
  ) {
    return jsonResponse({ success: false, message: "Request not allowed." }, 403);
  }

  if (request.method !== "POST") {
    return jsonResponse({ success: false, message: "Method not allowed." }, 405);
  }

  let data;

  try {
    data = await request.json();
  } catch {
    return jsonResponse({ success: false, message: "Invalid form submission." }, 400);
  }

  // Quietly accept bot submissions without sending email.
  if (clean(data.website, 300)) {
    return jsonResponse({ success: true });
  }

  const email = clean(data.email, 254);
  const message = clean(data.message, 6000);

  if (!validEmail(email)) {
    return jsonResponse({ success: false, message: "Please enter a valid email address." }, 400);
  }

  if (message.length < (type === "contact" ? 10 : 20)) {
    return jsonResponse({ success: false, message: "Please provide a little more detail in your message." }, 400);
  }

  let to;
  let subject;
  let replyTo;
  let body;

  if (type === "contact") {
    const enquirySubject = clean(data.subject, 180);

    if (!enquirySubject) {
      return jsonResponse({ success: false, message: "Please enter a subject." }, 400);
    }

    to = CONTACT_INBOX;
    subject = `Website enquiry: ${enquirySubject}`;
    replyTo = email;
    body = [
      "GENERAL CONTACT ENQUIRY",
      "",
      `Sender email: ${email}`,
      `Subject: ${enquirySubject}`,
      "",
      "Message:",
      message,
    ].join("\n");
  } else {
    const name = clean(data.name, 120);
    const company = clean(data.company, 160);
    const companyWebsite = clean(data.companyWebsite, 300);
    const partnershipType = clean(data.partnershipType, 120);

    if (!name || !company || !partnershipType) {
      return jsonResponse({ success: false, message: "Please complete all required fields." }, 400);
    }

    if (
      companyWebsite &&
      !/^https?:\/\/[^\s]+$/i.test(companyWebsite)
    ) {
      return jsonResponse({ success: false, message: "Please enter a valid company website URL." }, 400);
    }

    to = PARTNERSHIP_INBOX;
    subject = `Partnership enquiry: ${company}`;
    replyTo = email;
    body = [
      "NEW INKGLOBE PARTNERSHIP ENQUIRY",
      "",
      `Contact name: ${name}`,
      `Company: ${company}`,
      `Business email: ${email}`,
      `Company website: ${companyWebsite || "Not provided"}`,
      `Partnership interest: ${partnershipType}`,
      "",
      "Proposal:",
      message,
    ].join("\n");
  }

  try {
    await sendWebsiteEmail(env, {
      to,
      subject,
      replyTo,
      text: body,
    });

    return jsonResponse({ success: true });
  } catch (error) {
    console.error("Website form delivery failed:", error);

    return jsonResponse(
      {
        success: false,
        message: "We couldn't send your message right now. Please try again shortly.",
      },
      503,
    );
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    if (pathname === "/api/contact" || pathname === "/api/partnership") {
      return handleForm(
        request,
        env,
        pathname === "/api/contact" ? "contact" : "partnership",
      );
    }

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
      const target = new URL(correctedArticlePath, CANONICAL_ORIGIN);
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
