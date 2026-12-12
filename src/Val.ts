import { SerialDate } from "./SerialDate.ts";

export function validationError(value: unknown, notAWhat: string): Error {
  return new Error(`value "${value}" is not a ${notAWhat}`);
}

interface PrimitiveValueNamesToTypes {
  string: string;
  number: number;
  boolean: boolean;
  date: SerialDate;
}
export type PrimitiveValueName = keyof PrimitiveValueNamesToTypes;
export type PureValue<VN extends PrimitiveValueName> =
  PrimitiveValueNamesToTypes[VN];

const is = {
  string(value: unknown): value is string {
    return typeof value === "string";
  },
  emptyString(value: unknown): value is "" {
    return value === "";
  },
  formula(value: unknown): value is string {
    return typeof value === "string" && value[0] === "=";
  },
  number(value: unknown): value is number {
    return typeof value === "number";
  },
  boolean(value: unknown): value is boolean {
    return typeof value === "boolean";
  },
  date(value: unknown): value is SerialDate {
    return SerialDate.isSerial(value);
  },
};

const validate = {
  string(value: unknown): string {
    if (is.string(value)) {
      return value;
    }
    throw validationError(value, "string");
  },
  number(value: unknown): number {
    if (is.number(value)) {
      return value;
    }
    throw validationError(value, "number");
  },
  numberOrEmpty(value: unknown): number | "" {
    if (is.number(value) || is.emptyString(value)) {
      return value;
    }
    throw validationError(value, "number or empty string");
  },
  boolean(value: unknown): boolean {
    if (is.boolean(value)) {
      return value;
    }
    throw validationError(value, "boolean");
  },
  date(value: unknown): SerialDate {
    if (is.date(value)) {
      return value;
    }
    throw validationError(value, "date");
  },
};

function assert<T>(
  value: T | null | undefined,
  whatNotFound: string = "Value",
): T {
  if (value === null || value === undefined) {
    throw new Error(`${whatNotFound} not found.`);
  }
  return value;
}

function asError(thrown: unknown): Error {
  return thrown instanceof Error ? thrown : new Error(thrownText(thrown));
}

function thrownText(thrown: unknown): string {
  if (typeof thrown !== "object") {
    return String(thrown);
  }
  try {
    const text = String(thrown);
    if (text !== "[object Object]" && !Array.isArray(thrown)) {
      return text;
    }
    const json: string | undefined = JSON.stringify(thrown);
    return json ?? text;
  } catch {
    // JSON refuses a cycle or a bigint, String an object with no prototype, and a throw here would hide the caller's error.
    return Object.prototype.toString.call(thrown);
  }
}

export const Val = {
  is,
  validate,
  assert,
  asError,
};
