import { Val } from "./Val.ts";

export interface IndexRange {
  startIndex: number;
  endIndex: number;
}

export interface BlockMove {
  index: number;
  count: number;
  beforeIndex: number;
}

type SortKey = number | string | readonly (number | string)[];

interface KeyedItem<T> {
  item: T;
  key: SortKey;
}

export const Arr = {
  indexesFromUntil({ from, until }: { from: number; until: number }): number[] {
    const indexes: number[] = [];
    for (let i = from; i < until; i++) {
      indexes.push(i);
    }
    return indexes;
  },
  // Ascending indexes collapsed into half-open ranges, so a run costs one request.
  contiguousRanges(indexes: number[]): IndexRange[] {
    return [...indexes]
      .sort((a, b) => a - b)
      .reduce((ranges: IndexRange[], index) => {
        const last = ranges[ranges.length - 1];
        if (last && last.endIndex === index) {
          last.endIndex = index + 1;
        } else {
          ranges.push({ startIndex: index, endIndex: index + 1 });
        }
        return ranges;
      }, []);
  },
  numsInOffsetLength({ offset, length }: { offset: number; length: number }) {
    return Array.from({ length }, (_, k) => k + offset);
  },
  indexesOf(arr: readonly unknown[], value: unknown): number[] {
    return arr.flatMap((item, index) => (item === value ? [index] : []));
  },
  lastIndex(arr: readonly unknown[]): number {
    return arr.length - 1;
  },
  isLastIndex(arr: readonly unknown[], index: number): boolean {
    return Arr.lastIndex(arr) === index;
  },
  indexOrThrow<T>(arr: readonly T[], finder: (val: T) => boolean): number {
    const index = arr.findIndex(finder);
    if (index < 0) {
      throw new Error("Value not found at any index.");
    }
    return index;
  },
  validateIndexOrThrow(arr: readonly unknown[], index: number): true {
    if (index > Arr.lastIndex(arr)) {
      throw new Error(
        `The passed array does not have a value at passed idx ${index}`,
      );
    }
    return true;
  },

  compareForSort({ a, b }: { a: unknown; b: unknown }): number {
    if (typeof a === "number" && typeof b === "number") {
      return a - b;
    }
    if (typeof a === "string" && typeof b === "string") {
      return a.localeCompare(b);
    }
    if (a instanceof Date && b instanceof Date) {
      return a.getTime() - b.getTime();
    }
    const stringA = String(a);
    const stringB = String(b);
    return stringA.localeCompare(stringB);
  },
  sortAscending<A>(arr: A[]): A[] {
    return [...arr].sort((a, b) => {
      return Arr.compareForSort({ a, b });
    });
  },
  sortDescending<A>(arr: A[]): A[] {
    return [...arr].sort((a, b) => {
      return Arr.compareForSort({ a: b, b: a });
    });
  },
  sortedBy<T>(items: readonly T[], key: (item: T) => SortKey): T[] {
    return withKeys(items, key)
      .sort((a, b) => compareSortKeys({ keyA: a.key, keyB: b.key }))
      .map((keyed) => keyed.item);
  },
  sortedByDescending<T>(items: readonly T[], key: (item: T) => SortKey): T[] {
    return withKeys(items, key)
      .sort((a, b) => compareSortKeys({ keyA: b.key, keyB: a.key }))
      .map((keyed) => keyed.item);
  },

  max(nums: readonly number[]): number | undefined {
    if (nums.length === 0) return undefined;
    return Math.max(...nums);
  },
  oneOrThrow<V>(arr: readonly V[]): V {
    if (arr.length < 1) {
      throw emptyArrayError();
    }
    if (arr.length > 1) {
      throw new Error("There is more than one item in this array.");
    }
    return Val.assert(arr[0], "The only item");
  },
  firstOrThrow<V>(arr: readonly V[]): V {
    if (arr.length < 1) {
      throw emptyArrayError();
    }
    return Val.assert(arr[0], "The first item");
  },
  lastOrThrow<V>(arr: readonly V[]): V {
    const index = Arr.lastIndex(arr);
    if (index < 0) {
      throw new Error("This array has no last value—it has no value.");
    }
    return Val.assert(arr[index], "The last item");
  },
  getOnlyItem<T>(arr: T[], arrayOf?: string): T {
    const strArrayOf = arrayOf ?? "items";
    if (arr.length < 1) {
      throw new Error(`The array does not have any ${strArrayOf}`);
    }
    if (arr.length > 1) {
      throw new Error(`The array has too many ${strArrayOf}`);
    }
    return Val.assert(arr[0], "The only item");
  },
  nextRotatingValue<T>(arr: readonly T[], currentValue: T): T {
    if (arr.length === 0) {
      throw new Error("Cannot get next rotating value of an empty array.");
    }
    const currentIndex = arr.indexOf(currentValue);
    const nextIndex = (currentIndex + 1) % arr.length;
    return Val.assert(arr[nextIndex], "The next rotating value");
  },

  insert<V>({
    arr,
    value,
    index,
  }: {
    arr: readonly V[];
    value: V;
    index: number;
  }): V[] {
    const nextArr = [...arr];
    nextArr.splice(index, 0, value);
    return nextArr;
  },
  // `count` items from `index` moved to sit before the item now at `beforeIndex`.
  moveBlock<V>(
    arr: readonly V[],
    { index, count, beforeIndex }: BlockMove,
  ): V[] {
    const block = arr.slice(index, index + count);
    const rest = [...arr.slice(0, index), ...arr.slice(index + count)];
    const restBeforeIndex =
      beforeIndex > index ? beforeIndex - count : beforeIndex;
    rest.splice(restBeforeIndex, 0, ...block);
    return rest;
  },
  replaceAtIndex<V>({
    arr,
    value,
    index,
  }: {
    arr: readonly V[];
    value: V;
    index: number;
  }): V[] {
    const nextArr = [...arr];
    nextArr[index] = value;
    return nextArr;
  },
  replaceValue<T>({
    arr,
    value,
    nextValue,
  }: {
    arr: T[];
    value: T;
    nextValue: T;
  }): T[] {
    return arr.map((item) => (item === value ? nextValue : item));
  },
  upOneDimension<T>(arr: T[], innerArrsLength: number): T[][] {
    return arr.reduce(
      (arrOfArrs, item) => {
        if (arrOfArrs.length > 0) {
          const lastRow = Arr.lastOrThrow(arrOfArrs);
          if (lastRow.length === innerArrsLength) arrOfArrs.push([item]);
          else lastRow.push(item);
        }
        return arrOfArrs;
      },
      [[]] as T[][],
    );
  },

  removeFirstMatchOrThrow<T>(arr: T[], value: T): T[] {
    const index = arr.indexOf(value);
    if (index < 0) {
      throw new Error(`No value in the array matches "${value}".`);
    }
    const nextArr = [...arr];
    nextArr.splice(index, 1);
    return nextArr;
  },
  removeFirstMatchInPlace(arr: unknown[], value: unknown): void {
    const index = arr.indexOf(value);
    arr.splice(index, 1);
  },
  removeAtIndex<T>(arr: readonly T[], index: number): T[] {
    Arr.validateIndexOrThrow(arr, index);
    const nextArr = [...arr];
    nextArr.splice(index, 1);
    return nextArr;
  },
  findAndRemoveFirst<T>({
    arr,
    fn,
    shouldThrowIfMissing = false,
  }: {
    arr: T[];
    fn: (value: T) => boolean;
    shouldThrowIfMissing?: boolean;
  }): T[] {
    const nextArr = [...arr];
    const index = nextArr.findIndex(fn);
    if (shouldThrowIfMissing && index === -1) {
      throw new Error("Value not found to remove.");
    }
    if (index !== -1) nextArr.splice(index, 1);
    return nextArr;
  },
  removeLast<T>(arr: T[]): T[] {
    const nextArr = [...arr];
    nextArr.pop();
    return nextArr;
  },

  hasDuplicates(arr: unknown[]): boolean {
    return new Set(arr).size !== arr.length;
  },
  includes<T, U extends T>(arr: readonly U[], elem: T): elem is U {
    return (arr as readonly T[]).includes(elem);
  },
  has<T>(arr: T[], fn: (value: T) => boolean): boolean {
    const value = arr.find(fn);
    if (value === undefined) return false;
    return true;
  },
  findAll<T>(arr: readonly T[], fn: (value: T) => boolean): T[] {
    const workingArr = [...arr];
    const all: T[] = [];
    while (true) {
      const index = workingArr.findIndex(fn);
      if (index < 0) return all;
      all.push(Val.assert(workingArr[index], "The found item"));
      workingArr.splice(index, 1);
    }
  },
  exclude<A, B>(a: readonly A[], b: readonly B[]): Exclude<A, B>[] {
    return a.filter(
      (str) => !(b as readonly unknown[]).includes(str),
    ) as Exclude<A, B>[];
  },
  excludeStrict<A, B extends A>(
    a: readonly A[],
    ...b: readonly B[]
  ): Exclude<A, B>[] {
    return a.filter((str) => !(b as readonly A[]).includes(str)) as Exclude<
      A,
      B
    >[];
  },
  extract<A, B>(a: readonly A[], b: readonly B[]): Extract<A, B>[] {
    return a.filter((str) =>
      (b as readonly unknown[]).includes(str),
    ) as Extract<A, B>[];
  },
  extractStrict<A, B extends A>(
    a: readonly A[],
    ...b: readonly B[]
  ): Extract<A, B>[] {
    return a.filter((str) => b.includes(str as B)) as Extract<A, B>[];
  },
  extractOrder<A, B extends A>(
    a: readonly A[],
    b: readonly B[],
  ): Extract<A, B>[] {
    return b.filter((str) => a.includes(str)) as Extract<A, B>[];
  },
  combineWithoutIdenticals<A, B>(a: A[], b: B[]): (A | B)[] {
    return [...new Set([...a, ...b])];
  },
} as const;

function withKeys<T>(
  items: readonly T[],
  key: (item: T) => SortKey,
): KeyedItem<T>[] {
  return items.map((item) => ({ item, key: key(item) }));
}

// compareForSort alone would compare two tuples as strings, putting [10] before [9].
function compareSortKeys({
  keyA,
  keyB,
}: {
  keyA: SortKey;
  keyB: SortKey;
}): number {
  const a = asTuple(keyA);
  const b = asTuple(keyB);
  const sharedLength = Math.min(a.length, b.length);
  for (let i = 0; i < sharedLength; i++) {
    const order = Arr.compareForSort({ a: a[i], b: b[i] });
    if (order !== 0) return order;
  }
  return a.length - b.length;
}

// A scalar key is a one-item tuple, so a union key of both still orders 9 before [10].
function asTuple(key: SortKey): readonly (number | string)[] {
  return typeof key === "object" ? key : [key];
}

function emptyArrayError(): Error {
  return new Error("This array is empty.");
}
