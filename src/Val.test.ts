import { describe, expect, it } from "vitest";

import type { SerialDate } from "./SerialDate.ts";
import { assertType, type IsExactly } from "./testSupport/typeAssertions.ts";
import { Val, validationError } from "./Val.ts";

describe("validationError", () => {
  it("builds a plain Error naming the value and what it is not", () => {
    const error = validationError("x", "number");
    expect(error.constructor).toBe(Error);
    expect(error.message).toBe(`value "x" is not a number`);
  });
});

describe("Val.is", () => {
  it("tells each primitive apart", () => {
    expect(Val.is.string("a")).toBe(true);
    expect(Val.is.string(1)).toBe(false);
    expect(Val.is.number(1)).toBe(true);
    expect(Val.is.number("1")).toBe(false);
    expect(Val.is.boolean(false)).toBe(true);
    expect(Val.is.boolean(0)).toBe(false);
  });

  it("accepts only the empty string as emptyString", () => {
    expect(Val.is.emptyString("")).toBe(true);
    expect(Val.is.emptyString(" ")).toBe(false);
    expect(Val.is.emptyString(undefined)).toBe(false);
  });

  it("accepts only a string starting with = as a formula", () => {
    expect(Val.is.formula("=A1+B1")).toBe(true);
    expect(Val.is.formula("A1=B1")).toBe(false);
    expect(Val.is.formula("")).toBe(false);
    expect(Val.is.formula(1)).toBe(false);
  });
});

describe("Val.validate", () => {
  it("hands back a value of the right kind and throws on any other", () => {
    expect(Val.validate.string("a")).toBe("a");
    expect(() => Val.validate.string(1)).toThrowError(
      `value "1" is not a string`,
    );
    expect(Val.validate.number(1)).toBe(1);
    expect(() => Val.validate.number("1")).toThrowError(
      `value "1" is not a number`,
    );
    expect(Val.validate.boolean(false)).toBe(false);
    expect(() => Val.validate.boolean(0)).toThrowError(
      `value "0" is not a boolean`,
    );
  });

  it("takes a number or the empty string for numberOrEmpty", () => {
    expect(Val.validate.numberOrEmpty(1)).toBe(1);
    expect(Val.validate.numberOrEmpty("")).toBe("");
    expect(() => Val.validate.numberOrEmpty("1")).toThrowError(
      `value "1" is not a number or empty string`,
    );
  });
});

describe("Val.assert", () => {
  it("hands back anything but null and undefined, falsy values included", () => {
    expect(Val.assert(0)).toBe(0);
    expect(Val.assert("")).toBe("");
    expect(Val.assert(false)).toBe(false);
  });

  it("throws naming what was not found", () => {
    expect(() => Val.assert(undefined)).toThrowError("Value not found.");
    expect(() => Val.assert(null, "Row")).toThrowError("Row not found.");
  });
});

describe("Val.asError", () => {
  it("hands back the same object for an Error or a subclass", () => {
    const error = new Error("plain", { cause: "why" });
    const subclassError = new TypeError("subclass");
    expect(Val.asError(error)).toBe(error);
    expect(Val.asError(subclassError)).toBe(subclassError);
  });

  it.each<{ name: string; thrown: unknown; message: string }>([
    { name: "a string", thrown: "disk full", message: "disk full" },
    { name: "undefined", thrown: undefined, message: "undefined" },
    { name: "a number", thrown: 0, message: "0" },
    {
      name: "a plain object",
      thrown: { code: "ENOENT" },
      message: `{"code":"ENOENT"}`,
    },
    {
      name: "a list of objects",
      thrown: [{ id: 1 }, { id: 2 }],
      message: `[{"id":1},{"id":2}]`,
    },
    {
      name: "an object with text of its own",
      thrown: { code: 1, toString: () => "TypeError: from another realm" },
      message: "TypeError: from another realm",
    },
    { name: "a Map", thrown: new Map([["a", 1]]), message: "[object Map]" },
    {
      name: "an object whose JSON is undefined",
      thrown: { toJSON: () => undefined },
      message: "[object Object]",
    },
    {
      name: "an object JSON can't hold",
      thrown: { size: 1n },
      message: "[object Object]",
    },
  ])("turns $name into an Error naming it", ({ thrown, message }) => {
    const error = Val.asError(thrown);
    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({ message });
  });
});

// The calendar rules are SerialDate's; this only proves the facade delegates to it.
describe("Val.validate.date", () => {
  it("takes a whole-day serial and rejects one carrying a time of day", () => {
    expect(Val.validate.date(45292)).toBe(45292);
    expect(() => Val.validate.date(45292.5)).toThrowError(/is not a date/);
    expect(() => Val.validate.date(new Date())).toThrowError(/is not a date/);
  });

  it("hands back a SerialDate rather than a plain number", () => {
    assertType<IsExactly<ReturnType<typeof Val.validate.date>, SerialDate>>(
      true,
    );
  });

  it("narrows an unknown through Val.is.date", () => {
    expect(Val.is.date(45292)).toBe(true);
    expect(Val.is.date(new Date())).toBe(false);
  });
});
