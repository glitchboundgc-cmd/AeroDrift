const base = "http://localhost:3000";
const html = await (await fetch(base)).text();
const links = html.match(/<link[^>]+rel="[^"]*icon[^"]*"[^>]*>/gi) || [];
console.log("ICON LINKS");
for (const link of links) console.log(link);

for (const path of ["/favicon.ico", "/icon.png", "/apple-icon.png"]) {
  const response = await fetch(`${base}${path}`);
  const body = Buffer.from(await response.arrayBuffer());
  console.log(path, response.status, response.headers.get("content-type"), `${body.length} bytes`, body.subarray(0, 8).toString("hex"));
}
