import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { normalizeEthiopianPhone } from "./phone";

describe("normalizeEthiopianPhone", () => {
  it("accepts 09 and 07 local formats", () => {
    assert.equal(normalizeEthiopianPhone("0911234567"), "+251911234567");
    assert.equal(normalizeEthiopianPhone("0711234567"), "+251711234567");
  });

  it("accepts +251 and 251 prefixes", () => {
    assert.equal(normalizeEthiopianPhone("+251911234567"), "+251911234567");
    assert.equal(normalizeEthiopianPhone("251911234567"), "+251911234567");
  });

  it("accepts 9-digit without leading zero", () => {
    assert.equal(normalizeEthiopianPhone("911234567"), "+251911234567");
  });

  it("rejects invalid numbers", () => {
    assert.equal(normalizeEthiopianPhone("0811234567"), null);
    assert.equal(normalizeEthiopianPhone("+25191123456"), null);
    assert.equal(normalizeEthiopianPhone(""), null);
  });
});