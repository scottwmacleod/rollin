import type { Node } from "./types";

export type DiceNode = Extract<Node, { type: "dice" }>;

export function diceNodes(node: Node): DiceNode[] {
  if (node.type === "number") return [];
  if (node.type === "dice") return [node];
  if (node.type === "neg") return diceNodes(node.operand);
  if (node.type === "group") return diceNodes(node.inner);
  return [node.first, ...node.rest.map((link) => link.node)].flatMap((part) => diceNodes(part));
}
