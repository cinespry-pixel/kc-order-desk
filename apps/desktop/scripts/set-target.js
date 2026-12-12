const fs = require("fs");
const path = require("path");

const target = process.argv[2] === "customer" ? "customer" : "admin";
fs.writeFileSync(
  path.join(__dirname, "..", "target.json"),
  JSON.stringify({ target }, null, 2)
);
console.log(`Configured desktop target: ${target}`);
