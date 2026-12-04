"use strict";

const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const output = path.join(root, ".wrangler", "atlas-assets");
const directories = ["dist", "research", "physics", "docs"];
const pages = fs.readdirSync(root).filter(name => name.endsWith(".html"));
const files = [...pages, "README.md", "DATA_NOTES.md", "SOURCE_AUDIT.md"];

// Rebuild the deployment folder so removed plates and pages cannot survive a rebuild.
fs.rmSync(output, {recursive:true, force:true});
fs.mkdirSync(output, {recursive:true});
for (const name of [...directories, ...files]) {
  fs.cpSync(path.join(root, name), path.join(output, name), {recursive:true});
}
console.log("Prepared " + pages.length + " Atlas pages, their assets, sources and downloads.");
