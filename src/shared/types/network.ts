export class ApiError extends Error {
  readonly statusCode: number
  /** Machine-readable error code from the response body, when the API sends one. */
  readonly code: string | undefined

  constructor(message: string, statusCode: number, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.statusCode = statusCode
    this.code = code
  }
}
