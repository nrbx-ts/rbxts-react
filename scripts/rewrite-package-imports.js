// Rewrites cross-package relative requires in compiled Luau output to
// TS.getModule(script, "@nrbx", "<package>"), so packages keep working when
// installed under an npm alias such as @rbxts/react.
const fs = require("node:fs");
const path = require("node:path");

const outRoot = path.resolve(__dirname, "..", "out");
const packageDirs = new Set();

for (const entry of fs.readdirSync(outRoot, { withFileTypes: true })) {
	if (!entry.isDirectory()) continue;
	const pkgJsonPath = path.join(outRoot, entry.name, "package.json");
	if (!fs.existsSync(pkgJsonPath)) continue;
	const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8"));
	if (typeof pkg.name === "string" && pkg.name.startsWith("@nrbx/")) {
		packageDirs.add(entry.name);
	}
}

let rewritten = 0;
let filesChanged = 0;

function rewriteFile(file) {
	const rel = path.relative(outRoot, file).split(path.sep);
	if (rel.length < 3 || rel[1] !== "src") return;
	const pkgDir = rel[0];
	const afterSrc = rel.slice(2);
	const base = path.basename(file, ".luau");
	const dirs = afterSrc.slice(0, -1);
	const virtualPath = base === "init" ? [pkgDir, ...dirs] : [pkgDir, ...dirs, base];
	const depth = virtualPath.length;

	const source = fs.readFileSync(file, "utf8");
	let fileRewrites = 0;
	const output = source.replace(
		/TS\.import\(script,\s*script((?:\.Parent)*)\s*(?:,\s*([^)]*))?\)/g,
		(match, parentsText, argsText) => {
			const parents = (parentsText.match(/\.Parent/g) || []).length;
			if (parents !== depth) return match;
			const strings = [...(argsText || "").matchAll(/"([^"]*)"/g)].map((m) => m[1]);
			if (strings.length === 0) return match;
			const targetPkg = strings[0];
			if (!packageDirs.has(targetPkg) || targetPkg === pkgDir) return match;
			const rest = strings
				.slice(1)
				.map((part) => `, "${part}"`)
				.join("");
			fileRewrites++;
			return `TS.import(script, TS.getModule(script, "@nrbx", "${targetPkg}")${rest})`;
		}
	);

	if (fileRewrites > 0) {
		fs.writeFileSync(file, output);
		rewritten += fileRewrites;
		filesChanged++;
	}
}

function walk(dir) {
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const fp = path.join(dir, entry.name);
		if (entry.isDirectory()) walk(fp);
		else if (entry.name.endsWith(".luau")) rewriteFile(fp);
	}
}

walk(outRoot);
console.log(`rewrote ${rewritten} cross-package imports in ${filesChanged} files`);
