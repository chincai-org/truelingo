import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";

const port = Number(process.env.PORT ?? 4173);
const distRoot = resolve(process.cwd(), "dist");
const prefix = "/truelingo";

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

function resolveFile(pathname) {
  let relativePath = pathname;

  if (relativePath === prefix || relativePath.startsWith(`${prefix}/`)) {
    relativePath = relativePath.slice(prefix.length) || "/";
  }

  const decoded = decodeURIComponent(relativePath);
  const candidate = normalize(join(distRoot, decoded));
  if (!candidate.startsWith(distRoot)) {
    return null;
  }

  if (decoded.endsWith("/")) {
    return join(candidate, "index.html");
  }

  return candidate;
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://${request.headers.host}`);
  let file = resolveFile(url.pathname);

  if (file === null) {
    response.writeHead(403).end("Forbidden");
    return;
  }

  try {
    const info = await stat(file);
    if (info.isDirectory()) {
      file = join(file, "index.html");
    }
  } catch {
    response.writeHead(404).end("Not found");
    return;
  }

  const type = contentTypes[extname(file)] ?? "application/octet-stream";
  response.writeHead(200, {
    "Content-Type": type,
    "Cache-Control": file.endsWith("sw.js") ? "no-cache" : "public, max-age=60",
  });
  createReadStream(file).pipe(response);
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Test server: http://127.0.0.1:${port}/`);
  console.log(`Subpath:     http://127.0.0.1:${port}${prefix}/`);
});
