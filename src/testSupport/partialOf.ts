// NoInfer makes the caller's type the one checked: inferred from the fields, a misspelled one would pass.
export function partialOf<T extends object>(fields: NoInfer<Partial<T>>): T {
  return fields as T;
}
