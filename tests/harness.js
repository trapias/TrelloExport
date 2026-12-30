// Runs the real extension code in jsdom against a simulated Trello API.
const { JSDOM } = require("jsdom");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const exists = (file) => fs.existsSync(path.join(ROOT, file));

function createWindow() {
  const dom = new JSDOM("<body></body>", {
    runScripts: "outside-only",
    url: "https://trello.com/b/B1/board",
  });
  const w = dom.window;
  w.console = { log() {}, warn() {}, error() {} };
  w.chrome = { runtime: { id: "test", getURL: (p) => p } };
  return w;
}

function card(id, name, idList, extra) {
  return Object.assign(
    {
      id,
      name,
      idList,
      idShort: 1,
      pos: 0,
      closed: false,
      labels: [],
      idMembers: [],
      members: [],
      idMembersVoted: [],
      idChecklists: [],
      checklists: [],
      attachments: [],
      actions: [],
      badges: {},
      desc: "",
      shortLink: id,
      dateLastActivity: "2026-01-01T00:00:00Z",
    },
    extra,
  );
}

/**
 * lists: array of arrays of card names, or of partial card objects.
 * respond(url): optional; return a value to answer, or throw {status} to fail.
 * onIncomplete: what the user answers when data is missing.
 */
async function runExport(options) {
  const o = Object.assign(
    {
      lists: [],
      filter: [],
      filterMode: "List",
      and: false,
      comments: false,
      checklists: false,
      customFields: false,
      columns: ["Title"],
      format: "XLSX",
      definitions: [],
      onIncomplete: true,
      respond: () => undefined,
    },
    options,
  );
  const w = createWindow();
  if (o.onWindow) o.onWindow(w);
  for (const f of ["jquery.min.js", "linq.min.js", "datediff.js", "showdown.min.js"])
    w.eval(read("lib/" + f));

  const result = { cards: null, urls: [], messages: [], problems: null };
  const growl = (type) => (m) => result.messages.push(type + ": " + m.message);
  w.$.growl = Object.assign(growl("notice"), {
    notice: growl("notice"),
    warning: growl("warning"),
    error: growl("error"),
  });

  const id = (i, n) => `L${i}c${String(n).padStart(6, "0")}`;
  const lists = o.lists.map((l, i) =>
    l.map((c, n) =>
      typeof c === "string"
        ? card(id(i, n), c, `L${i}`, { pos: n })
        : card(id(i, n), c.name || "card" + n, `L${i}`, Object.assign({ pos: n }, c)),
    ),
  );
  w.$.ajax = async (req) => {
    const url = req.url;
    result.urls.push(url);
    const custom = o.respond(url);
    if (custom !== undefined) return JSON.parse(JSON.stringify(custom));
    const m = url.match(/lists\/L(\d+)\/cards/);
    if (m) {
      // as observed on Trello: the newest cards before the cursor, sorted by position
      const limit = +(url.match(/[?&]limit=(\d+)/) || [0, 1000])[1];
      const before = (url.match(/[?&]before=([^&]+)/) || [])[1];
      return lists[+m[1]]
        .filter((c) => !before || c.id < before)
        .sort((a, b) => (a.id < b.id ? 1 : -1))
        .slice(0, Math.min(limit, 1000))
        .sort((a, b) => a.pos - b.pos);
    }
    if (/boards\/[^/]+\/lists\?/.test(url))
      return lists.map((_, i) => ({ id: "L" + i, name: "List" + i, closed: false }));
    if (/boards\/[^/?]+\?/.test(url))
      return { id: "B1", name: "Board", idOrganization: null };
    return [];
  };

  for (const f of ["trelloApi.js", "exportSettings.js", "exportWindow.js"]) w.eval(read("lib/" + f));
  Object.assign(w.TrelloApi.config, { baseDelay: 1, rateLimitPause: 1, maxPerWindow: 1e9 });

  w.__result = result;
  w.__o = o;
  await w.eval(`${read("trelloexport.js")}
    ;(async () => {
      exportboards = ["B1"]; exportlists = []; exportcards = [];
      filterListsNames = __o.filter; customFields = __o.definitions; idBoard = "B1";
      createMarkdownExport = () => {};
      createExcelExport = async (cards) => { __result.cards = cards; __result.prefix = exportFilePrefix(); };
      createCSVExport = () => {};
      if (__o.drive) {
        window.__ui = { ExportWindow, open: TrelloExportOptions };
        return;
      }
      ExportWindow.confirmIncomplete = async (p) => { __result.problems = p; return __o.onIncomplete; };
      __result.outcome = await loadData(__o.format, false, __o.comments, __o.checklists, false, 0, false, false,
        __o.columns, __o.columns, "", __o.filterMode, __o.customFields, "", __o.and);
      __result.cutTexts = cutTexts;
    })()`);
  if (o.drive) {
    await w.__ui.open();
    await o.drive(w.document.querySelector("#trelloExportWindow").shadowRoot, w, result);
  }
  result.titles = result.cards && Array.from(result.cards, (c) => c.title);
  result.saidDone = !!result.outcome && result.outcome.status === "done" && !result.outcome.incomplete;
  return result;
}

module.exports = { runExport, createWindow, read, exists };
