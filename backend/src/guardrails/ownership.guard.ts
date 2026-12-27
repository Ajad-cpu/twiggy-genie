import { check } from '../utils/errors.js'
export function owned<T extends { userId: string }>(
  resource: T | null,
  userId: string,
  code = 'NOT_FOUND',
): T {
  check(resource?.userId === userId, code, 'Resource not found.', 404)
  return resource
}
