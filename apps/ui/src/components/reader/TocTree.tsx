import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { TocNode } from "../../lib/tauri";

interface TocTreeProps {
  nodes: TocNode[];
  /** Exactly one TOC node id may be active at a time (or null). */
  activeNodeId: string | null;
  onSelectNode: (node: TocNode) => void;
  depth?: number;
}

/**
 * Recursively filters a TOC tree while keeping ancestor nodes whose descendants match.
 */
export function filterTocTree(nodes: TocNode[], query: string): TocNode[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return nodes;

  const out: TocNode[] = [];
  for (const node of nodes) {
    const filteredChildren = filterTocTree(node.children, needle);
    if (
      node.label.toLowerCase().includes(needle) ||
      filteredChildren.length > 0
    ) {
      out.push({
        ...node,
        children: filteredChildren,
      });
    }
  }
  return out;
}

/**
 * Flattens the tree (document order) and returns every node pointing at `section`.
 * Single-spine EPUBs map many chapters to the same section via `#fragment` anchors.
 */
export function collectSectionTocNodes(
  nodes: TocNode[],
  section: number,
): TocNode[] {
  const out: TocNode[] = [];
  const walk = (list: TocNode[]) => {
    for (const node of list) {
      if (node.section_index === section) out.push(node);
      if (node.children.length > 0) walk(node.children);
    }
  };
  walk(nodes);
  return out;
}

export function TocTree({
  nodes,
  activeNodeId,
  onSelectNode,
  depth = 0,
}: TocTreeProps) {
  return (
    <div className="flex flex-col gap-px">
      {nodes.map((node) => (
        <TocNodeItem
          key={node.id}
          node={node}
          activeNodeId={activeNodeId}
          onSelectNode={onSelectNode}
          depth={depth}
        />
      ))}
    </div>
  );
}

function TocNodeItem({
  node,
  activeNodeId,
  onSelectNode,
  depth,
}: {
  node: TocNode;
  activeNodeId: string | null;
  onSelectNode: (node: TocNode) => void;
  depth: number;
}) {
  const [expanded, setExpanded] = useState(true);
  const hasChildren = node.children.length > 0;
  const isActive = activeNodeId !== null && node.id === activeNodeId;
  const isNavigable = typeof node.section_index === "number";

  return (
    <div>
      <div
        className="flex items-center gap-1 rounded-md py-1.5 pr-2 text-[13px] transition-colors hover:bg-[var(--hr-hover)]"
        style={{
          paddingLeft: `${6 + depth * 14}px`,
          backgroundColor: isActive ? "var(--hr-selected)" : undefined,
          color: isActive ? "var(--hr-text)" : "var(--hr-text-muted)",
          fontWeight: isActive ? 600 : 400,
        }}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex h-4 w-4 shrink-0 items-center justify-center rounded"
            style={{ color: "var(--hr-text-faint)" }}
          >
            {expanded ? (
              <ChevronDown className="h-3 w-3" />
            ) : (
              <ChevronRight className="h-3 w-3" />
            )}
          </button>
        ) : (
          <span className="w-4 shrink-0" />
        )}

        <button
          type="button"
          disabled={!isNavigable}
          onClick={() => {
            if (isNavigable) {
              onSelectNode(node);
            }
          }}
          className="min-w-0 flex-1 truncate text-left disabled:opacity-50"
          title={node.label}
        >
          {node.label}
        </button>
      </div>

      {hasChildren && expanded && (
        <TocTree
          nodes={node.children}
          activeNodeId={activeNodeId}
          onSelectNode={onSelectNode}
          depth={depth + 1}
        />
      )}
    </div>
  );
}
