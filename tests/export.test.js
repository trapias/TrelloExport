const test = require("node:test");
const assert = require("node:assert");
const { runExport } = require("./harness");

const fail = (status) => {
  throw { status, statusText: "error", responseText: "" };
};
const problemKinds = (r) => Array.from(r.problems || [], (p) => p.kind);

test("exports every card when nothing goes wrong", async () => {
  const r = await runExport({ lists: [["a", "b"], ["c"]] });
  assert.deepEqual(r.titles, ["a", "b", "c"]);
  assert.equal(r.problems, null);
});

test("a list that fails is reported, never called done", async () => {
  const r = await runExport({
    lists: [["a"], ["b"], ["c"]],
    respond: (u) => (/lists\/L1\/cards/.test(u) ? fail(403) : undefined),
  });
  assert.deepEqual(problemKinds(r), ["list"]);
  assert.match(r.problems[0].name, /List1/);
  assert.equal(r.saidDone, false);
  assert.match(r.prefix, /INCOMPLETE/);
});

test("the user can refuse an incomplete file", async () => {
  const r = await runExport({
    lists: [["a"]],
    onIncomplete: false,
    respond: (u) => (/lists\/L0\/cards/.test(u) ? fail(403) : undefined),
  });
  assert.equal(r.cards, null);
  assert.equal(r.saidDone, false);
});

test("failed comments and custom fields are reported", async () => {
  const r = await runExport({
    lists: [["a", "b"]],
    comments: true,
    customFields: true,
    respond: (u) =>
      /\/cards?\/[^/]+\/(actions|customFieldItems)/.test(u) ? fail(403) : undefined,
  });
  assert.deepEqual(problemKinds(r).sort(), ["comments", "customFields"]);
  assert.equal(r.problems.find((p) => p.kind === "comments").count, 2);
});

test("a failed board request is reported", async () => {
  const r = await runExport({
    lists: [["a"]],
    respond: (u) => (/boards\/B1\/lists/.test(u) ? fail(404) : undefined),
  });
  assert.deepEqual(problemKinds(r), ["board"]);
});

test("card filter keeps only matching cards and completes", async () => {
  const r = await runExport({
    lists: [["alpha 1", "beta", "alpha 2"]],
    filterMode: "Card",
    filter: ["alpha"],
  });
  assert.deepEqual(r.titles, ["alpha 1", "alpha 2"]);
});

test("label filter keeps only matching cards and completes", async () => {
  const r = await runExport({
    lists: [
      [
        { name: "none" },
        { name: "red", labels: [{ name: "Red", color: "red" }] },
        { name: "blue", labels: [{ name: "Blue", color: "blue" }] },
        { name: "both", labels: [{ name: "Blue", color: "blue" }, { name: "Red", color: "red" }] },
      ],
    ],
    filterMode: "Label",
    filter: ["red"],
  });
  assert.deepEqual(r.titles, ["red", "both"]);
  assert.ok(r.messages.some((m) => /2 cards/.test(m)), "excluded cards are not counted");
});

test("OR filter does not depend on the order of the terms", async () => {
  for (const filterMode of ["List", "Card"]) {
    for (const filter of [["0", "zeta"], ["zeta", "0"]]) {
      const r = await runExport({ lists: [["card 0"]], filterMode, filter });
      assert.deepEqual(r.titles, ["card 0"], filterMode + " " + filter);
    }
  }
});

test("AND label filter needs every distinct term", async () => {
  const labels = (...n) => n.map((name) => ({ name, color: "red" }));
  const r = await runExport({
    lists: [
      [
        { name: "repeated", labels: labels("red one", "red two") },
        { name: "both", labels: labels("red", "blue") },
      ],
    ],
    filterMode: "Label",
    filter: ["red", "blue"],
    and: true,
  });
  assert.deepEqual(r.titles, ["both"]);
});

test("custom fields arrive with the cards, without a request per card", async () => {
  const items = [{ idCustomField: "F1", value: { text: "hello" } }];
  const r = await runExport({
    lists: [[{ name: "a", customFieldItems: items }, { name: "b", customFieldItems: [] }]],
    customFields: true,
    definitions: [{ id: "F1", name: "Note", type: "text" }],
  });
  assert.equal(r.cards[0].Note, "hello");
  assert.ok(r.urls.some((u) => /lists\/L0\/cards.*customFieldItems=true/.test(u)));
  assert.equal(r.urls.filter((u) => /\/cards\/[^/]+\/customFieldItems/.test(u)).length, 0);
});

test("a member is requested only once", async () => {
  const checklists = [
    {
      id: "K1",
      name: "todo",
      checkItems: [1, 2, 3].map((n) => ({ id: "i" + n, name: "i" + n, pos: n, state: "incomplete", idMember: "M1" })),
    },
  ];
  const r = await runExport({
    lists: [[{ name: "a", idChecklists: ["K1"], checklists }]],
    checklists: true,
    respond: (u) => (/members\/M1/.test(u) ? { id: "M1", fullName: "Ann" } : undefined),
  });
  assert.equal(r.urls.filter((u) => /members\/M1/.test(u)).length, 1);
  assert.equal(r.cards[0].jsonCheckLists[0].items[2].memberInitials, "Ann");
});

test("board history is read past the first 1000 actions", async () => {
  const action = (n) => ({
    id: "A" + n,
    type: "createCard",
    date: "2026-01-01T00:00:00Z",
    memberCreator: { fullName: "User " + n },
    data: { card: { id: n === 1200 ? "L0c000000" : "other" + n } },
  });
  const all = Array.from({ length: 1201 }, (_, n) => action(n));
  const r = await runExport({
    lists: [["a"]],
    columns: ["Title", "CreatedBy"],
    respond: (u) => {
      if (!/boards\/B1\/actions\?filter=createCard/.test(u)) return undefined;
      const before = (u.match(/before=A(\d+)/) || [])[1];
      const start = before === undefined ? 0 : +before + 1;
      return all.slice(start, start + 1000);
    },
  });
  assert.equal(r.cards[0].memberCreator, "User 1200");
});

test("a failed board history request is made once and reported once", async () => {
  const r = await runExport({
    lists: [["a", "b", "c"]],
    columns: ["Title", "CreatedBy"],
    respond: (u) => (/actions\?filter=createCard/.test(u) ? fail(404) : undefined),
  });
  assert.equal(r.urls.filter((u) => /filter=createCard/.test(u)).length, 1);
  assert.deepEqual(problemKinds(r), ["history"]);
});

test("cancelling stops the export without a file", async () => {
  let w;
  const r = await runExport({
    lists: [["a"], ["b"]],
    onWindow: (win) => (w = win),
    respond: (u) => {
      if (/lists\/L0\/cards/.test(u)) w.document.querySelector("#trelloExportProgress button").click();
      return undefined;
    },
  });
  assert.equal(r.cards, null);
  assert.equal(r.problems, null);
  assert.ok(r.messages.some((m) => /cancelled/i.test(m)));
  assert.equal(r.urls.filter((u) => /lists\/L1/.test(u)).length, 0);
  assert.equal(w.document.querySelector("#trelloExportProgress"), null);
});

test("lists over 1000 cards are complete and in board order, even when shuffled", async () => {
  const total = 2600;
  const cards = Array.from({ length: total }, (_, n) => ({ name: "card " + n, pos: (n * 7919) % total }));
  const r = await runExport({ lists: [cards] });
  assert.equal(new Set(r.titles).size, total);
  assert.equal(r.titles.length, total);
  const expected = cards.slice().sort((a, b) => a.pos - b.pos).map((c) => c.name);
  assert.deepEqual(r.titles, expected);
  assert.equal(r.problems, null);
});

const comment = (cardId, n) => ({
  id: cardId + "-" + n,
  type: "commentCard",
  date: "2026-01-01T00:00:" + String(n % 60).padStart(2, "0") + "Z",
  memberCreator: { fullName: "Ann" },
  data: { card: { id: cardId }, text: "comment " + n },
});

test("comments that came with the cards need no other request", async () => {
  const id = "L0c000000";
  const r = await runExport({
    lists: [[{ name: "a", badges: { comments: 2 }, actions: [comment(id, 1), comment(id, 2)] }, { name: "b", badges: { comments: 0 } }]],
    comments: true,
  });
  assert.equal(r.cards[0].numberOfComments, 2);
  assert.equal(r.urls.filter((u) => /\/card\//.test(u)).length, 0);
});

test("missing comments are requested for that card, past 1000", async () => {
  const id = "L0c000000";
  const all = Array.from({ length: 1005 }, (_, n) => comment(id, n));
  const r = await runExport({
    lists: [[{ name: "a", badges: { comments: 1005 }, actions: all.slice(0, 50) }]],
    comments: true,
    respond: (u) => {
      if (!/\/card\/L0c000000\/actions/.test(u)) return undefined;
      const before = (u.match(/before=.*-(\d+)$/) || [])[1];
      return all.slice(before ? +before + 1 : 0).slice(0, 1000);
    },
  });
  assert.equal(r.cards[0].numberOfComments, 1005);
});

test("when Trello cannot serve a page, smaller pages are requested", async () => {
  const r = await runExport({
    lists: [Array.from({ length: 300 }, (_, n) => "card " + n)],
    respond: (u) => (+(u.match(/cards.*limit=(\d+)(?!.*limit)/) || [])[1] > 100 ? fail(504) : undefined),
  });
  assert.equal(r.titles.length, 300);
  assert.equal(r.problems, null);
  assert.ok(r.urls.length < 15);
});

test("progress is updated at every page", async () => {
  let w;
  const seen = [];
  await runExport({
    lists: [Array.from({ length: 600 }, (_, n) => "card " + n)],
    onWindow: (win) => (w = win),
    respond: (u) => {
      if (/lists\/L0\/cards/.test(u)) seen.push(w.document.querySelector("#trelloExportProgress span").textContent);
      return undefined;
    },
  });
  assert.match(seen[1], /250 cards loaded/);
  assert.match(seen[2], /500 cards loaded/);
});

test("texts too long for an Excel cell are cut and counted, not in other formats", async () => {
  const lists = [[{ name: "long", desc: "x".repeat(40000) }, { name: "short", desc: "y" }]];
  const xlsx = await runExport({ lists });
  assert.equal(xlsx.cards[0].cardDescription.length, 32767);
  assert.equal(xlsx.cutTexts, 1);
  const md = await runExport({ lists, format: "MD" });
  assert.equal(md.cutTexts, 0);
});
