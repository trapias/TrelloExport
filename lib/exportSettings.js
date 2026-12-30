/**
 * Choices of the export window, remembered between exports.
 * Everything is in one localStorage entry; scope, selections and filter are kept per board,
 * because lists and cards only make sense on their own board.
 */
var ExportSettings = (function () {
  var KEY = "TrelloExportSettings",
    MAX_BOARDS = 50,
    TEMPLATE_SET = "https://www.trapias.it/assets/TrelloExport/templates.json";

  // Entries written up to version 1.9.85
  var OLD_KEYS = [
    "TrelloExportMode",
    "TrelloExportType",
    "TrelloExportCSS",
    "TrelloExportListDone",
    "TrelloExportTwigTemplate",
    "TrelloExportTwigTemplatesURL",
    "TrelloExportSelectedColumns",
    "TrelloExportHiddenColumns",
    "TrelloExportCustomFields",
  ];

  function defaults() {
    return {
      format: "XLSX",
      include: {
        comments: true,
        checklists: true,
        attachments: false,
        customFields: false,
        archived: false,
      },
      rows: 0,
      // Remembering the excluded columns, and not the selected ones, keeps selected
      // those that appear later (custom fields, "one row per" options)
      hiddenColumns: [],
      doneLists: "Done",
      templateSet: TEMPLATE_SET,
      template: "",
      css: "",
      cardDetails: true,
      images: true,
    };
  }

  function boardDefaults() {
    return {
      scope: "board",
      lists: [],
      boards: [],
      cardList: "",
      cards: [],
      filterIn: "List",
      filterAll: false,
      filter: "",
    };
  }

  function parse(text) {
    try {
      var value = JSON.parse(text);
      return value && typeof value === "object" ? value : null;
    } catch (error) {
      return null;
    }
  }

  // Takes from saved only what has the expected type
  function merge(base, saved) {
    Object.keys(base).forEach(function (key) {
      var value = saved && saved[key];
      if (value === undefined || value === null) return;
      if (Array.isArray(base[key])) {
        if (Array.isArray(value)) base[key] = value.map(String);
      } else if (typeof base[key] === "object") merge(base[key], value);
      else if (typeof value === typeof base[key]) base[key] = value;
    });
    return base;
  }

  function fromOldVersions(standardColumns) {
    var s = defaults(),
      old = localStorage;
    if (old.TrelloExportMode) s.format = old.TrelloExportMode;
    if (old.TrelloExportListDone) s.doneLists = old.TrelloExportListDone;
    if (old.TrelloExportCustomFields) s.include.customFields = true;
    if (old.TrelloExportTwigTemplatesURL)
      s.templateSet = old.TrelloExportTwigTemplatesURL;
    if (old.TrelloExportTwigTemplate) s.template = old.TrelloExportTwigTemplate;
    // the default style was often saved as if the user had chosen it
    if (
      old.TrelloExportCSS &&
      !/^chrome|\/TrelloExport\/default\.css$/.test(old.TrelloExportCSS)
    )
      s.css = old.TrelloExportCSS;
    var hidden = parse(old.TrelloExportHiddenColumns);
    if (Array.isArray(hidden)) s.hiddenColumns = hidden.map(String);
    else if (old.TrelloExportSelectedColumns) {
      var selected = old.TrelloExportSelectedColumns.split(",");
      s.hiddenColumns = standardColumns.filter(function (name) {
        return selected.indexOf(name) === -1;
      });
    }
    return s;
  }

  function load(board, standardColumns) {
    var saved = parse(localStorage[KEY]);
    var s = saved ? merge(defaults(), saved) : fromOldVersions(standardColumns);
    var b = merge(
      boardDefaults(),
      saved && saved.boardChoices && saved.boardChoices[board],
    );
    if (["XLSX", "CSV", "HTML", "MD", "OPML"].indexOf(s.format) === -1)
      s.format = "XLSX";
    if ([0, 1, 2, 3].indexOf(s.rows) === -1) s.rows = 0;
    if (["board", "list", "cards", "boards"].indexOf(b.scope) === -1)
      b.scope = "board";
    if (["List", "Label", "Card"].indexOf(b.filterIn) === -1) b.filterIn = "List";
    return Object.assign(s, b);
  }

  function pick(source, model) {
    var result = {};
    Object.keys(model).forEach(function (key) {
      result[key] = source[key];
    });
    return result;
  }

  function save(board, s) {
    var saved = parse(localStorage[KEY]);
    var boards = (saved && saved.boardChoices) || {};
    delete boards[board]; // so that the board becomes the most recent one
    boards[board] = pick(s, boardDefaults());
    Object.keys(boards)
      .slice(0, -MAX_BOARDS)
      .forEach(function (key) {
        delete boards[key];
      });
    var value = pick(s, defaults());
    value.boardChoices = boards;
    try {
      localStorage[KEY] = JSON.stringify(value);
    } catch (error) {
      // no space left: the export must work anyway
      console.warn("[TrelloExport] Settings not saved", error);
    }
  }

  function reset() {
    localStorage.removeItem(KEY);
    OLD_KEYS.forEach(function (key) {
      localStorage.removeItem(key);
    });
  }

  return { load: load, save: save, reset: reset };
})();
