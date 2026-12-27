export class Fault extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message)
  }
}
export function check(ok: unknown, code: string, message: string, status = 400): asserts ok {
  if (!ok) throw new Fault(code, message, status)
}
