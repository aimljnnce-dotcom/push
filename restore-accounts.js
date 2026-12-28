const Database = require("better-sqlite3");
const oldPath = "C:/Users/HELLO/Desktop/missing_person_finder/missing_person_finder/data/findhope.sqlite";
const newPath = "C:/Users/HELLO/Desktop/FindHope-GitHub-Upload/data/findhope.sqlite";

const oldDb = new Database(oldPath, { readonly: true, fileMustExist: true });
const newDb = new Database(newPath, { fileMustExist: true });

function quote(name) {
  return '"' + name.replace(/"/g, '""') + '"';
}

function importAccounts(table) {
  const oldColumns = oldDb.pragma(`table_info(${quote(table)})`).map(c => c.name);
  const newColumns = newDb.pragma(`table_info(${quote(table)})`).map(c => c.name);

  if (oldColumns.length !== newColumns.length ||
      oldColumns.some(c => !newColumns.includes(c))) {
    throw new Error("Schema mismatch in " + table);
  }

  const columns = oldColumns;
  const selected = columns.map(quote).join(",");
  const insert = newDb.prepare(
    `INSERT INTO ${quote(table)} (${selected}) VALUES (${columns.map(() => "?").join(",")})`
  );

  const oldRows = oldDb.prepare(`SELECT ${selected} FROM ${quote(table)}`).all();
  const currentRows = newDb.prepare(`SELECT ${selected} FROM ${quote(table)}`).all();

  if (currentRows.length !== 0) {
    throw new Error(table + " is not empty; stopping safely.");
  }

  const tx = newDb.transaction(() => {
    for (const row of oldRows) {
      insert.run(...columns.map(c => row[c]));
    }
  });

  tx();
  console.log(table + " imported:", oldRows.length);
}

try {
  const integrity = newDb.pragma("integrity_check", { simple: true });
  if (integrity !== "ok") throw new Error("Current database integrity check failed.");

  const spCountBefore = newDb.prepare("SELECT COUNT(*) AS n FROM sp_accounts").get().n;

  importAccounts("citizens");
  importAccounts("police_officers");

  const spCountAfter = newDb.prepare("SELECT COUNT(*) AS n FROM sp_accounts").get().n;
  if (spCountBefore !== spCountAfter) throw new Error("SP account count changed.");

  console.log("SP accounts preserved:", spCountAfter);
  console.log("Database integrity:", newDb.pragma("integrity_check", { simple: true }));
  console.log("Account recovery completed.");
} catch (error) {
  console.error("Recovery stopped:", error.message);
  process.exitCode = 1;
} finally {
  oldDb.close();
  newDb.close();
}