import { fileURLToPath } from 'node:url';

// One offline browser per import, only for notebooks containing Mermaid fences.
export async function renderDiagrams(sources) {
	const { chromium } = await import('playwright-core');
	const browser = await chromium.launch({
		executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
	});
	try {
		const page = await browser.newPage({ offline: true });
		await page.addScriptTag({ path: fileURLToPath(import.meta.resolve('mermaid/dist/mermaid.min.js')) });
		return await page.evaluate(async sources => {
			mermaid.initialize({
				startOnLoad: false, securityLevel: 'strict', deterministicIds: true,
				deterministicIDSeed: 'notebook', handDrawnSeed: 1,
			});
			const figures = [];
			for (const [i, source] of sources.entries()) {
				const { svg } = await mermaid.render('mermaid-figure-' + (i + 1), source);
				figures.push(svg);
			}
			return figures;
		}, sources);
	} finally {
		await browser.close();
	}
}
