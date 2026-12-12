// NoInfer makes the caller's type the one checked: inferred from the fields, a misspelled one would pass.
export function partialOf<T extends object>(fields: NoInfer<Partial<T>>): T {
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- a partial fixture stands in for the whole type, which is this helper's one job
  return fields as T;
}
