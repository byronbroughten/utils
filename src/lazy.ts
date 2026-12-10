export function lazy<T>(make: () => T): () => T {
  let isMade = false;
  let value: T;
  return () => {
    if (!isMade) {
      value = make();
      isMade = true;
    }
    return value;
  };
}
