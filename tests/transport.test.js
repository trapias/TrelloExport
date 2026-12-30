const test = require("node:test");
const assert = require("node:assert");
const { createWindow, read } = require("./harness");

function setup(answers, config) {
  const w = createWindow();
  w.eval(read("lib/jquery.min.js"));
  w.eval(read("lib/trelloApi.js"));
  Object.assign(w.TrelloApi.config, { baseDelay: 1, rateLimitPause: 1 }, config);
  const calls = [];
  w.$.ajax = async (req) => {
    calls.push({ url: req.url, at: Date.now(), headers: req.headers });
    const a = answers[Math.min(calls.length - 1, answers.length - 1)];
    if (typeof a === "function") return a();
    if (a.status) throw a;
    return a;
  };
  return { api: w.TrelloApi, calls };
}
const URL = "https://trello.com/1/x";

for (const status of [429, 500, 502, 503, 504, 0]) {
  test(`the caller receives the data after a ${status || "network"} error`, async () => {
    const { api, calls } = setup([{ status, statusText: "error" }, { ok: 1 }].map((a, i) => (i === 0 && !status ? () => { throw a; } : a)));
    assert.deepEqual(await api.get(URL), { ok: 1 });
    assert.equal(calls.length, 2);
  });
}

test("a timeout is retried", async () => {
  const { api } = setup([() => { throw { status: 0, statusText: "timeout" }; }, { ok: 1 }]);
  assert.deepEqual(await api.get(URL), { ok: 1 });
});

test("403 is retried once, then rejected", async () => {
  const { api, calls } = setup([{ status: 403 }]);
  await assert.rejects(api.get(URL), (e) => e.status === 403);
  assert.equal(calls.length, 2);
});

test("404 is not retried", async () => {
  const { api, calls } = setup([{ status: 404 }]);
  await assert.rejects(api.get(URL), (e) => e.status === 404);
  assert.equal(calls.length, 1);
});

test("retries stop at the limit", async () => {
  const { api, calls } = setup([{ status: 429 }], { maxAttempts: 4 });
  await assert.rejects(api.get(URL), (e) => e.status === 429);
  assert.equal(calls.length, 4);
});

test("requests stay under the limit per window", async () => {
  const { api, calls } = setup([{ ok: 1 }], { maxPerWindow: 5, windowMs: 200, maxConcurrent: 10 });
  await Promise.all(Array.from({ length: 12 }, () => api.get(URL)));
  assert.equal(calls.length, 12);
  for (let i = 5; i < calls.length; i++)
    assert.ok(calls[i].at - calls[i - 5].at >= 190, "6 requests inside one window");
});

test("no more than maxConcurrent requests run together", async () => {
  let running = 0, peak = 0;
  const { api } = setup([async () => {
    peak = Math.max(peak, ++running);
    await new Promise((r) => setTimeout(r, 5));
    running--;
    return 1;
  }], { maxConcurrent: 3 });
  await Promise.all(Array.from({ length: 12 }, () => api.get(URL)));
  assert.equal(peak, 3);
});

test("cancel rejects waiting requests and a new export works", async () => {
  const { api, calls } = setup([{ status: 429 }, { ok: 1 }], { rateLimitPause: 60000 });
  const pending = api.get(URL);
  await new Promise((r) => setTimeout(r, 20));
  api.cancel();
  await assert.rejects(pending, (e) => e.cancelled === true);
  api.reset();
  assert.deepEqual(await api.get(URL), { ok: 1 });
  assert.equal(calls.length, 2);
});
