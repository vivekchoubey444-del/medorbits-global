
/**
 * ============================================================================
 * MEDORBITS GLOBAL | CODEQL JAVASCRIPT PATH TRAVERSAL DETECTION
 * File: /.github/codeql/queries/customs/javascript/queries/path-traversal.ql
 * Version: 1.0.0
 *
 * Query: medorbits/javascript-path-traversal
 * Language: JavaScript / TypeScript
 * Kind: problem
 * Severity: error
 * Precision: medium
 *
 * PURPOSE
 *   Identify potentially unsafe filesystem operations involving
 *   externally controlled path values.
 *
 * TARGET APIS
 *   - fs.readFile / fs.readFileSync
 *   - fs.writeFile / fs.writeFileSync
 *   - fs.appendFile / fs.appendFileSync
 *   - fs.createReadStream / fs.createWriteStream
 *   - fs.unlink / fs.unlinkSync
 *   - fs.rm / fs.rmSync
 *
 * SECURITY
 *   - Resolve paths against a trusted base directory.
 *   - Verify the resolved path remains inside the permitted directory.
 *   - Account for symbolic links and platform-specific path semantics.
 *   - Do not rely on string-prefix checks as path containment validation.
 * ============================================================================
 */

import javascript
import semmle.javascript.security.dataflow.PathInjectionQuery

/**
 * The standard CodeQL PathInjectionQuery library models untrusted
 * path data flowing into filesystem operations.
 */
import PathInjection::Flow

from PathInjection::Flow::PathNode source,
     PathInjection::Flow::PathNode sink
where
  PathInjection::Flow::flowPath(source, sink)
select sink.getNode(),
  source,
  sink,
  "This filesystem path may contain untrusted input. Resolve and validate "
  + "the path against an authorized base directory before using it."
