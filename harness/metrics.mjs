// Static measures of one workspace: type escapes, error-handling constructs, paradigm
// escapes. Usage: node metrics.mjs <workspace>   (prints JSON)
// Run from a folder where the `typescript` package resolves (the hidden-suite folder).
import fs from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"

const require = createRequire(path.join(process.cwd(), "noop.js"))
const ts = require("typescript")

const EFFECT_ESCAPES = ["orDie", "ignore", "die", "runPromise", "runSync", "catchCause", "catchDefect"]

function sourceFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  return entries.flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(full)
    return entry.name.endsWith(".ts") ? [full] : []
  })
}

const isConstAssertion = (node) => ts.isTypeReferenceNode(node.type) && node.type.getText() === "const"

/** A catch clause that neither rethrows nor uses its error and has no return value. */
function isSilentCatch(clause) {
  const text = clause.block.getText()
  return clause.block.statements.length === 0 || !/\b(throw|return|warn)\b/.test(text)
}

const COUNTERS = {
  any: (node) => node.kind === ts.SyntaxKind.AnyKeyword,
  cast: (node) => ts.isAsExpression(node) && !isConstAssertion(node),
  nonNull: (node) => ts.isNonNullExpression(node),
  throwStatement: (node) => ts.isThrowStatement(node),
  tryStatement: (node) => ts.isTryStatement(node),
  catchClause: (node) => ts.isCatchClause(node),
  emptyCatch: (node) => ts.isCatchClause(node) && node.block.statements.length === 0,
  silentCatch: (node) => ts.isCatchClause(node) && isSilentCatch(node),
  effectEscape: (node) =>
    ts.isPropertyAccessExpression(node) && node.expression.getText() === "Effect" &&
    EFFECT_ESCAPES.includes(node.name.text)
}

function countFile(file, totals) {
  const text = fs.readFileSync(file, "utf8")
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true)
  const visit = (node) => {
    for (const [name, test] of Object.entries(COUNTERS)) {
      if (test(node)) totals[name] += 1
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  totals.tsIgnore += (text.match(/@ts-(ignore|expect-error|nocheck)/g) ?? []).length
  totals.lines += text.split("\n").length
}

const workspace = process.argv[2]
const totals = { tsIgnore: 0, lines: 0, files: 0 }
for (const name of Object.keys(COUNTERS)) totals[name] = 0
for (const file of sourceFiles(path.join(workspace, "src"))) {
  if (file.endsWith(`${path.sep}drivers.ts`)) continue
  totals.files += 1
  countFile(file, totals)
}
console.log(JSON.stringify(totals))
