const Database = require("better-sqlite3");
const db = new Database("C:/Users/HELLO/Desktop/FindHope-GitHub-Upload/data/findhope.sqlite", { readonly: true, fileMustExist: true });
for (const table of ["citizens", "family_accounts", "police_officers", "sp_accounts", "sessions", "sp_registration_requests"]) {
  console.log(table + ":", db.prepare("SELECT COUNT(*) AS total FROM " + table).get().total);
}
db.close();
