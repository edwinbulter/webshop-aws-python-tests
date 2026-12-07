import fs from "node:fs";
import path from "node:path";

export const spartaDir = path.resolve(__dirname, "../../sparta");
export const testDir = path.resolve(__dirname, "../../tests");

export function getAllSpartaTypescriptFiles(): string[] {
	return getAllFilesInSpartaFolder().filter(file => file.endsWith(".ts"));
}

export function getAllTestTypescriptFiles(): string[] {
	return getAllFilesInTestFolder().filter(file => file.endsWith(".ts"));
}

export function getAllFunctionalTestFiles(): string[] {
	const allTestFiles = getAllFilesInTestFolder().filter(file => file.endsWith(".spec.ts"));
	return allTestFiles.filter(file => !file.includes("/framework-unit-tests/"));
}

export function getAllFilesInSpartaFolder(): string[] {
	return getAllFiles(spartaDir);
}

export function getAllFilesInTestFolder(): string[] {
	return getAllFiles(testDir);
}

function getAllFiles(dir: string): string[] {
	const entries = fs.readdirSync(dir, { withFileTypes: true });

	const allFiles = entries.flatMap(entry => {
		const fullPath = path.join(dir, entry.name);
		return entry.isDirectory() ? getAllFiles(fullPath) : [fullPath];
	});

	return allFiles.map(x => x.replace(/\\/g, "/"));
}
