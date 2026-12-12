# Writing a utility

Rules for `src/`, layered on the general style doc that ships with `@byronbroughten/code-style` ([`docs/code-style.md`](https://github.com/byronbroughten/code-style/blob/master/docs/code-style.md) in that package).

- **A bundle takes a short abbreviation of its subject (`Str`, `Obj`, `Arr`, `Val`) or the name of the type it works on (`SerialDate`, `SerialDateTime`)**; a type's name tells a reader what the members take and return. A new bundle gets its own subpath in `package.json`'s `exports`.
- **A custom generic utility type lives in the bundle whose subject it transforms**, PascalCase, one transform per name: string template types in `Str.ts` (`RemoveFirstN`), object and union types in `Obj.ts` (`StrictOmit`) or a type-only file under `Obj/` (`MergeUnion`). Verify it with `IsExactly` / `assertType` / `assertNotType` from `src/testSupport/typeAssertions.ts`.
- **`for…in` is allowed here**: these are the structural utilities the general style doc reserves it for.
- **A type assertion such as `as unknown as X` is an escape hatch for generic structural-typing gymnastics in the structural bundles' source (`Obj`, `Obj/`, `Arr`), which lint exempts from the no-assertion rule; their tests aren't exempt.** A cast elsewhere in utils takes an `eslint-disable-next-line` giving its reason after `--`, as an `as any` does anywhere, since lint rejects explicit `any`.
