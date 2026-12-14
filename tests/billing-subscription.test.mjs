import assert from "node:assert/strict";
import test from "node:test";
import { subscriptionUpdate } from "../src/lib/billing/subscription.ts";

const account = {
  user_id: "user_a", provider_customer_id: "cus_a", provider_subscription_id: null, status: "incomplete",
};
const item = {
  quantity: 1, current_period_end: 2_000_000_000,
  price: { id: "price_pro", type: "recurring", livemode: false },
};
const subscription = {
  id: "sub_a", customer: "cus_a", status: "active", metadata: { app_user_id: account.user_id },
  livemode: false, cancel_at_period_end: false, items: { data: [item], has_more: false },
};
const linked = { ...account, provider_subscription_id: "sub_a", status: "active" };
const update = (changes, row = account) => subscriptionUpdate(row, { ...subscription, ...changes }, "price_pro");

test("only a verified active or trialing test subscription grants Pro", () => {
  for (const status of ["active", "trialing"]) {
    assert.equal(update({ status, customer: { id: "cus_a" } }).plan_key, "pro");
  }
  for (const status of ["incomplete", "incomplete_expired", "past_due", "paused", "canceled", "unpaid"]) {
    assert.equal(update({ status }, linked).plan_key, "free");
  }
  assert.equal(update({ livemode: true }), null);
  assert.equal(update({ customer: "cus_b" }), null);
  assert.equal(update({ customer: "cus_b" }, linked), null);
  assert.throws(() => update({ status: "unknown" }));
});

test("unverified purchases cannot attach and a changed subscription loses Pro", () => {
  for (const changes of [
    { metadata: {} }, { metadata: { app_user_id: "user_b" } },
    { items: { data: [] } }, { items: { data: [item, item] } },
    { items: { data: [item], has_more: true } },
    ...[{ quantity: 2 }, { current_period_end: null }, { current_period_end: 0 },
      { price: { ...item.price, id: "price_other" } }, { price: { ...item.price, type: "one_time" } },
      { price: { ...item.price, livemode: true } }].map(fields => ({ items: { data: [{ ...item, ...fields }] } })),
  ]) {
    assert.equal(update(changes), null);
    assert.equal(update(changes, linked).plan_key, "free");
  }
});

test("renewal extends the period and scheduled cancellation retains the paid period", () => {
  const renewed = update({ items: { data: [{ ...item, current_period_end: 2_100_000_000 }] } }, linked);
  assert.equal(renewed.current_period_ends_at, new Date(2_100_000_000_000).toISOString());
  assert.equal(update({ cancel_at_period_end: true }, linked).plan_key, "pro");
  assert.equal(update({ status: "canceled" }, linked).plan_key, "free");
});

test("replacement requires the previous subscription to end and ignores its late events", () => {
  const ended = { ...linked, status: "canceled" };
  assert.equal(update({ id: "sub_b" }, linked), null);
  assert.equal(update({}, ended), null);
  assert.equal(update({ id: "sub_b" }, ended).plan_key, "pro");
  assert.equal(update({ status: "canceled" }, { ...linked, provider_subscription_id: "sub_b" }), null);
});
