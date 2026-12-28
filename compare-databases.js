const Database = require("better-sqlite3");
const files = {
  OLD: "C:/Users/HELLO/Desktop/missing_person_finder/missing_person_finder/data/findhope.sqlite",
  NEW: "C:/Users/HELLO/Desktop/FindHope-GitHub-Upload/data/findhope.sqlite"
};
for (const [label, file] of Object.entries(files)) {
  const db = new Database(file, { readonly: true, fileMustExist: true });
  console.log("\n--- " + label + " DATABASE ---");
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = ? AND name NOT LIKE 'sqlite_%' ORDER BY name").all("table");
  for (const { name } of tables) {
    console.log(name + ": " + db.prepare("SELECT COUNT(*) AS n FROM \"" + name + "\"").get().n);
  }
  db.close();
}
