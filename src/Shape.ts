// One definition of a parsed shape gives its inferred type, a validator naming every problem's path, and a JSON Schema; plain functions, so it runs in Apps Script and a hook process alike.

// eslint-disable-next-line style/no-null -- parsed JSON carries null, so a closed set or literal may hold it
export type Literal = string | number | boolean | null | undefined;

export interface Problem {
  // Slash-separated with array indexes, such as `/records/0/axis`; `/` for the root.
  readonly path: string;
  readonly message: string;
  // A union's problem: what each variant found wrong, in the variants' order.
  readonly variants?: readonly (readonly Problem[])[];
}

export type JsonSchema = Record<string, unknown>;

export interface Definition<T> {
  // Hands back the value it was given, typed, or throws naming every problem.
  validate(value: unknown): T;
  problemsOf(value: unknown): readonly Problem[];
  is(value: unknown): value is T;
  // Throws for a shape outside the subset the runner's records use, rather than give a wrong schema.
  jsonSchema(): JsonSchema;
  // `path` is "" at the root; a combinator passes each child its own path.
  problemsAt(value: unknown, path: string): readonly Problem[];
}

export interface ClosedSet<T extends Literal> extends Definition<T> {
  readonly values: readonly T[];
}

export interface OptionalField<T> {
  readonly optional: Definition<T>;
}

export type ShapeType<D> = D extends Definition<infer T> ? T : never;

type Fields = Record<string, Definition<unknown> | OptionalField<unknown>>;

type FieldType<F> = F extends OptionalField<infer T> ? T : ShapeType<F>;

type RequiredKeys<FS extends Fields> = {
  [K in keyof FS]: FS[K] extends OptionalField<unknown> ? never : K;
}[keyof FS];

type Flat<O> = { [K in keyof O]: O[K] };

export type ObjectOf<FS extends Fields> = Flat<
  { [K in RequiredKeys<FS>]: FieldType<FS[K]> } & {
    [K in Exclude<keyof FS, RequiredKeys<FS>>]?: FieldType<FS[K]>;
  }
>;

export interface StringRules {
  minLength?: number;
  pattern?: string;
}

export interface IntegerRules {
  minimum?: number;
}

export interface ArrayBounds {
  minItems?: number;
  maxItems?: number;
}

export interface ObjectOptions {
  // Refuses a field the definition doesn't name, and emits `additionalProperties: false`.
  isExact?: boolean;
}

interface Checker {
  problemsAt(value: unknown, path: string): readonly Problem[];
  jsonSchema(): JsonSchema;
}

const noProblems: readonly Problem[] = [];

function definitionOf<T>(checker: Checker): Definition<T> {
  return {
    problemsAt: checker.problemsAt,
    jsonSchema: checker.jsonSchema,
    validate(value) {
      const problems = checker.problemsAt(value, "");
      if (hasNoProblems<T>(value, problems)) return value;
      throw new Error(messageOf(problems));
    },
    problemsOf(value) {
      return checker.problemsAt(value, "");
    },
    is(value): value is T {
      return checker.problemsAt(value, "").length === 0;
    },
  };
}

// The checker just walked the value against T's definition, so an empty list is the proof.
function hasNoProblems<T>(
  _value: unknown,
  problems: readonly Problem[],
): _value is T {
  return problems.length === 0;
}

function messageOf(problems: readonly Problem[]): string {
  return `The value does not fit its shape:\n${problems.map(textOf).join("\n")}`;
}

function textOf(problem: Problem): string {
  return `${problem.path} ${problem.message}`;
}

function problemAt({ path, message }: Problem): Problem {
  return { path: path === "" ? "/" : path, message };
}

// JSON Pointer escaping, as Ajv writes a key holding `~` or `/`.
function childPath(path: string, key: string | number): string {
  const escaped = String(key).replaceAll("~", "~0").replaceAll("/", "~1");
  return `${path}/${escaped}`;
}

function valueText(value: unknown): string {
  return JSON.stringify(value) ?? String(value);
}

function outsideSubset(what: string): Error {
  return new Error(`${what} is outside the JSON Schema subset Shape emits`);
}

function string(rules: StringRules = {}): Definition<string> {
  const { minLength, pattern } = rules;
  const regex = pattern === undefined ? undefined : new RegExp(pattern, "u");
  return definitionOf({
    problemsAt(value, path) {
      if (typeof value !== "string") {
        return [problemAt({ path, message: "must be string" })];
      }
      const problems: Problem[] = [];
      // Ajv counts code points, not UTF-16 units.
      if (minLength !== undefined && [...value].length < minLength) {
        problems.push(
          problemAt({
            path,
            message: `must NOT have fewer than ${minLength} characters`,
          }),
        );
      }
      if (regex !== undefined && !regex.test(value)) {
        problems.push(
          problemAt({ path, message: `must match pattern "${pattern}"` }),
        );
      }
      return problems;
    },
    jsonSchema() {
      return {
        type: "string",
        ...(minLength === undefined ? {} : { minLength }),
        ...(pattern === undefined ? {} : { pattern }),
      };
    },
  });
}

function number(): Definition<number> {
  return definitionOf({
    problemsAt(value, path) {
      if (typeof value === "number") return noProblems;
      return [problemAt({ path, message: "must be number" })];
    },
    jsonSchema() {
      throw outsideSubset("A number that may hold a fraction");
    },
  });
}

function integer(rules: IntegerRules = {}): Definition<number> {
  const { minimum } = rules;
  return definitionOf({
    problemsAt(value, path) {
      if (typeof value !== "number" || !Number.isInteger(value)) {
        return [problemAt({ path, message: "must be integer" })];
      }
      if (minimum !== undefined && value < minimum) {
        return [problemAt({ path, message: `must be >= ${minimum}` })];
      }
      return noProblems;
    },
    jsonSchema() {
      return { type: "integer", ...(minimum === undefined ? {} : { minimum }) };
    },
  });
}

function boolean(): Definition<boolean> {
  return definitionOf({
    problemsAt(value, path) {
      if (typeof value === "boolean") return noProblems;
      return [problemAt({ path, message: "must be boolean" })];
    },
    jsonSchema() {
      return { type: "boolean" };
    },
  });
}

function literal<const T extends Literal>(expected: T): Definition<T> {
  return definitionOf({
    problemsAt(value, path) {
      if (value === expected) return noProblems;
      return [
        problemAt({
          path,
          message: `must be equal to constant: ${valueText(expected)}; got ${valueText(value)}`,
        }),
      ];
    },
    jsonSchema() {
      if (expected === undefined) throw outsideSubset("An undefined literal");
      return { const: expected };
    },
  });
}

// The closed set's guard and field definition in one, its union derived from the list.
function memberOf<const T extends Literal>(values: readonly T[]): ClosedSet<T> {
  const allowed = new Set<unknown>(values);
  const allowedText = values.map(String).join(", ");
  return {
    values,
    ...definitionOf<T>({
      problemsAt(value, path) {
        if (allowed.has(value)) return noProblems;
        return [
          problemAt({
            path,
            message: `must be equal to one of the allowed values: ${allowedText}; got ${valueText(value)}`,
          }),
        ];
      },
      jsonSchema() {
        if (allowed.has(undefined)) {
          throw outsideSubset("A closed set holding undefined");
        }
        return { enum: [...values] };
      },
    }),
  };
}

function optional<T>(definition: Definition<T>): OptionalField<T> {
  return { optional: definition };
}

function array<T>(
  items: Definition<T>,
  bounds: ArrayBounds = {},
): Definition<T[]> {
  const { minItems, maxItems } = bounds;
  return definitionOf({
    problemsAt(value, path) {
      if (!Array.isArray(value)) {
        return [problemAt({ path, message: "must be array" })];
      }
      const list: readonly unknown[] = value;
      const problems: Problem[] = [];
      if (minItems !== undefined && list.length < minItems) {
        problems.push(
          problemAt({
            path,
            message: `must NOT have fewer than ${minItems} items`,
          }),
        );
      }
      if (maxItems !== undefined && list.length > maxItems) {
        problems.push(
          problemAt({
            path,
            message: `must NOT have more than ${maxItems} items`,
          }),
        );
      }
      for (const [index, item] of list.entries()) {
        problems.push(...items.problemsAt(item, childPath(path, index)));
      }
      return problems;
    },
    jsonSchema() {
      // An array that may hold no item leaves its items open, as the runner's empty branch list does.
      return {
        type: "array",
        items: maxItems === 0 ? {} : items.jsonSchema(),
        ...(minItems === undefined ? {} : { minItems }),
        ...(maxItems === undefined ? {} : { maxItems }),
      };
    },
  });
}

interface FieldEntry {
  key: string;
  definition: Definition<unknown>;
  isOptional: boolean;
}

function object<FS extends Fields>(
  fields: FS,
  options: ObjectOptions = {},
): Definition<ObjectOf<FS>> {
  const { isExact = false } = options;
  const entries: FieldEntry[] = Object.entries(fields).map(([key, field]) =>
    "optional" in field
      ? { key, definition: field.optional, isOptional: true }
      : { key, definition: field, isOptional: false },
  );
  const known = new Set(entries.map((entry) => entry.key));
  return definitionOf({
    problemsAt(value, path) {
      if (!isRecord(value)) {
        return [problemAt({ path, message: "must be object" })];
      }
      const problems: Problem[] = [];
      for (const { key, definition, isOptional } of entries) {
        const fieldValue = Object.prototype.hasOwnProperty.call(value, key)
          ? value[key]
          : undefined;
        if (fieldValue !== undefined) {
          problems.push(
            ...definition.problemsAt(fieldValue, childPath(path, key)),
          );
        } else if (!isOptional) {
          problems.push(
            problemAt({
              path,
              message: `must have required property '${key}'`,
            }),
          );
        }
      }
      if (!isExact) return problems;
      for (const key of Object.keys(value)) {
        if (!known.has(key)) {
          problems.push(
            problemAt({
              path,
              message: `must NOT have additional property '${key}'`,
            }),
          );
        }
      }
      return problems;
    },
    jsonSchema() {
      const properties: JsonSchema = {};
      for (const { key, definition } of entries) {
        properties[key] = definition.jsonSchema();
      }
      return {
        type: "object",
        properties,
        required: entries
          .filter((entry) => !entry.isOptional)
          .map((entry) => entry.key),
        ...(isExact ? { additionalProperties: false } : {}),
      };
    },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  // eslint-disable-next-line style/no-null -- parsed JSON carries null, and typeof calls it an object
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function union<const DS extends readonly Definition<unknown>[]>(
  ...variants: DS
): Definition<ShapeType<DS[number]>> {
  return definitionOf({
    problemsAt(value, path) {
      const found: (readonly Problem[])[] = [];
      for (const variant of variants) {
        const problems = variant.problemsAt(value, path);
        if (problems.length === 0) return noProblems;
        found.push(problems);
      }
      const refusals = found.map(
        (problems, index) =>
          `[variant ${index + 1}: ${problems.map(textOf).join("; ")}]`,
      );
      return [
        {
          ...problemAt({
            path,
            message: `must match a schema in anyOf: ${refusals.join(" ")}`,
          }),
          variants: found,
        },
      ];
    },
    jsonSchema() {
      return { anyOf: variants.map((variant) => variant.jsonSchema()) };
    },
  });
}

export const Shape = {
  string,
  number,
  integer,
  boolean,
  literal,
  memberOf,
  optional,
  array,
  object,
  union,
};
