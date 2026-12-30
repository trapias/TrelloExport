const test = require("node:test");
const assert = require("node:assert");
const { createWindow, read } = require("./harness");

function setup(saved) {
  const w = createWindow();
  for (const f of ["jquery.min.js", "linq.min.js"]) w.eval(read("lib/" + f));
  Object.assign(w.localStorage, saved);
  w.eval(read("trelloexport.js") + ";window.t={isColumnSelected,saveSelectedColumns,migrateSavedColumns,CleanLocalStorage,currentTemplateUrl};");
  return w;
}

test("columns that appear later are selected, excluded ones stay excluded", () => {
  const { t } = setup();
  t.saveSelectedColumns(["Title", "Votes"], ["Title"]);
  assert.equal(t.isColumnSelected("Votes"), false);
  assert.equal(t.isColumnSelected("Checklist item"), true);
  t.saveSelectedColumns(["Title", "Checklist item"], ["Title", "Checklist item"]);
  assert.equal(t.isColumnSelected("Votes"), false);
  t.saveSelectedColumns(["Title", "Votes"], ["Title", "Votes"]);
  assert.equal(t.isColumnSelected("Votes"), true);
});

test("the choice saved by older versions is kept", () => {
  const { t } = setup({ TrelloExportSelectedColumns: "Title,Due" });
  t.migrateSavedColumns(["Title", "Due", "Votes"]);
  assert.equal(t.isColumnSelected("Due"), true);
  assert.equal(t.isColumnSelected("Votes"), false);
  assert.equal(t.isColumnSelected("Checklist item"), true);
});

test("a damaged setting does not block the dialog", () => {
  const { t } = setup({ TrelloExportHiddenColumns: "{oops" });
  assert.equal(t.isColumnSelected("Title"), true);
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
