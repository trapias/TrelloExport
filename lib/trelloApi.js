/*
 * Single entry point for Trello API requests.
 * - keeps the request rate under Trello's limit (100 requests per 10 seconds per token)
 * - retries temporary errors; the returned promise settles only with the final outcome
 * - lets the user cancel a running export
 */
var TrelloApi = (function () {
  var config = {
    maxConcurrent: 4,
    maxPerWindow: 80, // below the documented 100, to leave room for Trello's own page
    windowMs: 10000,
    timeout: 60000,
    maxAttempts: 5,
    maxForbiddenAttempts: 2, // 403 can be a temporary block or a real denial
    baseDelay: 1000,
    maxDelay: 30000,
    rateLimitPause: 10000, // a 429 is only lifted when Trello's window expires
  };

  var queue = [],
    running = 0,
    sent = [], // times of the requests in the current window
    pausedUntil = 0,
    timer = null,
    cancelled = false,
    active = []; // every request not settled yet

  function cancelledError() {
    return {
      cancelled: true,
      status: 0,
      statusText: "cancelled",
      responseText: "",
      message: "Export cancelled",
    };
  }

  // Trello answers 504 (or 403) when a single request asks for too much data
  function isTooHeavy(error) {
    return (
      error.status === 504 ||
      error.status === 403 ||
      error.statusText === "timeout"
    );
  }

  function isTemporary(error, attempt) {
    if (error.status === 403) return attempt < config.maxForbiddenAttempts;
    var temporary =
      error.status === 429 ||
      error.status >= 500 ||
      error.status === 0 ||
      error.statusText === "timeout";
    return temporary && attempt < config.maxAttempts;
  }

  function schedule(delay) {
    if (timer !== null) return;
    timer = setTimeout(function () {
      timer = null;
      pump();
    }, delay);
  }

  function pump() {
    while (queue.length > 0 && running < config.maxConcurrent) {
      var now = Date.now();
      while (sent.length > 0 && now - sent[0] >= config.windowMs) sent.shift();
      if (now < pausedUntil) return schedule(pausedUntil - now);
      if (sent.length >= config.maxPerWindow)
        return schedule(config.windowMs - (now - sent[0]));
      sent.push(now);
      send(queue.shift());
    }
  }

  async function send(job) {
    running++;
    job.attempt++;
    try {
      var data = await $.ajax({
        headers: { "x-trello-user-agent-extension": "TrelloExport" },
        url: job.url,
        dataType: "json",
        timeout: config.timeout,
      });
      settle(job, job.resolve, data);
    } catch (error) {
      if (!job.settled) retryOrReject(job, error);
    } finally {
      running--;
      pump();
    }
  }

  function settle(job, callback, value) {
    if (job.settled) return;
    job.settled = true;
    active.splice(active.indexOf(job), 1);
    callback(value);
  }

  function retryOrReject(job, error) {
    if (job.canShrink && isTooHeavy(error))
      return settle(job, job.reject, error);
    if (!isTemporary(error, job.attempt)) return settle(job, job.reject, error);
    console.warn(
      "[TrelloExport] Request failed with status " +
        error.status +
        ", attempt " +
        job.attempt +
        ": retrying",
    );
    if (error.status === 429) {
      // every request would be refused: hold the whole queue
      pausedUntil = Date.now() + config.rateLimitPause * (1 + Math.random() / 5);
      queue.unshift(job);
      return;
    }
    var delay = Math.min(
      config.baseDelay * Math.pow(2, job.attempt - 1),
      config.maxDelay,
    );
    setTimeout(
      function () {
        if (job.settled) return;
        queue.unshift(job);
        pump();
      },
      delay * (1 + Math.random() / 2),
    );
  }

  return {
    config: config,

    isTooHeavy: isTooHeavy,

    // canShrink: the caller will ask for less data instead of repeating the request
    get: function (url, canShrink) {
      if (cancelled) return Promise.reject(cancelledError());
      return new Promise(function (resolve, reject) {
        var job = {
          url: url,
          resolve: resolve,
          reject: reject,
          attempt: 0,
          canShrink: canShrink === true,
        };
        active.push(job);
        queue.push(job);
        pump();
      });
    },

    // Rejects pending and new requests with { cancelled: true }, until reset().
    cancel: function () {
      cancelled = true;
      queue = [];
      active.slice().forEach(function (job) {
        settle(job, job.reject, cancelledError());
      });
    },

    reset: function () {
      cancelled = false;
      pausedUntil = 0;
      clearTimeout(timer);
      timer = null;
      pump();
    },
  };
})();
