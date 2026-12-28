const Database = require("better-sqlite3");
const db = new Database("data/findhope.sqlite", { readonly: true, fileMustExist: true });
console.log("Integrity:", db.pragma("integrity_check", { simple: true }));
console.log("Tables:");
db.prepare("SELECT name FROM sqlite_master WHERE type = ? ORDER BY name").all("table").forEach(x => console.log(x.name));
db.close();
