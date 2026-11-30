import * as React from "react";
import { parseTitle, type TitleNode } from "../lib/titleMarkdown.js";

/**
 * An issue's or pull request's title, with the inline Markdown its author typed shown as GitHub
 * shows it: code, bold, italics and strikethrough. It renders no element of its own, so it sits in
 * any heading or cell.
 */
export function TitleText({ title }: { title: string }): React.JSX.Element {
	const nodes = React.useMemo(() => parseTitle(title), [title]);
	return <>{renderNodes(nodes)}</>;
}

function renderNodes(nodes: readonly TitleNode[]): React.ReactNode[] {
	return nodes.map((node, index) => {
		if (typeof node === "string") {
			return node;
		}
		switch (node.kind) {
			case "code": {
				return (
					<code key={index} className="title-code">
						{node.text}
					</code>
				);
			}
			case "strong": {
				return <strong key={index}>{renderNodes(node.children)}</strong>;
			}
			case "em": {
				return <em key={index}>{renderNodes(node.children)}</em>;
			}
			case "del": {
				return <del key={index}>{renderNodes(node.children)}</del>;
			}
		}
	});
}
