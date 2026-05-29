export class ScannerInputError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = 'ScannerInputError';
    this.statusCode = statusCode;
  }
}
