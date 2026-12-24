import type { Node } from "scenerystack/scenery";

/** All accessible text under a screen summary, joined. */
export function currentDetails(summary: Node): string {
  const parts: string[] = [];
  const visit = (node: Node) => {
    for (const value of [node.innerContent, node.accessibleParagraph]) {
      if (value) {
        parts.push(String(value));
      }
    }
    node.children.forEach(visit);
  };
  visit(summary);
  return parts.join(" ");
}
