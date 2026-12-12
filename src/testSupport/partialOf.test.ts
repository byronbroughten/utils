import { describe, expect, it } from "vitest";

import { partialOf } from "./partialOf.ts";
import { assertNotType, assertType, type IsExactly } from "./typeAssertions.ts";

interface Invoice {
  id: string;
  total: number;
  payer: { name: string; email: string };
}

describe("partialOf", () => {
  it("returns the given fields and leaves the others out", () => {
    expect(partialOf<Invoice>({ id: "a" })).toEqual({ id: "a" });
  });

  it("is typed as the named type, not as its partial", () => {
    type Returned = ReturnType<typeof partialOf<Invoice>>;
    assertType<IsExactly<Returned, Invoice>>(true);
    assertNotType<IsExactly<Returned, Partial<Invoice>>>(false);
  });

  it("takes a nested partial object as its own call", () => {
    const invoice = partialOf<Invoice>({
      payer: partialOf<Invoice["payer"]>({ name: "Ada" }),
    });
    expect(invoice).toEqual({ payer: { name: "Ada" } });
  });

  it("refuses a misspelled, wrongly typed or nested partial field", () => {
    // @ts-expect-error `totl` is not a field of Invoice
    partialOf<Invoice>({ totl: 1 });
    // @ts-expect-error `total` is a number
    partialOf<Invoice>({ total: "1" });
    // @ts-expect-error `payer` lacks its email
    partialOf<Invoice>({ payer: { name: "Ada" } });
  });

  it("checks the fields when the type comes from where the result goes", () => {
    // @ts-expect-error `totl` is not a field of Invoice
    const invoice: Invoice = partialOf({ totl: 1 });
    expect(invoice).toEqual({ totl: 1 });
  });
});
