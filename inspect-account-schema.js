const Database = require("better-sqlite3");
const files = {
  OLD: "C:/Users/HELLO/Desktop/missing_person_finder/missing_person_finder/data/findhope.sqlite",
  NEW: "C:/Users/HELLO/Desktop/FindHope-GitHub-Upload/data/findhope.sqlite"
};
for (const [label, file] of Object.entries(files)) {
  const db = new Database(file, { readonly: true });
  console.log("\n--- " + label + " ---");
  for (const table of ["citizens", "police_officers", "sp_accounts"]) {
    console.log("\n" + table);
    db.pragma("table_info(" + table + ")").forEach(c =>
      console.log(c.name + " | " + c.type + " | PK:" + c.pk)
    );
  }
  db.close();
}
