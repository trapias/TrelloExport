const test = require("node:test");
const assert = require("node:assert");
const { createWindow, read } = require("./harness");

function menu(items) {
  const w = createWindow();
  w.setInterval = () => 0;
  w.eval(read("lib/jquery.min.js"));
  w.document.body.innerHTML = `<section><button>x</button><ul>${items}</ul></section>`;
  w.opened = 0;
  w.eval("var TrelloExportOptions = async () => { window.opened++; };" + read("lib/injectTrelloExporter.js") + ";checkExportSubmenu();checkExportSubmenu();");
  return w;
}

test("the menu item looks like Trello's own and opens the window", () => {
  const w = menu(
    '<li class="a"><button class="b"><span class="c"><span class="d">Print</span></span></button></li>' +
      '<li><a href="/x.json" download="x">JSON</a></li><li class="upsell"></li>',
  );
  const button = w.document.querySelector("#TrelloExportSubmenu");
  assert.equal(w.document.querySelectorAll("#TrelloExportSubmenu").length, 1);
  assert.equal(button.parentNode.className, "a");
  assert.equal(button.querySelector(".c > .d").textContent, "TrelloExport");
  assert.ok(button.parentNode.previousElementSibling.querySelector("a[download]"));
  assert.equal(w.document.querySelector("button.b").textContent, "Print", "the model is not changed");
  button.click();
  assert.equal(w.opened, 1);
});

test("without a model a plain button is added", () => {
  const w = menu('<li><button disabled>CSV</button></li>');
  assert.equal(w.document.querySelector("#TrelloExportSubmenu").textContent, "TrelloExport");
});
