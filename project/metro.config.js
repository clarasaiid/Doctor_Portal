const { getDefaultConfig } = require("expo/metro-config");
const { withRorkMetro } = require("@rork-ai/toolkit-sdk/metro");

const config = getDefaultConfig(__dirname);
const final = withRorkMetro(config);

// Fix: Hermes on web causes 500 + application/json MIME. Strip hermes for platform=web.

function stripHermesFromWebUrl(url) {
  if (!url || !url.includes("platform=web") || !url.includes("transform.engine=hermes")) return url;
  try {
    const u = new URL(url, "http://localhost");
    u.searchParams.delete("transform.engine");
    u.searchParams.delete("unstable_transformProfile");
    u.searchParams.delete("transform.bytecode");
    return url.startsWith("/") ? u.pathname + (u.search || "") : u.toString();
  } catch {
    return url;
  }
}

const origRewrite = final.server?.rewriteRequestUrl;
final.server = { ...final.server };
final.server.rewriteRequestUrl = (url) => stripHermesFromWebUrl(origRewrite ? origRewrite(url) : url);

// enhanceMiddleware runs first: modify req.url before processRequest so the bundle
// handler never sees transform.engine=hermes (rewriteRequestUrl can be skipped for some paths).
const origEnhance = final.server.enhanceMiddleware;
final.server.enhanceMiddleware = (middleware, metroServer) => {
  const wrapped = (req, res, next) => {
    if (req?.url) req.url = stripHermesFromWebUrl(req.url);
    return middleware(req, res, next);
  };
  return origEnhance ? origEnhance(wrapped, metroServer) : wrapped;
};

module.exports = final;
