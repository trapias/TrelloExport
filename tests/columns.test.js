const test = require("node:test");
const assert = require("node:assert");
const { createWindow, read } = require("./harness");

const STANDARD = ["Title", "Due", "Votes"];

function setup(saved) {
  const w = createWindow();
  for (const f of ["jquery.min.js", "exportSettings.js"]) w.eval(read("lib/" + f));
  Object.assign(w.localStorage, saved);
  w.eval(read("trelloexport.js") + ";window.t={ExportSettings,currentTemplateUrl,getColumns,createHTMLExport};");
  return w;
}
const plain = (value) => JSON.parse(JSON.stringify(value));

test("choices of older versions are kept", () => {
  const { t } = setup({
    TrelloExportMode: "HTML",
    TrelloExportSelectedColumns: "Title,Due",
    TrelloExportListDone: "Fatto, Done",
    TrelloExportCustomFields: "on",
    TrelloExportCSS: "https://trapias.github.io/assets/TrelloExport/default.css",
  });
  const s = t.ExportSettings.load("B1", STANDARD);
  assert.equal(s.format, "HTML");
  assert.deepEqual(plain(s.hiddenColumns), ["Votes"]);
  assert.equal(s.doneLists, "Fatto, Done");
  assert.equal(s.include.customFields, true);
  assert.equal(s.css, "", "the old default style is not a choice of the user");
});

test("the columns excluded with 1.9.85 stay excluded", () => {
  const { t } = setup({ TrelloExportHiddenColumns: '["Votes"]', TrelloExportSelectedColumns: "Title" });
  assert.deepEqual(plain(t.ExportSettings.load("B1", STANDARD).hiddenColumns), ["Votes"]);
});

test("scope and filter belong to one board, the rest to all of them", () => {
  const { t } = setup();
  const s = t.ExportSettings.load("B1", STANDARD);
  Object.assign(s, { scope: "list", lists: ["L1"], filter: "a, b", format: "CSV", hiddenColumns: ["Due"] });
  t.ExportSettings.save("B1", s);
  assert.deepEqual(plain(t.ExportSettings.load("B1", STANDARD)), plain(s));
  const other = t.ExportSettings.load("B2", STANDARD);
  assert.equal(other.scope, "board");
  assert.equal(other.filter, "");
  assert.equal(other.format, "CSV");
});

test("only the 50 most recent boards are remembered", () => {
  const w = setup();
  for (let i = 0; i < 60; i++) w.t.ExportSettings.save("b" + i, w.t.ExportSettings.load("b" + i, STANDARD));
  const boards = Object.keys(JSON.parse(w.localStorage.TrelloExportSettings).boardChoices);
  assert.equal(boards.length, 50);
  assert.equal(boards[49], "b59");
});

test("damaged settings do not block the window", () => {
  for (const value of ["{oops", '"text"', '{"include":7,"hiddenColumns":"x","rows":9,"format":"PDF"}']) {
    const { t } = setup({ TrelloExportSettings: value });
    const s = t.ExportSettings.load("B1", STANDARD);
    assert.equal(s.format, "XLSX");
    assert.equal(s.rows, 0);
    assert.deepEqual(plain(s.hiddenColumns), []);
  }
});

test("reset removes old and new settings", () => {
  const w = setup({ TrelloExportMode: "MD", TrelloExportSettings: "{}", other: "kept" });
  w.t.ExportSettings.reset();
  assert.deepEqual(Object.keys(w.localStorage), ["other"]);
});

test("every kind of row has its columns", () => {
  const { t } = setup();
  assert.deepEqual([0, 1, 2, 3].map((r) => t.getColumns(r).length), [29, 37, 29, 29]);
  assert.equal(t.getColumns(2)[26], "Label");
  assert.equal(t.getColumns(3)[25], "Member");
});

test("templates that moved from trapias.github.io are read from the new address", () => {
  const { t } = setup();
  assert.equal(
    t.currentTemplateUrl("https://trapias.github.io/assets/TrelloExport/html.twig"),
    "https://www.trapias.it/assets/TrelloExport/html.twig",
  );
  for (const url of ["https://example.com/a.twig", "chrome-extension://x/templates/html.twig"])
    assert.equal(t.currentTemplateUrl(url), url);
});
