/**
 * Values that can be exported to JSON without loss.
 */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

export function isJsonValue(value: unknown): value is JsonValue {
  interface Frame {
    readonly value: unknown;
    readonly leaving: boolean;
  }

  const stack: Frame[] = [{ value, leaving: false }];
  const ancestors = new WeakSet<object>();

  while (stack.length > 0) {
    const frame = stack.pop();
    if (frame === undefined) {
      break;
    }

    const current = frame.value;
    if (frame.leaving) {
      if (typeof current === "object" && current !== null) {
        ancestors.delete(current);
      }
      continue;
    }

    if (current === null) {
      continue;
    }

    switch (typeof current) {
      case "string":
      case "boolean":
        continue;
      case "number":
        if (Number.isFinite(current)) {
          continue;
        }
        return false;
      case "object": {
        if (ancestors.has(current)) {
          return false;
        }

        if (Array.isArray(current)) {
          ancestors.add(current);
          stack.push({ value: current, leaving: true });
          for (let index = current.length - 1; index >= 0; index -= 1) {
            stack.push({ value: current[index], leaving: false });
          }
          continue;
        }

        const prototype = Object.getPrototypeOf(current);
        if (prototype !== Object.prototype && prototype !== null) {
          return false;
        }

        ancestors.add(current);
        stack.push({ value: current, leaving: true });
        const keys = Object.keys(current);
        for (let index = keys.length - 1; index >= 0; index -= 1) {
          const key = keys[index];
          if (key !== undefined) {
            stack.push({
              value: (current as Record<string, unknown>)[key],
              leaving: false,
            });
          }
        }
        continue;
      }
      default:
        return false;
    }
  }

  return true;
}
