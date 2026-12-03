// Writes public/sitemap.xml from src/routes.ts. SITE_URL sets the domain (default https://manacurrent.in).
import { readFileSync, writeFileSync } from "node:fs";

const site = (process.env.SITE_URL || process.env.VITE_SITE_URL || "https://manacurrent.in").replace(/\/$/, "");
const paths = [...readFileSync("src/routes.ts", "utf8").matchAll(/:\s*"(\/[^"]*)"/g)].map((m) => m[1]);
const today = new Date().toISOString().slice(0, 10);
const priority = (p) => (p === "/" ? "1.0" : /calculator|tariff/.test(p) ? "0.9" : "0.5");
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((p) => `  <url><loc>${site}${p}</loc><lastmod>${today}</lastmod><priority>${priority(p)}</priority></url>`).join("\n")}
</urlset>
`;
writeFileSync("public/sitemap.xml", xml);
const robots = readFileSync("public/robots.txt", "utf8").replace(/Sitemap: .*/, `Sitemap: ${site}/sitemap.xml`);
writeFileSync("public/robots.txt", robots);
console.log(`sitemap.xml: ${paths.length} URLs on ${site}`);
