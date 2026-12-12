import { describe, expect, it } from "vitest";

import { Shape, type ShapeType } from "./Shape.ts";
import {
  assertNotType,
  assertType,
  type IsExactly,
} from "./testSupport/typeAssertions.ts";

const blockerKinds = ["gated-action", "spec-ambiguity", "denied-tool"] as const;

const blocker = Shape.object(
  {
    kind: Shape.memberOf(blockerKinds),
    detail: Shape.string(),
    recommendation: Shape.string(),
  },
  { isExact: true },
);

const committed = Shape.object(
  {
    status: Shape.literal("committed"),
    branches: Shape.array(Shape.string(), { minItems: 1 }),
    notes: Shape.optional(Shape.array(Shape.string())),
  },
  { isExact: true },
);

const blocked = Shape.object(
  {
    status: Shape.literal("blocked"),
    branches: Shape.array(Shape.string(), { maxItems: 0 }),
    blockers: Shape.array(blocker, { minItems: 1 }),
  },
  { isExact: true },
);

const implementRecord = Shape.union(committed, blocked);

describe("Shape's inferred types", () => {
  it("keeps literals and makes an optional field optional", () => {
    type Committed = ShapeType<typeof committed>;
    assertType<
      IsExactly<
        Committed,
        { status: "committed"; branches: string[]; notes?: string[] }
      >
    >(true);
    assertNotType<
      IsExactly<
        Committed,
        { status: string; branches: string[]; notes?: string[] }
      >
    >(false);
    assertNotType<
      IsExactly<
        Committed,
        { status: "committed"; branches: string[]; notes: string[] }
      >
    >(false);
  });

  it("types a closed-set member as its union", () => {
    assertType<
      IsExactly<
        ShapeType<typeof blocker>["kind"],
        "gated-action" | "spec-ambiguity" | "denied-tool"
      >
    >(true);
  });

  it("types a union of variants discriminated by a literal field", () => {
    type Record = ShapeType<typeof implementRecord>;
    assertType<
      IsExactly<
        Record,
        | { status: "committed"; branches: string[]; notes?: string[] }
        | {
            status: "blocked";
            branches: string[];
            blockers: {
              kind: "gated-action" | "spec-ambiguity" | "denied-tool";
              detail: string;
              recommendation: string;
            }[];
          }
      >
    >(true);
  });

  it("types a union of a literal and a bounded array", () => {
    const allOrSome = Shape.union(
      Shape.literal("all"),
      Shape.array(Shape.integer(), { minItems: 1 }),
    );
    assertType<IsExactly<ShapeType<typeof allOrSome>, "all" | number[]>>(true);
    expect(allOrSome.validate("all")).toBe("all");
    expect(allOrSome.is([])).toBe(false);
  });

  it("types each primitive as its own type", () => {
    assertType<IsExactly<ShapeType<ReturnType<typeof Shape.number>>, number>>(
      true,
    );
    assertType<IsExactly<ShapeType<ReturnType<typeof Shape.boolean>>, boolean>>(
      true,
    );
    assertType<
      IsExactly<
        ReturnType<typeof committed.validate>,
        ShapeType<typeof committed>
      >
    >(true);
  });
});

describe("Shape's validators", () => {
  it("hand back the very value they were given", () => {
    const record = {
      status: "committed",
      branches: ["issue-1"],
      ignored: { deep: [1] },
    };
    const loose = Shape.object({
      status: Shape.literal("committed"),
      branches: Shape.array(Shape.string()),
    });
    expect(loose.validate(record)).toBe(record);
    const list = [1, 2];
    expect(Shape.array(Shape.integer()).validate(list)).toBe(list);
  });

  it.each<{ name: string; check: () => unknown; message: string }>([
    {
      name: "a wrong type",
      check: () => Shape.boolean().validate("true"),
      message: "/ must be boolean",
    },
    {
      name: "a number given text",
      check: () => Shape.number().validate("1"),
      message: "/ must be number",
    },
    {
      name: "a non-integer",
      check: () => Shape.integer().validate(1.5),
      message: "/ must be integer",
    },
    {
      name: "an integer below its minimum",
      check: () => Shape.integer({ minimum: 1 }).validate(0),
      message: "/ must be >= 1",
    },
    {
      name: "a string that is too short",
      check: () => Shape.string({ minLength: 1 }).validate(""),
      message: "/ must NOT have fewer than 1 characters",
    },
    {
      name: "a string off its pattern",
      check: () => Shape.string({ pattern: "^#\\d+$" }).validate("#x"),
      message: `/ must match pattern "^#\\d+$"`,
    },
    {
      name: "an array below its minimum",
      check: () => Shape.array(Shape.string(), { minItems: 1 }).validate([]),
      message: "/ must NOT have fewer than 1 items",
    },
    {
      name: "an array above its maximum",
      check: () => Shape.array(Shape.string(), { maxItems: 0 }).validate(["a"]),
      message: "/ must NOT have more than 0 items",
    },
    {
      name: "a missing required field",
      check: () => blocker.validate({ kind: "denied-tool", detail: "d" }),
      message: "/ must have required property 'recommendation'",
    },
    {
      name: "a wrong literal",
      check: () => Shape.literal("committed").validate("blocked"),
      message: `/ must be equal to constant: "committed"; got "blocked"`,
    },
    {
      name: "an array given an object",
      check: () => Shape.array(Shape.string()).validate({}),
      message: "/ must be array",
    },
    {
      name: "an object given an array",
      check: () => blocker.validate([]),
      message: "/ must be object",
    },
  ])("refuse $name", ({ check, message }) => {
    expect(check).toThrowError(message);
  });

  it("accept each primitive of the right kind", () => {
    expect(Shape.number().validate(1.5)).toBe(1.5);
    expect(Shape.integer({ minimum: 1 }).validate(1)).toBe(1);
    expect(Shape.boolean().validate(false)).toBe(false);
    expect(Shape.string({ minLength: 2 }).validate("ab")).toBe("ab");
    expect(Shape.string({ pattern: "^#\\d+$" }).validate("#12")).toBe("#12");
    expect(Shape.literal(true).validate(true)).toBe(true);
  });

  it("accept an optional field left out, and check it when given", () => {
    expect(committed.is({ status: "committed", branches: ["b"] })).toBe(true);
    expect(
      committed.problemsOf({
        status: "committed",
        branches: ["b"],
        notes: [1],
      }),
    ).toEqual([{ path: "/notes/0", message: "must be string" }]);
  });

  it("report every problem with its path, nested objects and arrays included", () => {
    const records = Shape.object({
      records: Shape.array(
        Shape.object({
          axis: Shape.memberOf(["standards", "spec"] as const),
          finding: Shape.integer({ minimum: 1 }),
        }),
      ),
    });
    const value = {
      records: [
        { axis: "spec", finding: 1 },
        { axis: "style", finding: 0 },
        { finding: 1.5 },
      ],
    };
    const expected = [
      {
        path: "/records/1/axis",
        message:
          'must be equal to one of the allowed values: standards, spec; got "style"',
      },
      { path: "/records/1/finding", message: "must be >= 1" },
      { path: "/records/2", message: "must have required property 'axis'" },
      { path: "/records/2/finding", message: "must be integer" },
    ];
    expect(records.problemsOf(value)).toEqual(expected);
    expect(() => records.validate(value)).toThrowError(
      [
        "The value does not fit its shape:",
        ...expected.map(({ path, message }) => `${path} ${message}`),
      ].join("\n"),
    );
  });

  it("escape a key holding a slash or tilde in its path", () => {
    const odd = Shape.object({ "a/b~c": Shape.string() });
    expect(odd.problemsOf({ "a/b~c": 1 })).toEqual([
      { path: "/a~1b~0c", message: "must be string" },
    ]);
  });
});

describe("Shape.memberOf", () => {
  it("names the path, the allowed values and the value it got", () => {
    expect(
      blocker.problemsOf({ kind: "asked", detail: "", recommendation: "" }),
    ).toEqual([
      {
        path: "/kind",
        message:
          'must be equal to one of the allowed values: gated-action, spec-ambiguity, denied-tool; got "asked"',
      },
    ]);
  });

  it("serves as a standalone guard narrowing string | undefined", () => {
    const blockerKind = Shape.memberOf(blockerKinds);
    const texts: (string | undefined)[] = ["denied-tool", "asked", undefined];
    const kinds = texts.filter((text) => blockerKind.is(text));
    expect(kinds).toEqual(["denied-tool"]);
    assertType<
      IsExactly<(typeof kinds)[number], (typeof blockerKinds)[number]>
    >(true);
    expect(blockerKind.values).toBe(blockerKinds);
  });

  it("works over a set of numbers as well as strings", () => {
    const sizes = Shape.memberOf([1, 2, 4] as const);
    assertType<IsExactly<ShapeType<typeof sizes>, 1 | 2 | 4>>(true);
    expect(sizes.validate(2)).toBe(2);
    expect(sizes.problemsOf("2")).toEqual([
      {
        path: "/",
        message: 'must be equal to one of the allowed values: 1, 2, 4; got "2"',
      },
    ]);
    expect(sizes.jsonSchema()).toEqual({ enum: [1, 2, 4] });
  });

  it("holds any JSON primitive, null and booleans included", () => {
    // eslint-disable-next-line style/no-null -- the set under test holds JSON's null
    const mixed = Shape.memberOf(["a", 1, true, null] as const);
    // eslint-disable-next-line style/no-null -- the set under test holds JSON's null
    assertType<IsExactly<ShapeType<typeof mixed>, "a" | 1 | true | null>>(true);
    // eslint-disable-next-line style/no-null -- the set under test holds JSON's null
    expect(mixed.validate(null)).toBeNull();
    expect(mixed.is(false)).toBe(false);
    // eslint-disable-next-line style/no-null -- the set under test holds JSON's null
    expect(mixed.jsonSchema()).toEqual({ enum: ["a", 1, true, null] });
  });
});

describe("Shape.object's undefined fields", () => {
  const value = { detail: "d", extra: 1, more: "m" };

  it("ignores a field it doesn't define by default", () => {
    const loose = Shape.object({ detail: Shape.string() });
    expect(loose.validate(value)).toBe(value);
  });

  it("refuses and names each one with isExact", () => {
    const exact = Shape.object({ detail: Shape.string() }, { isExact: true });
    expect(exact.problemsOf(value)).toEqual([
      { path: "/", message: "must NOT have additional property 'extra'" },
      { path: "/", message: "must NOT have additional property 'more'" },
    ]);
  });
});

describe("Shape.union", () => {
  it("accepts a value any variant accepts", () => {
    const record = {
      status: "blocked",
      branches: [],
      blockers: [{ kind: "gated-action", detail: "d", recommendation: "r" }],
    };
    expect(implementRecord.validate(record)).toBe(record);
  });

  it("tells the reader what each variant refused", () => {
    const value = { status: "blocked", branches: ["b"], blockers: [] };
    const [problem] = implementRecord.problemsOf(value);
    expect(problem).toEqual({
      path: "/",
      message:
        `must match a schema in anyOf: [variant 1: /status must be equal to constant: "committed"; got "blocked"; / must NOT have additional property 'blockers'] ` +
        "[variant 2: /branches must NOT have more than 0 items; /blockers must NOT have fewer than 1 items]",
      variants: [
        [
          {
            path: "/status",
            message: 'must be equal to constant: "committed"; got "blocked"',
          },
          {
            path: "/",
            message: "must NOT have additional property 'blockers'",
          },
        ],
        [
          { path: "/branches", message: "must NOT have more than 0 items" },
          { path: "/blockers", message: "must NOT have fewer than 1 items" },
        ],
      ],
    });
  });
});

// Each expected object is what the runner's recordSchema builders emit for the same shape, written out by hand.
describe("Shape's JSON Schema", () => {
  it("emits an exact object with its required fields", () => {
    expect(blocker.jsonSchema()).toEqual({
      type: "object",
      properties: {
        kind: { enum: ["gated-action", "spec-ambiguity", "denied-tool"] },
        detail: { type: "string" },
        recommendation: { type: "string" },
      },
      required: ["kind", "detail", "recommendation"],
      additionalProperties: false,
    });
  });

  it("leaves an optional field out of required", () => {
    const handoff = Shape.object(
      {
        conclusion: Shape.string(),
        isMechanicalFinish: Shape.optional(Shape.literal(true)),
      },
      { isExact: true },
    );
    expect(handoff.jsonSchema()).toEqual({
      type: "object",
      properties: {
        conclusion: { type: "string" },
        isMechanicalFinish: { const: true },
      },
      required: ["conclusion"],
      additionalProperties: false,
    });
  });

  it("emits an array with its bounds, and leaves items open where none may come", () => {
    expect(Shape.array(Shape.string(), { minItems: 1 }).jsonSchema()).toEqual({
      type: "array",
      items: { type: "string" },
      minItems: 1,
    });
    expect(Shape.array(Shape.string(), { maxItems: 0 }).jsonSchema()).toEqual({
      type: "array",
      items: {},
      maxItems: 0,
    });
  });

  it("emits a string's minimum length and pattern, an integer's minimum and a boolean", () => {
    expect(Shape.string({ minLength: 1 }).jsonSchema()).toEqual({
      type: "string",
      minLength: 1,
    });
    const issueRef = "^([\\w.-]+)#(\\d+)$";
    expect(Shape.string({ pattern: issueRef }).jsonSchema()).toEqual({
      type: "string",
      pattern: issueRef,
    });
    expect(Shape.integer({ minimum: 1 }).jsonSchema()).toEqual({
      type: "integer",
      minimum: 1,
    });
    expect(Shape.boolean().jsonSchema()).toEqual({ type: "boolean" });
  });

  it("emits a union as anyOf, where the runner's builders write oneOf", () => {
    expect(
      Shape.object({ record: implementRecord }, { isExact: true }).jsonSchema(),
    ).toEqual({
      type: "object",
      properties: {
        record: {
          anyOf: [
            {
              type: "object",
              properties: {
                status: { const: "committed" },
                branches: {
                  type: "array",
                  items: { type: "string" },
                  minItems: 1,
                },
                notes: { type: "array", items: { type: "string" } },
              },
              required: ["status", "branches"],
              additionalProperties: false,
            },
            {
              type: "object",
              properties: {
                status: { const: "blocked" },
                branches: { type: "array", items: {}, maxItems: 0 },
                blockers: {
                  type: "array",
                  items: blocker.jsonSchema(),
                  minItems: 1,
                },
              },
              required: ["status", "branches", "blockers"],
              additionalProperties: false,
            },
          ],
        },
      },
      required: ["record"],
      additionalProperties: false,
    });
  });

  it.each<{ name: string; schema: () => unknown }>([
    { name: "a number", schema: () => Shape.number().jsonSchema() },
    {
      name: "an undefined literal",
      schema: () => Shape.literal(undefined).jsonSchema(),
    },
    {
      name: "a closed set holding undefined",
      schema: () => Shape.memberOf(["a", undefined]).jsonSchema(),
    },
    {
      name: "a number nested in an object",
      schema: () => Shape.object({ size: Shape.number() }).jsonSchema(),
    },
  ])("fails for $name, outside the subset", ({ schema }) => {
    expect(schema).toThrowError(/outside the JSON Schema subset/);
  });
});
