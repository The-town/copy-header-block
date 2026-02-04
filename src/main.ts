import {
	Notice,
	Plugin,
	MarkdownRenderChild,
	MarkdownPostProcessorContext,
} from "obsidian";

const HEADING_RE = /^(#{1,6})\s/;

/**
 * Returns the heading level (1-6) if the line is a heading, otherwise 0.
 */
function getHeadingLevel(line: string): number {
	const m = line.match(HEADING_RE);
	return m?.[1]?.length ?? 0;
}

/**
 * Get the text of the header block: from startLine (inclusive) until
 * the next line that is a heading of the same or higher level (exclusive).
 * startLine is 0-based. Returns null if startLine is not a heading line.
 */
export function getHeaderBlockText(
	content: string,
	startLine: number
): string | null {
	const lines = content.split("\n");
	if (startLine < 0 || startLine >= lines.length) return null;

	const startLineContent = lines[startLine];
	if (startLineContent === undefined) return null;
	const startLevel = getHeadingLevel(startLineContent);
	if (startLevel === 0) return null;

	let endLine = lines.length;
	for (let i = startLine + 1; i < lines.length; i++) {
		const lineContent = lines[i] ?? "";
		const level = getHeadingLevel(lineContent);
		if (level > 0 && level <= startLevel) {
			endLine = i;
			break;
		}
	}

	return lines.slice(startLine, endLine).join("\n");
}

class CopyHeaderBlockButton extends MarkdownRenderChild {
	constructor(
		containerEl: HTMLElement,
		private sourcePath: string,
		private lineStart: number,
		private app: import("obsidian").App
	) {
		super(containerEl);
	}

	onload() {
		const button = this.containerEl.querySelector(
			".copy-header-block-btn"
		) as HTMLButtonElement;
		if (!button) return;

		this.registerDomEvent(button, "click", async () => {
			await this.copyBlock();
		});
	}

	private async copyBlock(): Promise<void> {
		try {
			const file = this.app.vault.getAbstractFileByPath(this.sourcePath);
			if (!file || !("vault" in file)) {
				new Notice("Failed to copy: file not found");
				return;
			}
			const content = await this.app.vault.read(file as import("obsidian").TFile);
			const blockText = getHeaderBlockText(content, this.lineStart);
			if (blockText === null) {
				new Notice("Failed to copy: invalid section");
				return;
			}
			await navigator.clipboard.writeText(blockText);
			new Notice("Copied");
		} catch {
			new Notice("Failed to copy");
		}
	}
}

export default class CopyHeaderBlockPlugin extends Plugin {
	onload() {
		this.registerMarkdownPostProcessor(
			(el: HTMLElement, ctx: MarkdownPostProcessorContext) => {
				const headings = el.findAll("h1, h2, h3, h4, h5, h6");
				for (const headingEl of headings) {
					const section = ctx.getSectionInfo(headingEl);
					if (!section) continue;

					const wrap = headingEl.createSpan({
						cls: "copy-header-block-wrap",
					});
					headingEl.replaceWith(wrap);
					wrap.appendChild(headingEl);

					const btnWrap = wrap.createSpan({ cls: "copy-header-block-btn-wrap" });
					const button = btnWrap.createEl("button", {
						cls: "copy-header-block-btn",
						title: "Copy section",
					});
					button.setText("Copy");

					const lineStart = section.lineStart;
					const child = new CopyHeaderBlockButton(
						btnWrap,
						ctx.sourcePath,
						lineStart,
						this.app
					);
					ctx.addChild(child);
				}
			}
		);
	}
}
