const Database = require("better-sqlite3");
(async () => {
  const db = new Database("C:/Users/HELLO/Desktop/FindHope-GitHub-Upload/data/findhope.sqlite");
  const backup = "C:/Users/HELLO/Desktop/FindHope-GitHub-Upload/data/findhope-before-account-merge.sqlite";
  await db.backup(backup);
  db.close();
  console.log("Backup created:", backup);
  console.log("Backup integrity:", new Database(backup, { readonly: true }).pragma("integrity_check", { simple: true }));
})();
