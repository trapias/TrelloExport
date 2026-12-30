/**
 * The export window: options, progress, missing data and result.
 * It lives in a shadow root, so its style and Trello's do not touch each other.
 * The export code (trelloexport.js) calls the on... functions and confirmIncomplete().
 */
var ExportWindow = (function () {
  var FORMATS = { XLSX: "Excel", CSV: "CSV", HTML: "HTML", MD: "Markdown", OPML: "OPML" },
    ROWS = ["card", "checklist item", "label", "member"],
    INCLUDE = {
      comments: "Comments",
      checklists: "Checklists",
      attachments: "Attachments",
      customFields: "Custom fields",
      archived: "Archived items",
    },
    FILTERS = { List: "List names", Label: "Labels", Card: "Card titles" },
    CARDS_PER_BLOCK = 50;

  var CSS_TEXT = `
:host{all:initial;--bg:#fff;--bg2:#f3f5f4;--text:#1d2a3a;--text2:#55606e;--line:#d8dde2;--control:#7a8594;--action:#0b6b57;--action2:#085445;--on-action:#fff;--warn:#8a4b00;--warn-bg:#fff4e0;--error:#b3261e;--focus:#1558d6;color-scheme:light}
:host([data-theme=dark]){--bg:#1f2328;--bg2:#2a2f36;--text:#e6e9ed;--text2:#a9b3bf;--line:#3b424b;--control:#7d8896;--action:#5cc9ac;--action2:#7ad8bf;--on-action:#10231e;--warn:#f2b84b;--warn-bg:#3a2c12;--error:#ff9a8f;--focus:#8ab4ff;color-scheme:dark}
*{box-sizing:border-box}
[hidden]{display:none!important}
dialog,.pill{font:14px/20px system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--text);background:var(--bg)}
dialog{position:fixed;inset:0;margin:6vh auto auto;padding:0;border:0;border-radius:10px;width:min(620px,calc(100vw - 24px));max-width:none;height:max-content;max-height:88vh;overflow:hidden;box-shadow:0 12px 40px rgba(0,0,0,.35)}
dialog[open]{display:flex;flex-direction:column}
dialog::backdrop{background:rgba(9,20,32,.5)}
header{display:flex;align-items:center;gap:16px;padding:16px 16px 12px 24px}
h1{flex:1;min-width:0;margin:0;font-size:18px;line-height:24px;font-weight:600;overflow-wrap:anywhere}
h1:focus{outline:none}
nav{display:flex;gap:12px}
a{color:var(--action)}
p{margin:0 0 8px}
ul{margin:4px 0 0;padding-left:18px;overflow-wrap:anywhere}
main{flex:1;min-height:0;overflow:auto;padding:4px 24px 16px}
footer{border-top:1px solid var(--line);padding:14px 24px 4px}
footer:empty{display:none}
small{display:block;padding:4px 24px 10px;font-size:12px;line-height:16px;color:var(--text2);text-align:right}
button{font:inherit;font-weight:600;min-height:36px;padding:0 16px;border-radius:6px;border:1px solid var(--control);background:var(--bg);color:var(--text);cursor:pointer;white-space:nowrap}
button:hover{background:var(--bg2)}
button:disabled{opacity:.55;cursor:default}
button.primary{background:var(--action);border-color:var(--action);color:var(--on-action)}
button.primary:hover{background:var(--action2)}
button.small{min-height:28px;padding:0 10px;font-weight:400}
button.x{width:32px;min-height:32px;padding:0;border:0;font-size:20px;font-weight:400;color:var(--text2)}
:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
.row{display:grid;grid-template-columns:104px minmax(0,1fr);gap:12px;padding:8px 0}
.label{font-weight:600;padding-top:4px}
.row:has(.segments)>.label{padding-top:8px}
.options{display:flex;flex-wrap:wrap;gap:4px 14px}
.options label,.pick label{display:inline-flex;align-items:center;gap:8px;min-height:28px;cursor:pointer}
.pick label{min-width:0}
.pick label span{overflow-wrap:anywhere}
input[type=checkbox],input[type=radio]{flex:none;width:16px;height:16px;margin:0;accent-color:var(--action);cursor:pointer}
input:disabled+span{color:var(--text2)}
input[type=text],select{font:inherit;color:var(--text);background:var(--bg);border:1px solid var(--control);border-radius:6px;height:36px;padding:0 10px;width:100%;max-width:340px}
::placeholder{color:var(--text2);opacity:1}
.segments{display:flex;width:max-content;max-width:100%;border:1px solid var(--control);border-radius:6px;overflow:hidden}
.segments:has(:focus-visible){outline:2px solid var(--focus);outline-offset:2px}
.segments label{position:relative;display:block;flex:auto;text-align:center}
.segments input{position:absolute;inset:0;width:100%;height:100%;opacity:0}
.segments span{display:block;padding:7px 14px}
.segments label+label span{border-left:1px solid var(--control)}
.segments input:checked+span{background:var(--action);color:var(--on-action);font-weight:600}
.tools{display:flex;gap:8px;align-items:center;margin:8px 0 6px}
.tools input{height:28px;flex:1}
.pick{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:0 12px;max-height:180px;overflow:auto;padding:8px 12px;background:var(--bg2);border-radius:6px}
.row select{margin-top:8px}
.note{margin:6px 0;font-size:13px;line-height:18px;color:var(--text2)}
footer>.note{margin:0 0 10px}
.error{color:var(--error);font-weight:600}
.sections{margin-top:8px;border-bottom:1px solid var(--line)}
details{border-top:1px solid var(--line)}
summary{display:grid;grid-template-columns:104px minmax(0,1fr) 16px;gap:12px;align-items:center;min-height:40px;cursor:pointer;list-style:none}
summary::-webkit-details-marker{display:none}
summary b{font-weight:600}
summary i{font-style:normal;color:var(--text2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
summary::after{content:"";justify-self:center;width:7px;height:7px;margin-top:-4px;border:solid var(--text2);border-width:0 2px 2px 0;transform:rotate(45deg)}
details[open]>summary::after{transform:rotate(-135deg);margin-top:4px}
details>div{padding:4px 0 16px 116px}
details.active i,.only{color:var(--warn);font-weight:600}
.field{display:block;margin-bottom:10px}
.field>span{display:block;margin-bottom:4px}
.go{display:flex;gap:16px;align-items:center}
.summary{flex:1;min-width:0;margin:0;color:var(--text2);overflow-wrap:anywhere}
.summary strong{color:var(--text);font-weight:600}
.buttons{display:flex;flex-wrap:wrap;gap:12px;justify-content:flex-end;padding-bottom:4px}
.sponsor{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;width:max-content;max-width:100%;margin-top:12px;font-size:13px;line-height:18px;color:var(--text2);text-decoration:none}
.sponsor:hover span{text-decoration:underline}
.sponsor img{display:block;height:20px;width:auto}
:host([data-theme=dark]) .sponsor img{box-sizing:content-box;background:#e6e9ed;padding:4px 8px;border-radius:4px}
.lists{list-style:none;margin:8px 0 0;padding:0}
.lists li{display:grid;grid-template-columns:130px minmax(0,1fr) 100px;gap:12px;padding:10px 0;border-top:1px solid var(--line)}
.name{font-weight:600;overflow-wrap:anywhere}
.waiting .name{font-weight:400;color:var(--text2)}
.cards{text-align:right;color:var(--text2);font-variant-numeric:tabular-nums}
.failed .cards{color:var(--error)}
.blocks{display:flex;flex-wrap:wrap;gap:3px;align-content:flex-start;padding-top:4px}
u{width:14px;height:12px;border-radius:2px;background:var(--action);animation:appear .18s ease-out}
@keyframes appear{from{transform:scale(.3);opacity:0}}
.box{background:var(--warn-bg);border-radius:6px;padding:12px 16px;margin:4px 0 12px}
.box p{margin:0}
.box ul{max-height:240px;overflow:auto}
.file{font-size:16px;font-weight:600;overflow-wrap:anywhere}
.sure{margin:0 0 8px}
.pill{position:fixed;z-index:10000;right:16px;bottom:16px;display:flex;gap:12px;align-items:center;max-width:calc(100vw - 32px);padding:10px 12px;border:1px solid var(--control);border-radius:8px;box-shadow:0 6px 20px rgba(0,0,0,.3);font-variant-numeric:tabular-nums}
.live{position:fixed;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
@media(max-width:560px){.row,summary{grid-template-columns:minmax(0,1fr)}.row{gap:2px}.label{padding-top:0}summary{grid-template-columns:minmax(0,1fr) 16px;gap:0 12px;padding:8px 0}summary i{grid-area:2/1}summary::after{grid-area:1/2}details>div{padding-left:0}.go{flex-wrap:wrap}.summary{flex-basis:100%}.segments{flex-wrap:wrap}.lists li{grid-template-columns:minmax(0,1fr) auto}.blocks{grid-area:2/1/3/3}}
@media(prefers-reduced-motion:reduce){*{animation:none!important}}
`;

  var host, root, dialog;
  var board, // id of the open board
    s, // choices, see ExportSettings
    view = "closed", // closed, options, running, missing, result
    opened, // names of the open sections
    message, // { text, error } shown next to the buttons
    data, // what has been read from Trello: { key: { state, items } }
    run, // current export
    answer; // resolves confirmIncomplete()

  // ---------- helpers

  function esc(text) {
    return String(text).replace(/[&<>"']/g, function (c) {
      return "&#" + c.charCodeAt(0) + ";";
    });
  }

  function find(selector) {
    return root.querySelector(selector);
  }

  function findAll(selector) {
    return Array.from(root.querySelectorAll(selector));
  }

  function plural(n, word) {
    return n.toLocaleString("en") + " " + word + (n === 1 ? "" : "s");
  }

  function capital(text) {
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function isTable() {
    return s.format === "XLSX" || s.format === "CSV";
  }

  function terms() {
    return s.filter
      .split(",")
      .map(function (t) {
        return t.trim();
      })
      .filter(Boolean);
  }

  // Custom fields are read from the open board only
  function wantsFields() {
    return s.include.customFields && s.scope !== "boards";
  }

  function fields() {
    var known = wantsFields() && data.fields;
    return known && known.state === "ready" ? known.items : [];
  }

  function columns() {
    return getColumns(isTable() ? s.rows : 0).concat(
      fields().map(function (f) {
        return f.name;
      }),
    );
  }

  function isHidden(column) {
    return s.hiddenColumns.indexOf(column) !== -1;
  }

  // ---------- data read from Trello, once for each opening of the window

  function load(key, read) {
    if (data[key] && data[key].state !== "failed") return data[key].promise;
    var entry = (data[key] = { state: "loading", items: [] }),
      owner = data;
    entry.promise = read().then(
      function (items) {
        entry.items = items;
        entry.state = "ready";
      },
      function (error) {
        console.error("[TrelloExport] Could not read " + key, error);
        entry.state = "failed";
      },
    );
    entry.promise = entry.promise.then(function () {
      if (owner === data && view === "options") render();
    });
    return entry.promise;
  }

  function loadTemplates() {
    var url = s.templateSet.trim();
    return load("templates:" + url, async function () {
      if (!url) return localTwigTemplates;
      const set = JSON.parse(await loadTemplateSetFromURL(url));
      if (!Array.isArray(set.templates)) throw new Error("Not a template set");
      return set.templates;
    });
  }

  function templates() {
    var known = data["templates:" + s.templateSet.trim()];
    return known && known.state === "ready" ? known.items : localTwigTemplates;
  }

  function currentTemplate() {
    var wanted = currentTemplateUrl(s.template);
    return (
      templates().find(function (t) {
        return currentTemplateUrl(t.url) === wanted;
      }) || templates()[0]
    );
  }

  // Reads what the current choices need
  function loadNeeded() {
    var needed = [];
    if (s.scope === "list" || s.scope === "cards")
      needed.push(
        load("lists", function () {
          return getBoardLists(board);
        }),
      );
    if (s.scope === "cards" && s.cardList)
      needed.push(
        load("cards:" + s.cardList, function () {
          return getListCards(s.cardList);
        }),
      );
    if (s.scope === "boards") needed.push(load("boards", getAllBoards));
    if (wantsFields())
      needed.push(
        load("fields", function () {
          return getCustomFields(board);
        }),
      );
    if (s.format === "HTML") needed.push(loadTemplates());
    return Promise.all(needed);
  }

  // Lists, boards or cards to choose from: { group, entry, items }
  function choices() {
    var group = s.scope === "list" ? "lists" : s.scope;
    var key = s.scope === "cards" ? "cards:" + s.cardList : group;
    var entry = data[key];
    return {
      group: group,
      entry: entry,
      items: ((entry && entry.items) || []).filter(function (item) {
        return !item.closed || s.include.archived;
      }),
    };
  }

  // ---------- pieces of the options view

  function radio(name, value, label, current) {
    return (
      '<label><input type="radio" name="' + name + '" value="' + value + '"' +
      (String(current) === String(value) ? " checked" : "") +
      "><span>" + label + "</span></label>"
    );
  }

  function check(group, value, label, on, disabled) {
    return (
      '<label><input type="checkbox" data-group="' + group + '" value="' + esc(value) + '"' +
      (on ? " checked" : "") + (disabled ? " disabled" : "") +
      "><span>" + esc(label) + "</span></label>"
    );
  }

  function row(label, content, isRadio) {
    return (
      '<div class="row" role="' + (isRadio ? "radiogroup" : "group") + '" aria-label="' + label +
      '"><div class="label">' + label + "</div><div>" + content + "</div></div>"
    );
  }

  function section(id, label, value, content, highlight) {
    return (
      '<details data-section="' + id + '"' + (opened.has(id) ? " open" : "") +
      (highlight ? ' class="active"' : "") + "><summary><b>" + label + "</b><i>" + esc(value) +
      "</i></summary><div>" + content + "</div></details>"
    );
  }

  function field(label, control) {
    return '<label class="field"><span>' + label + "</span>" + control + "</label>";
  }

  function text(key, placeholder) {
    return (
      '<input type="text" data-text="' + key + '" value="' + esc(s[key]) +
      '" placeholder="' + placeholder + '">'
    );
  }

  // Checkboxes with search, all and none
  function picker(group, items) {
    return (
      '<div class="tools"><input type="text" data-search="' + group +
      '" placeholder="Find" aria-label="Find">' +
      '<button type="button" class="small" data-action="all" data-for="' + group + '">All</button>' +
      '<button type="button" class="small" data-action="none" data-for="' + group + '">None</button></div>' +
      '<div class="pick" data-picker="' + group + '">' + items.join("") + "</div>"
    );
  }

  function note(textOfNote, isError) {
    return '<p class="note' + (isError ? ' error" role="alert' : "") + '">' + textOfNote + "</p>";
  }

  function failed(what) {
    return (
      note(what + " could not be loaded.", true) +
      '<button type="button" class="small" data-action="retry">Try again</button>'
    );
  }

  function scopeDetails() {
    if (s.scope === "board") return "";
    var html = "";
    if (s.scope === "cards") {
      var lists = data.lists;
      if (lists && lists.state === "failed") return failed("The lists");
      if (!lists || lists.state !== "ready") return note("Loading the lists...");
      html +=
        '<select data-select="cardList" aria-label="List"><option value="">Choose a list</option>' +
        lists.items
          .filter(function (l) {
            return !l.closed || s.include.archived;
          })
          .map(function (l) {
            return option(l.id, nameOf(l), s.cardList);
          })
          .join("") +
        "</select>";
      if (!s.cardList) return html;
    }
    var c = choices(),
      word = c.group;
    if (c.entry && c.entry.state === "failed") return html + failed("The " + word);
    if (!c.entry || c.entry.state !== "ready")
      return html + note("Loading the " + word + "...");
    if (c.items.length === 0) return html + note("There are no " + word + " here.");
    return (
      html +
      picker(
        word,
        c.items.map(function (item) {
          return check(word, item.id, nameOf(item), s[word].indexOf(item.id) !== -1);
        }),
      )
    );
  }

  function nameOf(item) {
    return (
      item.name + (item.group ? " (" + item.group + ")" : "") + (item.closed ? " [Archived]" : "")
    );
  }

  function option(value, label, current) {
    return (
      '<option value="' + esc(value) + '"' + (value === current ? " selected" : "") + ">" +
      esc(label) + "</option>"
    );
  }

  function includeDetails() {
    if (s.scope === "boards")
      return note("Custom fields can be exported from one board at a time.");
    var known = data.fields;
    if (!wantsFields() || !known || known.state === "loading") return "";
    if (known.state === "failed") return failed("The custom fields");
    return known.items.length === 0 ? note("This board has no custom fields.") : "";
  }

  function appearance() {
    if (s.format === "MD")
      return section(
        "appearance",
        "Appearance",
        s.cardDetails || s.images
          ? "With " +
              [s.cardDetails && "card details", s.images && "attachment images"]
                .filter(Boolean)
                .join(" and ")
          : "Text only",
        '<div class="options">' +
          check("flags", "cardDetails", "Card details", s.cardDetails) +
          check("flags", "images", "Attachment images", s.images) +
          "</div>",
      );
    if (s.format !== "HTML") return "";
    var known = data["templates:" + s.templateSet.trim()];
    var current = currentTemplate();
    return section(
      "appearance",
      "Appearance",
      current.description,
      field(
        "Template",
        '<select data-select="template">' +
          templates()
            .map(function (t) {
              return option(t.url, t.description, current.url);
            })
            .join("") +
          "</select>",
      ) +
        field(
          "Template collection (URL)",
          text("templateSet", "Use the built-in templates"),
        ) +
        (known && known.state === "failed"
          ? note("This collection could not be loaded: using the built-in templates.", true)
          : "") +
        field("Custom CSS (URL)", text("css", "Use the style of the template")),
    );
  }

  function columnsValue() {
    var all = columns(),
      shown = all.filter(function (c) {
        return !isHidden(c);
      });
    return shown.length === all.length
      ? "All " + all.length
      : shown.length + " of " + all.length;
  }

  function filterValue() {
    return terms().length === 0
      ? "None"
      : FILTERS[s.filterIn] + " with " + terms().join(s.filterAll ? " and " : " or ");
  }

  function summary() {
    var what = {
      board: "This board",
      list: plural(s.lists.length, "list"),
      cards: plural(s.cards.length, "card"),
      boards: plural(s.boards.length, "board"),
    }[s.scope];
    var included = Object.keys(INCLUDE)
      .filter(function (key) {
        return key === "customFields"
          ? wantsFields() && !(data.fields && data.fields.state === "ready" && !fields().length)
          : s.include[key];
      })
      .map(function (key) {
        return INCLUDE[key].toLowerCase();
      });
    var last = included.pop();
    return (
      "<strong>" + what + " to " + FORMATS[s.format] + "</strong>" +
      (isTable() ? ", one row per " + ROWS[s.rows] : "") +
      (last ? ", with " + (included.length ? included.join(", ") + " and " : "") + last : "") +
      "." +
      (terms().length
        ? ' <span class="only">Only ' + esc(filterValue().replace(/^./, lower)) + ".</span>"
        : "")
    );
  }

  function lower(c) {
    return c.toLowerCase();
  }

  function optionsBody() {
    return (
      row(
        "What",
        '<div class="options">' +
          radio("scope", "board", "This board", s.scope) +
          radio("scope", "list", "Some lists", s.scope) +
          radio("scope", "cards", "Some cards", s.scope) +
          radio("scope", "boards", "Several boards", s.scope) +
          "</div>" + scopeDetails(),
        true,
      ) +
      row(
        "Format",
        '<div class="segments">' +
          Object.keys(FORMATS)
            .map(function (key) {
              return radio("format", key, FORMATS[key], s.format);
            })
            .join("") +
          "</div>",
        true,
      ) +
      row(
        "Include",
        '<div class="options">' +
          Object.keys(INCLUDE)
            .map(function (key) {
              var off = key === "customFields" && s.scope === "boards";
              return check("include", key, INCLUDE[key], s.include[key] && !off, off);
            })
            .join("") +
          "</div>" + includeDetails(),
      ) +
      (isTable()
        ? row(
            "One row per",
            '<div class="options">' +
              ROWS.map(function (name, i) {
                return radio("rows", i, capital(name), s.rows);
              }).join("") +
              "</div>",
            true,
          )
        : "") +
      '<div class="sections">' +
      appearance() +
      (isTable()
        ? section(
            "columns",
            "Columns",
            columnsValue(),
            picker(
              "columns",
              columns().map(function (c) {
                return check("columns", c, c, !isHidden(c));
              }),
            ),
          )
        : "") +
      section(
        "filter",
        "Filter",
        filterValue(),
        field("Words to look for, separated by commas", text("filter", "Export everything")) +
          field(
            "Look in",
            '<select data-select="filterIn">' +
              Object.keys(FILTERS)
                .map(function (key) {
                  return option(key, FILTERS[key], s.filterIn);
                })
                .join("") +
              "</select>",
          ) +
          '<div class="options" role="radiogroup" aria-label="Match">' +
          radio("match", "any", "Any word", s.filterAll ? "all" : "any") +
          radio("match", "all", "All words", s.filterAll ? "all" : "any") +
          "</div>",
        terms().length > 0,
      ) +
      section(
        "done",
        "Done lists",
        s.doneLists || "Done",
        field(
          "Names of the lists that hold finished cards, separated by commas",
          text("doneLists", "Done"),
        ) + note("Used to work out when a card was done, and by whom."),
      ) +
      section(
        "settings",
        "Settings",
        "Saved in this browser",
        note("Your choices are saved at every export.") +
          '<button type="button" class="small" data-action="reset">Reset all saved settings</button>',
      ) +
      "</div>"
    );
  }

  // ---------- views

  function setTitle(title) {
    find("h1").textContent = title;
  }

  function button(action, label, primary) {
    return (
      '<button type="button" data-action="' + action + '"' + (primary ? ' class="primary"' : "") +
      ">" + label + "</button>"
    );
  }

  function buttons(list) {
    find("footer").innerHTML = '<div class="buttons">' + list.join("") + "</div>";
  }

  // Selector of the focused control, to find it again after drawing
  function focusedControl() {
    var a = root.activeElement;
    if (!a) return null;
    if (a.type === "radio") return 'input[name="' + a.name + '"]:checked';
    if (a.tagName === "SUMMARY")
      return '[data-section="' + a.parentNode.dataset.section + '"] summary';
    var names = ["group", "text", "search", "select", "action", "for"].filter(function (n) {
      return a.dataset[n] !== undefined;
    });
    if (names.length === 0) return null;
    return (
      names
        .map(function (n) {
          return "[data-" + n + '="' + a.dataset[n] + '"]';
        })
        .join("") +
      (a.type === "checkbox" ? '[value="' + a.value.replace(/["\\]/g, "\\$&") + '"]' : "")
    );
  }

  function render() {
    var focused = focusedControl(),
      active = root.activeElement,
      caret = active && active.type === "text" ? active.selectionStart : null,
      searches = findAll("[data-search]").map(function (i) {
        return [i.dataset.search, i.value];
      }),
      scroll = find("main").scrollTop,
      pickScroll = findAll("[data-picker]").map(function (p) {
        return [p.dataset.picker, p.scrollTop];
      });
    setTitle("Export from Trello");
    find("main").innerHTML = optionsBody();
    find("footer").innerHTML =
      (message
        ? '<p class="note' + (message.error ? ' error" role="alert' : '" role="status') + '">' +
          esc(message.text) + "</p>"
        : "") +
      '<div class="go"><p class="summary">' + summary() + "</p>" +
      button("close", "Close") + button("export", "Export", true) + "</div>" +
      '<a class="sponsor" href="https://bridge24.com/trello/?afmc=1w" target="_blank" rel="noopener">' +
      "<span>Need interactive charts or custom reports?</span>" +
      '<img alt="Try Bridge24" src="' + chrome.runtime.getURL("icons/bridge24.png") + '"></a>';
    searches.forEach(function (search) {
      var input = find('[data-search="' + search[0] + '"]');
      if (!input || !search[1]) return;
      input.value = search[1];
      showMatches(input);
    });
    pickScroll.forEach(function (p) {
      var element = find('[data-picker="' + p[0] + '"]');
      if (element) element.scrollTop = p[1];
    });
    find("main").scrollTop = scroll;
    var control = focused && find(focused);
    if (control) {
      control.focus({ preventScroll: true });
      if (caret !== null) control.setSelectionRange(caret, caret);
    }
  }

  // After a change that does not move anything: the control in use is not redrawn
  function refreshValues() {
    find(".summary").innerHTML = summary();
    var set = function (id, value) {
      var element = find('[data-section="' + id + '"] i');
      if (element) element.textContent = value;
    };
    set("filter", filterValue());
    find('[data-section="filter"]').classList.toggle("active", terms().length > 0);
    set("done", s.doneLists || "Done");
    if (isTable()) set("columns", columnsValue());
  }

  function showOptions(newMessage) {
    view = "options";
    message = newMessage || null;
    render();
    showDialog();
    find('[data-action="export"]').focus();
    loadNeeded();
  }

  function showDialog() {
    find(".pill").hidden = true;
    if (dialog.open) return;
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute("open", "");
  }

  function hideDialog() {
    if (dialog.close) dialog.close();
    else dialog.removeAttribute("open");
  }

  function announce(textToRead) {
    find(".live").textContent = textToRead;
  }

  // Shows a view, or a small box when the user is working in Trello
  function present(title, body, footer) {
    var minimized = !dialog.open;
    setTitle(title);
    find("main").innerHTML = body;
    find("main").scrollTop = 0;
    buttons(footer);
    announce(title);
    // while an export runs, or waits for an answer, the box stays
    find('[data-action="dismiss"]').hidden = view !== "result";
    if (minimized) {
      find(".pill").hidden = false;
      find(".pill span").textContent = title;
    } else find("h1").focus();
  }

  // ---------- running the export

  function refuse(textOfMessage, selector) {
    message = { text: textOfMessage, error: true };
    render();
    var control = selector && find(selector);
    if (control) control.focus();
  }

  async function start() {
    if (view === "running") return;
    var from = view;
    message = null;
    if (from !== "options") {
      view = "options";
      render();
    }
    var exportButton = find('[data-action="export"]');
    exportButton.disabled = true;
    var owner = data;
    await loadNeeded();
    if (owner !== data || view !== "options") return;
    find('[data-action="export"]').disabled = false;

    if (s.scope !== "board") {
      var c = choices();
      if (s.scope === "cards" && !s.cardList)
        return refuse("Choose a list, then its cards.", '[data-select="cardList"]');
      if (!c.entry || c.entry.state !== "ready")
        return refuse("The " + c.group + " could not be loaded.", '[data-action="retry"]');
      // forget what has been deleted, or archived, since the last time
      s[c.group] = c.items
        .map(function (item) {
          return item.id;
        })
        .filter(function (id) {
          return s[c.group].indexOf(id) !== -1;
        });
      if (s[c.group].length === 0)
        return refuse(
          "Choose at least one " + c.group.slice(0, -1) + ".",
          '[data-search="' + c.group + '"]',
        );
    }
    if (wantsFields() && data.fields.state !== "ready")
      return refuse(
        "The custom fields could not be loaded. Try again, or export without them.",
        '[data-action="retry"]',
      );
    if (isTable() && s.rows === 1 && !s.include.checklists)
      return refuse(
        "Include checklists to use one row per checklist item.",
        '[data-group="include"][value="checklists"]',
      );
    if (isTable() && columns().every(isHidden)) {
      opened.add("columns");
      return refuse("Choose at least one column.", '[data-search="columns"]');
    }
    if (s.format === "HTML") {
      availableTwigTemplates = templates();
      s.template = currentTemplate().url;
    }
    ExportSettings.save(board, s);

    view = "running";
    run = { rows: [], current: -1, base: 0, boards: s.scope === "boards" };
    if (run.boards) {
      var names = {};
      data.boards.items.forEach(function (b) {
        names[b.id] = b.name;
      });
      run.rows = s.boards.map(function (id) {
        return { id: id, name: names[id], cards: 0, state: "waiting" };
      });
    }
    present(
      run.boards ? "Exporting " + plural(s.boards.length, "board") : "Exporting this board",
      '<p class="count">Reading the lists...</p><ul class="lists"></ul>' +
        note("Each block is up to " + CARDS_PER_BLOCK + " cards."),
      [button("cancel", "Cancel export"), button("hide", "Keep working in Trello", true)],
    );
    drawProgress();

    var result;
    try {
      result = await runExport(board, s, fields());
    } catch (error) {
      console.error("Export failed:", error);
      result = { status: "failed", message: error.message };
    }
    showResult(result);
  }

  function drawProgress() {
    if (view !== "running") return;
    var list = find(".lists");
    if (!list) return;
    while (list.children.length < run.rows.length) {
      var li = document.createElement("li");
      li.innerHTML = '<span class="name"></span><span class="blocks" aria-hidden="true"></span><span class="cards"></span>';
      li.firstChild.textContent = run.rows[list.children.length].name;
      list.append(li);
    }
    run.rows.forEach(function (r, i) {
      var li = list.children[i],
        blocks = li.children[1];
      li.className = r.state;
      while (blocks.children.length < Math.ceil(r.cards / CARDS_PER_BLOCK))
        blocks.append(document.createElement("u"));
      li.children[2].textContent = {
        waiting: "Waiting",
        reading: r.cards ? r.cards.toLocaleString("en") + " so far" : "Reading",
        done: plural(r.cards, "card"),
        failed: "Not read",
      }[r.state];
    });
    if (run.current < 0) return;
    var position =
      (run.boards ? "Board " : "List ") +
      Math.min(run.current + 1, run.rows.length) + " of " + run.rows.length;
    find(".count").textContent = run.rows.length ? position : "No lists to export";
    find(".pill span").textContent =
      "Exporting: " + position.toLowerCase() + ", " +
      plural(
        run.rows.reduce(function (sum, r) {
          return sum + r.cards;
        }, 0),
        "card",
      );
  }

  function showResult(result) {
    run = null;
    if (result.status === "cancelled")
      return backToOptions({ text: "Export cancelled. No file was created." });
    if (result.status === "refused") {
      var next = answer;
      answer = null;
      return next === "again" ? restart() : backToOptions();
    }
    view = "result";
    if (result.status === "failed")
      return present(
        "The export did not finish",
        "<p>" + esc(result.message || "Unexpected error") + "</p><p>No file was created.</p>",
        [button("back", "Back to options"), button("again", "Export again", true)],
      );
    if (result.status === "empty") {
      if (terms().length) opened.add("filter");
      return present(
        "Nothing to export",
        "<p>" +
          (terms().length
            ? "No cards match the filter: " + esc(filterValue().replace(/^./, lower)) + "."
            : "There are no cards in what you chose." +
              (s.include.archived ? "" : " Archived items are not included.")) +
          " No file was created.</p>",
        [button("back", terms().length ? "Change the filter" : "Back to options", true)],
      );
    }
    present(
      result.incomplete ? "Incomplete file ready" : "Export ready",
      '<p class="file">' + esc(result.file) + "</p><p>" +
        (result.boards > 1 ? plural(result.boards, "board") + ", " : "") +
        plural(result.lists, "list") + ", " + plural(result.cards, "card") +
        ". The file is in your browser's downloads.</p>" +
        (result.incomplete
          ? '<div class="box"><p>Missing:</p>' + problemList() + "</div>"
          : "") +
        (result.cutTexts
          ? '<div class="box"><p>' +
            (result.cutTexts === 1
              ? "1 text was too long for Excel and was cut. Export to CSV to get it in full."
              : result.cutTexts.toLocaleString("en") +
                " texts were too long for Excel and were cut. Export to CSV to get them in full.") +
            "</p></div>"
          : ""),
      [button("back", "Export something else"), button("close", "Close", true)],
    );
  }

  function problemList() {
    return (
      "<ul>" +
      exportProblems
        .map(function (p) {
          return "<li>" + esc(describeProblem(p)) + "</li>";
        })
        .join("") +
      "</ul>"
    );
  }

  function backToOptions(newMessage) {
    if (dialog.open) return showOptions(newMessage);
    // cancelled while working in Trello: nothing to interrupt
    view = "closed";
    find(".pill").hidden = true;
  }

  function restart() {
    view = "options";
    message = null;
    render();
    start();
  }

  function close() {
    if (view === "running" || view === "missing") return minimize();
    view = "closed";
    hideDialog();
    find(".pill").hidden = true;
  }

  function minimize() {
    hideDialog();
    find(".pill span").textContent = find("h1").textContent;
    find(".pill").hidden = false;
    drawProgress();
  }

  // ---------- events

  function showMatches(input) {
    var wanted = input.value.trim().toLowerCase();
    findAll('[data-picker="' + input.dataset.search + '"] label').forEach(function (label) {
      label.hidden = label.textContent.toLowerCase().indexOf(wanted) === -1;
    });
  }

  function setChosen(group, value, on) {
    var list = group === "columns" ? s.hiddenColumns : s[group];
    var present = group === "columns" ? !on : on;
    var index = list.indexOf(value);
    if (present && index === -1) list.push(value);
    if (!present && index !== -1) list.splice(index, 1);
  }

  function setAll(group, on) {
    findAll('[data-picker="' + group + '"] label:not([hidden]) input').forEach(function (input) {
      input.checked = on;
      setChosen(group, input.value, on);
    });
    refreshValues();
  }

  var actions = {
    export: start,
    close: close,
    hide: minimize,
    dismiss: close,
    show: function () {
      showDialog();
      if (view === "running") drawProgress();
      find("h1").focus();
    },
    cancel: function (target) {
      target.disabled = true;
      TrelloApi.cancel();
    },
    again: function () {
      if (view !== "missing") return restart();
      answer.resolve(false);
      answer = "again";
    },
    back: function () {
      if (view !== "missing") return showOptions();
      answer.resolve(false);
      answer = null;
    },
    partial: function () {
      answer.resolve(true);
      answer = null;
    },
    retry: function () {
      message = null;
      loadNeeded();
      render();
    },
    all: function (target) {
      setAll(target.dataset.for, true);
    },
    none: function (target) {
      setAll(target.dataset.for, false);
    },
    reset: function (target) {
      target.parentNode.insertAdjacentHTML(
        "beforeend",
        '<p class="sure">Reset all saved settings, for every board? This can\'t be undone.</p>' +
          '<button type="button" class="small" data-action="confirmReset">Reset</button> ' +
          '<button type="button" class="small" data-action="keep">Keep my settings</button>',
      );
      target.remove();
      find('[data-action="keep"]').focus();
    },
    keep: function () {
      render();
      find('[data-section="settings"] summary').focus();
    },
    confirmReset: function () {
      ExportSettings.reset();
      s = ExportSettings.load(board, getColumns(0));
      opened.clear();
      showOptions({ text: "Settings reset." });
    },
  };

  function onChange(e) {
    var t = e.target,
      group = t.dataset.group;
    if (t.dataset.search !== undefined) return;
    message = null;
    if (t.name === "scope" || t.name === "format") s[t.name] = t.value;
    else if (t.name === "rows") s.rows = Number(t.value);
    else if (t.name === "match") s.filterAll = t.value === "all";
    else if (group === "include") s.include[t.value] = t.checked;
    else if (group === "flags") s[t.value] = t.checked;
    else if (group) {
      setChosen(group, t.value, t.checked);
      return refreshValues();
    } else if (t.dataset.select) {
      s[t.dataset.select] = t.value;
      if (t.dataset.select === "cardList") s.cards = [];
    } else if (t.dataset.text !== "templateSet") return;
    loadNeeded();
    render();
  }

  function onInput(e) {
    var t = e.target;
    if (t.dataset.search !== undefined) showMatches(t);
    else if (t.dataset.text) {
      s[t.dataset.text] = t.value;
      refreshValues();
    }
  }

  function create() {
    host = document.createElement("div");
    host.id = "trelloExportWindow";
    root = host.attachShadow({ mode: "open" });
    root.innerHTML =
      "<style>" + CSS_TEXT + "</style>" +
      '<dialog aria-labelledby="title"><header><h1 id="title" tabindex="-1"></h1>' +
      '<nav><a href="https://github.com/trapias/TrelloExport/wiki" target="_blank" rel="noopener">Help</a>' +
      '<a href="https://trelloexport.trapias.it/blog/" target="_blank" rel="noopener">Blog</a></nav>' +
      '<button type="button" class="x" data-action="close" aria-label="Close">&times;</button></header>' +
      '<main></main><footer></footer><small>TrelloExport ' + VERSION + "</small></dialog>" +
      '<div class="pill" hidden><span></span><button type="button" class="small" data-action="show">Show</button>' +
      '<button type="button" class="x" data-action="dismiss" aria-label="Close">&times;</button></div>' +
      '<div class="live" role="status"></div>';
    dialog = find("dialog");
    document.body.append(host);

    root.addEventListener("click", function (e) {
      var target = e.target.closest("[data-action]");
      if (target) actions[target.dataset.action](target);
    });
    root.addEventListener("change", onChange);
    root.addEventListener("input", onInput);
    root.addEventListener(
      "toggle",
      function (e) {
        var id = e.target.dataset && e.target.dataset.section;
        if (id) opened[e.target.open ? "add" : "delete"](id);
      },
      true,
    );
    // Escape: never downloads, never loses a running export
    dialog.addEventListener("cancel", function (e) {
      e.preventDefault();
      if (view === "missing") actions.back();
      else close();
    });
    // Trello has shortcuts for single keys: what is typed here must not reach it
    ["keydown", "keypress", "keyup"].forEach(function (type) {
      window.addEventListener(
        type,
        function (e) {
          if (e.composedPath().indexOf(host) !== -1) e.stopImmediatePropagation();
        },
        true,
      );
    });

    // Trello's theme, or the one of the system
    var system = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)");
    var setTheme = function () {
      var mode = document.documentElement.getAttribute("data-color-mode");
      var dark = mode === "dark" || (mode !== "light" && system && system.matches);
      host.setAttribute("data-theme", dark ? "dark" : "light");
    };
    setTheme();
    new MutationObserver(setTheme).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-color-mode"],
    });
    if (system) system.addEventListener("change", setTheme);
  }

  return {
    open: function (idOfBoard) {
      if (!host) create();
      // an export is running or waiting for an answer: show that one
      if (view === "running" || view === "missing") return actions.show();
      board = idOfBoard;
      data = {};
      opened = new Set();
      s = ExportSettings.load(board, getColumns(0));
      showOptions();
    },

    // The lists of a board to be exported are known
    onLists: function (id, name, lists) {
      if (view !== "running") return;
      if (run.boards) {
        run.current = run.rows.findIndex(function (r) {
          return r.id === id;
        });
        run.base = 0;
        run.rows.forEach(function (r, i) {
          if (i < run.current)
            r.state = r.state === "waiting" || r.state === "failed" ? "failed" : "done";
        });
        run.rows[run.current].state = "reading";
      } else {
        setTitle('Exporting "' + name + '"');
        run.rows = lists.map(function (list) {
          return { name: list, cards: 0, state: "waiting" };
        });
        run.current = 0;
        if (run.rows[0]) run.rows[0].state = "reading";
      }
      drawProgress();
    },

    onCards: function (loaded) {
      if (view !== "running") return;
      run.rows[run.current].cards = run.base + loaded;
      drawProgress();
    },

    onListDone: function () {
      if (view !== "running") return;
      var r = run.rows[run.current];
      if (run.boards) run.base = r.cards;
      else {
        r.state = "done";
        run.current++;
        if (run.rows[run.current]) {
          run.rows[run.current].state = "reading";
          announce(r.name + " read, now " + run.rows[run.current].name);
        }
      }
      drawProgress();
    },

    onCreating: function () {
      if (view === "missing") view = "running";
      if (view !== "running") return;
      find("main").innerHTML = "<p>Creating the file...</p>";
      find("footer").innerHTML = "";
      find(".pill span").textContent = "Creating the file...";
    },

    // Asks whether to download the file although some data is missing
    confirmIncomplete: function () {
      view = "missing";
      present(
        "Some data could not be loaded",
        '<p>The file would be missing:</p><div class="box">' + problemList() + "</div>" +
          "<p>Wait a minute and export again, or choose fewer lists.</p>",
        [
          button("partial", "Download incomplete file"),
          button("back", "Back to options"),
          button("again", "Export again", true),
        ],
      );
      return new Promise(function (resolve) {
        answer = { resolve: resolve };
      });
    },
  };
})();
