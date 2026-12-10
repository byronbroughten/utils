import { describe, expect, it, vi } from "vitest";

import { lazy } from "./lazy.ts";

describe("lazy", () => {
  it("doesn't compute until first read", () => {
    const make = vi.fn(() => 1);
    lazy(make);
    // eslint-disable-next-line style/no-call-assertion -- the count is the contract: lazy defers the call itself, so no other outcome shows it.
    expect(make).not.toHaveBeenCalled();
  });

  it("computes once and hands back the same value on every read", () => {
    const make = vi.fn(() => ({ n: 1 }));
    const read = lazy(make);
    const first = read();
    expect(read()).toBe(first);
    // eslint-disable-next-line style/no-call-assertion -- the count is the contract: lazy promises one computation, however many reads.
    expect(make).toHaveBeenCalledTimes(1);
  });
});
