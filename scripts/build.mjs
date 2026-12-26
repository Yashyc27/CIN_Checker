import fs from "node:fs";
import path from "node:path";
import { stripTypeScriptTypes } from "node:module";

const root = process.cwd();
const dist = path.join(root, "dist");

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, "src", "lib"), { recursive: true });

const html = fs
  .readFileSync(path.join(root, "index.html"), "utf8")
  .replace('src="./src/main.ts"', 'src="./src/main.js"');
fs.writeFileSync(path.join(dist, "index.html"), html);
fs.copyFileSync(path.join(root, "src", "styles.css"), path.join(dist, "src", "styles.css"));

for (const rel of ["src/lib/identifierParser.ts", "src/main.ts"]) {
  const tsSource = fs.readFileSync(path.join(root, rel), "utf8");
  const jsSource = stripTypeScriptTypes(tsSource, { mode: "strip" }).replace(
    /from\s+["'](.+?)\.ts["']/g,
    'from "$1.js"',
  );
  fs.writeFileSync(path.join(dist, rel.replace(/\.ts$/, ".js")), jsSource);
}

console.log("Built static bundle to dist/");
