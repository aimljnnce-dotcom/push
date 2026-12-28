const Database = require("better-sqlite3");
const db = new Database("C:/Users/HELLO/Desktop/missing_person_finder/missing_person_finder/data/findhope.sqlite", { readonly: true, fileMustExist: true });
console.log("Integrity:", db.pragma("integrity_check", { simple: true }));
for (const table of ["citizens", "family_accounts", "police_officers", "sp_accounts", "sessions"]) {
  console.log(table + ":", db.prepare("SELECT COUNT(*) AS total FROM " + table).get().total);
}
db.close();
