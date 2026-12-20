const day = 86400000;
export class RequestError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export function requireThat(
  ok: unknown,
  status = 422,
  message = "Check your details",
): asserts ok {
  if (!ok) throw new RequestError(status, message);
}
export function fields(input: Record<string, unknown>, keys: string) {
  const expected = keys ? keys.split(" ") : [];
  requireThat(
    Object.keys(input).length === expected.length &&
      expected.every((key) => Object.hasOwn(input, key)),
  );
}
export function integer(value: unknown, min: number, max: number): number {
  requireThat(
    typeof value === "number" &&
      Number.isSafeInteger(value) &&
      value >= min &&
      value <= max,
  );
  return value;
}
export function label(value: unknown, max = 64): string {
  requireThat(
    typeof value === "string" &&
      value.length <= max &&
      /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .,&'()-]*$/u.test(value) &&
      value.trim() === value,
  );
  return value;
}
export function today(now: number) {
  return new Date(now + 19800000).toISOString().slice(0, 10);
}
function parse(value: unknown) {
  requireThat(typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value));
  const time = Date.parse(value + "T00:00:00Z");
  requireThat(Number.isFinite(time) && today(time) === value);
  return time;
}
export function stay(
  arrival: unknown,
  departure: unknown,
  guests: unknown,
  capacity: number,
  rate: number,
  now: number,
) {
  const start = parse(arrival),
    end = parse(departure),
    first = parse(today(now));
  const nights = (end - start) / day;
  requireThat(
    start >= first && start <= first + 365 * day && nights >= 1 && nights <= 30,
    422,
    "Choose 1–30 nights within the next year",
  );
  integer(guests, 1, capacity);
  const dates = Array.from({ length: nights }, (_, index) =>
    today(start + index * day),
  );
  return { dates, nights, rate, payable: rate * nights };
}
