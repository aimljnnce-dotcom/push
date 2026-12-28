const D = require("better-sqlite3");
const old = new D("C:/Users/HELLO/Desktop/missing_person_finder/missing_person_finder/data/findhope.sqlite", {readonly:true});
const current = new D("C:/Users/HELLO/Desktop/FindHope-GitHub-Upload/data/findhope.sqlite", {readonly:true});
for (const t of ["citizens","police_officers","sp_accounts"]) {
 console.log("\n"+t);
 console.log("Old database:",old.prepare("SELECT COUNT(*) n FROM "+t).get().n);
 console.log("Current database:",current.prepare("SELECT COUNT(*) n FROM "+t).get().n);
}
old.close();
current.close();