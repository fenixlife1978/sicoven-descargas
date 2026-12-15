// Secure streaming proxy for private GitHub Release assets.
// The GitHub token stays on the server and is never sent to visitors.
const { Readable } = require("node:stream");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const rawId = Array.isArray(req.query.asset_id) ? req.query.asset_id[0] : req.query.asset_id;
  if (!rawId || !/^[0-9]+$/.test(String(rawId))) {
    return res.status(400).json({ error: "Identificador de instalador no válido." });
  }

  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    return res.status(503).json({ error: "El servicio de descargas aún no está configurado." });
  }

  try {
    const upstream = await fetch(
      "https://api.github.com/repos/fenixlife1978/sicoven-descargas/releases/assets/" + rawId,
      {
        method: req.method,
        redirect: "follow",
        headers: {
          Accept: "application/octet-stream",
          Authorization: "Bearer " + token,
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "SICOVEN-Downloads-Portal"
        }
      }
    );

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => "");
      return res.status(upstream.status === 404 ? 404 : 502).json({
        error: "No fue posible obtener el instalador solicitado.",
        detail: detail.slice(0, 180)
      });
    }

    res.statusCode = 200;
    res.setHeader("Content-Type", upstream.headers.get("content-type") || "application/octet-stream");
    res.setHeader("Content-Disposition", upstream.headers.get("content-disposition") || 'attachment; filename="SICOVEN-Setup.exe"');
    const length = upstream.headers.get("content-length");
    if (length) res.setHeader("Content-Length", length);
    if (req.method === "HEAD") return res.end();
    if (!upstream.body) return res.status(502).end();
    Readable.fromWeb(upstream.body).pipe(res);
  } catch (error) {
    if (!res.headersSent) {
      res.status(502).json({ error: "Servicio de descargas temporalmente no disponible." });
    } else {
      res.destroy(error);
    }
  }
};
