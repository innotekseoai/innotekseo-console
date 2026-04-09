import path from "node:path";

const BLOCKED_PATTERNS = [
  /^\.env($|\.)/,
  /^credentials\./,
  /^secrets\./,
  /^\.secrets$/,
  /^\.secret$/,
  /^\.credentials$/,
  /^id_rsa/,
  /^id_ed25519/,
  /\.pem$/,
  /\.key$/,
];

export class Sandbox {
  private readonly root: string;

  constructor(projectDirectory: string) {
    this.root = path.resolve(projectDirectory);
  }

  isAllowed(filePath: string): boolean {
    const resolved = path.isAbsolute(filePath) ? path.resolve(filePath) : path.resolve(this.root, filePath);
    if (!resolved.startsWith(this.root + path.sep) && resolved !== this.root) {
      return false;
    }
    const relative = path.relative(this.root, resolved);
    const segments = relative.split(path.sep);
    for (const segment of segments) {
      for (const pattern of BLOCKED_PATTERNS) {
        if (pattern.test(segment)) {
          return false;
        }
      }
    }
    return true;
  }

  resolve(filePath: string): string {
    // Strip accidental project dir prefix (e.g., "web/src/..." when root is already "web/")
    const rootName = path.basename(this.root);
    if (filePath.startsWith(rootName + "/") || filePath.startsWith(rootName + path.sep)) {
      filePath = filePath.slice(rootName.length + 1);
    }
    // Resolve relative paths against the project root, not cwd
    const resolved = path.isAbsolute(filePath) ? path.resolve(filePath) : path.resolve(this.root, filePath);
    if (!resolved.startsWith(this.root + path.sep) && resolved !== this.root) {
      throw new Error(`Path outside sandbox: ${filePath}`);
    }
    const relative = path.relative(this.root, resolved);
    const segments = relative.split(path.sep);
    for (const segment of segments) {
      for (const pattern of BLOCKED_PATTERNS) {
        if (pattern.test(segment)) {
          throw new Error(`Blocked file pattern: ${segment}`);
        }
      }
    }
    return resolved;
  }

  getRoot(): string {
    return this.root;
  }
}
