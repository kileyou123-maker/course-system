import { readFile, writeFile, mkdir } from "node:fs/promises";
import { buildPublicCatalog } from "../src/catalog.js";

const input = new URL("../../server/seed_history.json", import.meta.url);
const directory = new URL("../src/generated/", import.meta.url);
const output = new URL("public-catalog.json", directory);
const catalog = buildPublicCatalog(JSON.parse(await readFile(input, "utf8")));
await mkdir(directory, { recursive: true });
await writeFile(output, JSON.stringify(catalog));
console.log(`Built read-only public course snapshot: ${catalog.courses.length} records across ${catalog.meta.semesters.length} semesters`);
