const fs = require('node:fs');
const path = require('node:path');
const ts = require('../../../../tools/HelenScriptAuthoringProof/node_modules/typescript');

// This assembles source only; callers own structural GFx generation and must not install a class-only fixture.
if (process.argv.length !== 4 && !(process.argv.length === 5 && process.argv[4] === '--screen')) throw new Error('Require a fresh controller output filename, compiled ES5 resolution policy and optional --screen');
const output = path.resolve(process.argv[2]);
const outputRoot = path.resolve(__dirname,'../../../../output');
const relative = path.relative(outputRoot,output);
if (!relative || relative.startsWith('..') || path.isAbsolute(relative) || fs.existsSync(output)) {
    throw new Error('Require a fresh file beneath repository output');
}
const fragments = ['GraphicsReadMethods.as.inc','GraphicsDraftMethods.as.inc','GraphicsRowMethods.as.inc','GraphicsScreenMethods.as.inc',
    'GraphicsCatalogMethods.as.inc','GraphicsResolutionMethods.as.inc'];
const body = fragments.map(file => fs.readFileSync(path.join(__dirname,file),'utf8')).join('\n');
const policySource = fs.readFileSync(path.resolve(process.argv[3]),'utf8');
const policyTree = ts.createSourceFile('policy.js',policySource,ts.ScriptTarget.ES5,true,ts.ScriptKind.JS);
if (policyTree.parseDiagnostics.length !== 0) throw new Error('Compiled policy must parse before GFx assembly');
// FFDec drops parentheses around statement-position IIFEs when exporting AS2.
// Keep these calls in initializer expression position so recovered code remains executable,
// without changing their arguments, closure scope, evaluation order, or policy bodies.
const policyStatements = policyTree.statements.map((statement,index) => {
    if (!ts.isExpressionStatement(statement) || !ts.isCallExpression(statement.expression)) return statement;
    return ts.factory.createVariableStatement(undefined,ts.factory.createVariableDeclarationList([
        ts.factory.createVariableDeclaration('__HelenPolicyInitialization' + index,undefined,undefined,statement.expression)
    ],ts.NodeFlags.None));
});
const policy = ts.createPrinter().printFile(ts.factory.updateSourceFile(policyTree,policyStatements));
const factory = '\n/** @brief Creates the embedded pack policy in a private lexical scope without publishing globals or native authority. */\n' +
    'function CreateResolutionPolicy() {\n' + policy + '\nreturn BatmanPolicy.ResolutionPolicy;\n}\n';
const source = '/** @brief Worker-backed graphics presentation controller; initialize only after all screen rows exist. */\n' +
    'class rs.ui.LiveGraphicsController {\n' + body + factory + '\n}\n' +
    (process.argv[4] === '--screen' ? fs.readFileSync(path.join(__dirname,'GraphicsTimeline.as.inc'),'utf8') : '');
fs.mkdirSync(path.dirname(output),{recursive:true});
fs.writeFileSync(output,source,{flag:'wx'});
console.log(output);
