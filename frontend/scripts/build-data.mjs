/**
 * Copy the hospital records, coverage rows and care rules from the backend into the
 * site, so finding care never waits for a server.
 *
 *   npm run data
 *
 * To publish a real dataset, export it in the same shape and run:
 *   npm run data -- --facilities=path.json --coverage=path.json --real --source="Name, date"
 * Leaving out --real keeps the "Sample data" label on every screen.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const backend = path.resolve(root, "../backend");
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, "").split("=");
    return [k, v.join("=") || true];
  }),
);
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const write = (file, value) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), JSON.stringify(value));
};

const facilities = read(args.facilities ?? path.join(backend, "fixtures/mock_gold_facility_trust.json"));
const coverage = read(args.coverage ?? path.join(backend, "fixtures/mock_gold_pin_desert.json"));
if (args.real && !args.source) throw new Error("--real needs --source, so the site can say where data came from.");

write("public/data/hospitals.json", facilities);
write("public/data/coverage.json", coverage);
write("data/care-rules.json", read(path.join(backend, "app/shared/care_rules.json")));
write("data/meta.json", {
  sample: !args.real,
  source: args.source ?? null,
  hospitals: facilities.length,
  recordDate: facilities.map((f) => f.last_updated).sort().at(-1),
});
console.log(`${facilities.length} hospitals, ${coverage.length} coverage rows, sample: ${!args.real}`);
