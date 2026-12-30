// The export window, used through its controls as a person would do.
const test = require("node:test");
const assert = require("node:assert");
const { runExport } = require("./harness");

const fail = (status) => { throw { status, statusText: "error" }; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(check, what) {
  for (let i = 0; i < 400; i++) {
    if (check()) return;
    await wait(5);
  }
  throw new Error("Never happened: " + (what || check));
}
const helpers = (root, w) => ({
  $: (q) => root.querySelector(q),
  title: () => root.querySelector("h1").textContent,
  act: (name) => root.querySelector(`[data-action="${name}"]`).click(),
  pick: (q) => root.querySelector(q).click(),
  type: (q, value) => {
    const input = root.querySelector(q);
    input.value = value;
    input.dispatchEvent(new w.Event("input", { bubbles: true }));
  },
  choose: (q, value) => {
    const select = root.querySelector(q);
    select.value = value;
    select.dispatchEvent(new w.Event("change", { bubbles: true }));
  },
  ends: (t) => until(() => root.querySelector("h1").textContent === t, t),
});
const drive = (options, steps) =>
  runExport({ ...options, drive: (root, w, result) => steps({ ...helpers(root, w), root, w, result }) });

test("one click exports the board, and the choices are there the next time", async () => {
  await drive({ lists: [["a", "b"], ["c"]] }, async ({ $, act, ends, pick, w, result }) => {
    pick('input[name="format"][value="CSV"]');
    act("export");
    await ends("Export ready");
    assert.deepEqual(result.cards.map((c) => c.title), ["a", "b", "c"]);
    assert.match($("main").textContent, /2 lists, 3 cards/);
    act("close");
    assert.equal($("dialog").open, false);
    await w.__ui.open();
    assert.equal($('input[name="format"]:checked').value, "CSV");
  });
});

test("progress follows the pages, and the window can be reduced", async () => {
  const seen = [];
  let root;
  await drive(
    {
      lists: [Array.from({ length: 600 }, (_, n) => "card " + n), ["z"]],
      respond: (u) => {
        if (!/lists\/L\d\/cards/.test(u)) return;
        if (seen.length === 0) root.querySelector('[data-action="hide"]').click();
        seen.push([...root.querySelectorAll(".lists li")].map((li) => li.querySelector(".cards").textContent));
      },
    },
    async (ui) => {
      root = ui.root;
      ui.act("export");
      await ui.ends("Export ready");
      assert.equal(ui.$(".pill").hidden, false);
      assert.equal(ui.$("dialog").open, false, "it does not interrupt the work in Trello");
      assert.match(ui.$(".pill").textContent, /Export ready/);
      ui.act("show");
      assert.equal(ui.$("dialog").open, true);
      assert.equal(ui.$(".pill").hidden, true);
    },
  );
  assert.deepEqual(seen, [["Reading", "Waiting"], ["250 so far", "Waiting"], ["500 so far", "Waiting"], ["600 cards", "Reading"]]);
});

test("cancelling stops the export without a file", async () => {
  let root;
  const r = await drive(
    {
      lists: [["a"], ["b"]],
      respond: (u) => {
        if (/lists\/L0\/cards/.test(u)) root.querySelector('[data-action="cancel"]').click();
      },
    },
    async (ui) => {
      root = ui.root;
      ui.act("export");
      await until(() => /cancelled/.test(ui.$("footer").textContent));
      assert.equal(ui.title(), "Export from Trello");
    },
  );
  assert.equal(r.cards, null);
  assert.equal(r.urls.filter((u) => /lists\/L1/.test(u)).length, 0);
});

test("missing data: go back, export again or take the incomplete file", async () => {
  let broken = true;
  await drive(
    { lists: [["a"], ["b"]], respond: (u) => (broken && /lists\/L1\/cards/.test(u) ? fail(404) : undefined) },
    async ({ $, act, ends, result, w }) => {
      const asks = "Some data could not be loaded";
      act("export");
      await ends(asks);
      assert.match($("main").textContent, /List "List1": cards are missing \(error 404\)/);
      $("dialog").dispatchEvent(new w.Event("cancel", { cancelable: true }));
      await ends("Export from Trello");
      assert.equal(result.cards, null, "Escape does not create the file");

      act("export");
      await ends(asks);
      act("partial");
      await ends("Incomplete file ready");
      assert.deepEqual(result.cards.map((c) => c.title), ["a"]);
      assert.match(result.prefix, /INCOMPLETE/);
      act("back");

      act("export");
      await ends(asks);
      broken = false;
      act("again");
      await ends("Export ready");
      assert.deepEqual(result.cards.map((c) => c.title), ["a", "b"]);
    },
  );
});

test("exporting twice does not mix the choices", async () => {
  await drive({ lists: [["a"], ["b"]] }, async ({ $, act, ends, pick, type, result }) => {
    pick('input[name="scope"][value="list"]');
    await until(() => $('[data-picker="lists"]'));
    act("export");
    await until(() => /at least one list/.test($("footer").textContent));
    pick('[data-group="lists"][value="L1"]');
    act("export");
    await ends("Export ready");
    assert.deepEqual(result.cards.map((c) => c.title), ["b"]);
    act("back");
    pick('input[name="scope"][value="board"]');
    type('[data-text="filter"]', "list0");
    assert.match($(".summary").textContent, /Only list names with list0/);
    act("export");
    await ends("Export ready");
    assert.deepEqual(result.cards.map((c) => c.title), ["a"]);
    act("back");
    type('[data-text="filter"]', "nowhere");
    act("export");
    await ends("Nothing to export");
  });
});

test("some cards of a list", async () => {
  await drive({ lists: [["a", "b"], ["c"]] }, async ({ $, act, ends, pick, choose, result }) => {
    pick('input[name="scope"][value="cards"]');
    await until(() => $('[data-select="cardList"]'));
    choose('[data-select="cardList"]', "L0");
    await until(() => $('[data-picker="cards"]'));
    pick('[data-group="cards"][value="L0c000001"]');
    act("export");
    await ends("Export ready");
    assert.deepEqual(result.cards.map((c) => c.title), ["b"]);
  });
});

test("several boards, one row for each", async () => {
  const boards = [{ id: "B1", name: "One" }, { id: "B2", name: "Two" }];
  const r = await drive(
    { lists: [["a"]], respond: (u) => (/members\/me\/boards/.test(u) ? boards : undefined) },
    async ({ $, act, ends, pick }) => {
      pick('input[name="scope"][value="boards"]');
      assert.equal($('[value="customFields"]').disabled, true);
      await until(() => $('[data-picker="boards"]'));
      act("all");
      act("export");
      await ends("Export ready");
      assert.match($("main").textContent, /2 boards, 2 lists, 2 cards/);
    },
  );
  assert.ok(r.urls.some((u) => /boards\/B2\/lists/.test(u)));
});

test("columns: search, none, and custom fields added when they are asked for", async () => {
  const fields = [{ id: "F1", name: "Priority", type: "text" }];
  await drive(
    {
      lists: [[{ name: "a", customFieldItems: [{ idCustomField: "F1", value: { text: "high" } }] }]],
      respond: (u) => (/customfields/.test(u) ? fields : undefined),
    },
    async ({ $, act, ends, pick, type, root, result }) => {
      const value = () => $('[data-section="columns"] i').textContent;
      assert.equal(value(), "All 29");
      type('[data-search="columns"]', "due");
      act("none");
      assert.equal(value(), "27 of 29", "only the columns found are changed");
      pick('[data-group="include"][value="customFields"]');
      await until(() => value() === "28 of 30");
      assert.ok(root.querySelector('[data-group="columns"][value="Priority"]').checked);
      act("export");
      await ends("Export ready");
      assert.equal(result.cards[0].Priority, "high");
    },
  );
});

test("a board without custom fields can be exported, a failure is reported", async () => {
  let status = 403;
  await drive(
    { lists: [["a"]], respond: (u) => (/customfields/.test(u) ? fail(status) : undefined) },
    async ({ $, act, ends, pick, w }) => {
      pick('[data-group="include"][value="customFields"]');
      await until(() => /no custom fields/.test($("main").textContent));
      act("export");
      await ends("Export ready");
      status = 404;
      act("close");
      await w.__ui.open();
      act("export");
      await until(() => /custom fields could not be loaded/.test($("footer").textContent));
    },
  );
});

test("one row per checklist item needs the checklists", async () => {
  const r = await drive({ lists: [["a"]] }, async ({ $, act, pick }) => {
    pick('input[name="rows"][value="1"]');
    assert.equal($('[data-section="columns"] i').textContent, "All 37");
    pick('[data-group="include"][value="checklists"]');
    act("export");
    await until(() => /Include checklists/.test($("footer").textContent));
  });
  assert.equal(r.cards, null);
});

test("names coming from Trello are shown as text", async () => {
  const name = '<img src=x onerror="hacked">';
  await drive(
    { lists: [["a"]], respond: (u) => (/lists\?fields/.test(u) ? [{ id: "L0", name, closed: false }] : undefined) },
    async ({ $, act, ends, pick }) => {
      pick('input[name="scope"][value="list"]');
      await until(() => $('[data-picker="lists"]'));
      assert.equal($("main img"), null);
      assert.equal($('[data-picker="lists"] span').textContent, name);
      act("all");
      act("export");
      await ends("Export ready");
    },
  );
});

test("reset asks first", async () => {
  await drive({ lists: [["a"]] }, async ({ $, act, ends, pick, w }) => {
    pick('input[name="format"][value="MD"]');
    w.localStorage.TrelloExportSettings = "{}";
    act("reset");
    act("keep");
    assert.equal($('input[name="format"]:checked').value, "MD");
    assert.ok(w.localStorage.TrelloExportSettings);
    act("reset");
    act("confirmReset");
    assert.equal($('input[name="format"]:checked').value, "XLSX");
    assert.equal(w.localStorage.TrelloExportSettings, undefined);
  });
});

test("typed keys do not reach Trello's shortcuts, the theme follows Trello", async () => {
  await drive({ lists: [["a"]] }, async ({ $, w }) => {
    let reached = 0;
    w.document.addEventListener("keydown", () => reached++, true);
    const key = () => new w.KeyboardEvent("keydown", { key: "q", bubbles: true, composed: true });
    $('[data-text="filter"]').dispatchEvent(key());
    assert.equal(reached, 0);
    w.document.body.dispatchEvent(key());
    assert.equal(reached, 1);
    const host = w.document.querySelector("#trelloExportWindow");
    assert.equal(host.dataset.theme, "light");
    w.document.documentElement.setAttribute("data-color-mode", "dark");
    await until(() => host.dataset.theme === "dark");
  });
});
