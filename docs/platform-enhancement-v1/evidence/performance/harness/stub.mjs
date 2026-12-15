// Local stand-in for Supabase during performance runs: answers every call instantly, no data.
import http from "node:http";
http.createServer((req, res) => {
  res.setHeader("content-type", "application/json");
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-headers", "*");
  if (req.method === "OPTIONS") return res.end();
  if (req.url.startsWith("/auth/v1/user")) { res.statusCode = 401; return res.end('{"message":"no session"}'); }
  if (req.url.startsWith("/rest/v1/")) return res.end("[]");
  res.end("{}");
}).listen(54321);
