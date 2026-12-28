const Database = require("better-sqlite3");
const db = new Database("data/findhope.sqlite", { readonly: true, fileMustExist: true });
console.log("Citizen account count:", db.prepare("SELECT COUNT(*) AS total FROM citizens").get().total);
console.log("Citizen table columns:");
db.pragma("table_info(citizens)").forEach(x => console.log(x.name));
db.close();
