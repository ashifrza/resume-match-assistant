import assert from "node:assert/strict";
import test from "node:test";
import { handleRequestError, recordFailure } from "../src/lib/monitoring.ts";

function capture(t) {
  const lines = [];
  for (const method of ["warn", "error"]) {
    t.mock.method(console, method, (...args) => lines.push(args));
  }
  return lines;
}

test("request errors emit only predefined fields, without error or request data", t => {
  const lines = capture(t);
  const privateValue = "synthetic@example.com?code=TEST_PRIVATE_VALUE";
  const request = { path: "/auth/confirm?" + privateValue, headers: { cookie: privateValue } };
  for (const routeType of ["render", "route", "action", "proxy", privateValue]) {
    handleRequestError(new Error(privateValue), request, { routeType, routePath: privateValue });
  }
  assert.equal(lines.length, 5);
  assert.ok(!JSON.stringify(lines).includes(privateValue));
  assert.deepEqual(lines.map(args => {
    assert.equal(args.length, 1);
    const data = JSON.parse(args[0]);
    assert.equal(data.service, "matchwise");
    assert.ok(Number.isFinite(Date.parse(data.timestamp)));
    assert.deepEqual(Object.keys(data).sort(), ["alert", "count", "event", "level", "service", "timestamp"]);
    return data.event;
  }), ["server.render", "server.route", "server.action", "server.proxy", "server.unknown"]);
});

test("unknown labels, free-form statuses and extra arguments cannot inject log data", t => {
  const lines = capture(t);
  for (const value of ["constructor", "__proto__", "reports.save\\nprivate", { toString: () => "reports.read" }]) {
    recordFailure(value, 503);
  }
  recordFailure("reports.read", "500 private", { password: "private" });
  recordFailure("reports.read", { toJSON: () => "private" });
  recordFailure("reports.read", 123456789);
  assert.equal(lines.length, 3);
  assert.ok(!JSON.stringify(lines).includes("private"));
  for (const [line] of lines) assert.equal(JSON.parse(line).status, undefined);
});

test("one alert per category per window, with bounded output during bursts", t => {
  const lines = capture(t);
  let now = 1000000;
  t.mock.method(Date, "now", () => now);
  for (let i = 0; i < 1000; i++) {
    recordFailure("stripe.signature", 400);
    recordFailure("gemini.ocr", 503);
    recordFailure("reports.save");
  }
  assert.ok(lines.length < 50);
  now += 300000;
  recordFailure("reports.save");
  const alerts = lines.map(([line]) => JSON.parse(line)).filter(entry => entry.alert);
  assert.deepEqual(alerts.map(({ event, count, status }) => [event, count, status]), [
    ["reports.save", 1, undefined], ["gemini.ocr", 3, 503], ["stripe.signature", 10, 400],
    ["reports.save", 1, undefined],
  ]);
});

test("a broken log stream does not interrupt the original request", t => {
  t.mock.method(console, "error", () => { throw new Error("closed"); });
  assert.doesNotThrow(() => recordFailure("limits.unavailable", 503));
});
