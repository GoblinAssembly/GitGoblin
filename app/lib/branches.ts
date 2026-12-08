import type { GitRef, Snapshot } from "./types";

export interface BranchNode {
  name: string;
  path: string;
  branch?: GitRef;
  remote?: string;
  children: BranchNode[];
}

export function branchTree(refs: GitRef[], prefix: string): BranchNode[] {
  const root: BranchNode[] = [];
  for (const branch of refs) {
    let children = root;
    const parts = branch.name.slice(prefix.length).split("/");
    let path = "";
    for (const [index, name] of parts.entries()) {
      path = path ? `${path}/${name}` : name;
      let node = children.find((node) => node.name === name);
      if (!node) {
        node = { name, path, children: [] };
        children.push(node);
      }
      if (index === parts.length - 1) node.branch = branch;
      children = node.children;
    }
  }
  const sort = (nodes: BranchNode[]): BranchNode[] => nodes.sort((a, b) =>
    Number(!!b.children.length) - Number(!!a.children.length) || a.name.localeCompare(b.name),
  ).map((node) => ({ ...node, children: sort(node.children) }));
  return sort(root);
}

export function remoteBranchTree(refs: GitRef[], names: string[]): BranchNode[] {
  const prefix = "refs/remotes/";
  const ordered = [...names].sort((a, b) => b.length - a.length);
  const groups = new Map(names.map(name => [name, [] as GitRef[]]));
  const ungrouped: GitRef[] = [];
  for (const ref of refs) {
    const remote = ordered.find(name => ref.name.startsWith(`${prefix}${name}/`));
    (remote ? groups.get(remote)! : ungrouped).push(ref);
  }
  return [
    ...names.map(name => ({
      name, path: name, remote: name, children: branchTree(groups.get(name)!, `${prefix}${name}/`),
    })),
    ...branchTree(ungrouped, prefix),
  ].sort((a, b) => a.name.localeCompare(b.name));
}

export function comparisonBase(snapshot: Snapshot, preferred: string): string {
  const branches = snapshot.refs
    .filter((ref) => ref.name.startsWith("refs/heads/"))
    .map((ref) => ref.name.slice("refs/heads/".length));
  return [preferred, "main", "master", snapshot.branch].find((name) =>
    branches.includes(name),
  ) || branches[0] || "";
}
