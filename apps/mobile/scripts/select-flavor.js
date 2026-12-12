const fs = require("fs");
const path = require("path");

const flavor = process.argv[2] === "admin" ? "admin" : "customer";
const src = path.join(__dirname, "..", `capacitor.config.${flavor}.json`);
const dst = path.join(__dirname, "..", "capacitor.config.json");
fs.copyFileSync(src, dst);
console.log(`Selected Capacitor Android config: ${flavor}`);
