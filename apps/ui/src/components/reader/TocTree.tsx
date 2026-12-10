import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { TocNode } from "../../lib/tauri";

interface TocTreeProps {
  nodes: TocNode[];
  activeSection: number;
  onSelectSection: (sectionIndex: number) => void;
  depth?: number;
}

export function TocTree({
  nodes,
  activeSection,
  onSelectSection,
  depth = 0,
}: TocTreeProps) {
  return (
    <div className="flex flex-col gap-0.5">
      {nodes.map((node) => (
        <TocNodeItem
          key={node.id}
          node={node}
          activeSection={activeSection}
          onSelectSection={onSelectSection}
          depth={depth}
        />
      ))}
    </div>
  );
}

function TocNodeItem({
  node,
  activeSection,
  onSelectSection,
  depth,
}: {
  node: TocNode;
  activeSection: number;
  onSelectSection: (sectionIndex: number) => void;
  depth: number;
}) {
  const [expanded, setExpanded] = useState(true);
  const hasChildren = node.children.length > 0;
  const isActive =
    typeof node.section_index === "number" &&
    node.section_index === activeSection;

  return (
    <div>
      <div
        className="flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors"
        style={{
          paddingLeft: `${8 + depth * 12}px`,
          backgroundColor: isActive ? "var(--hr-selected)" : "transparent",
          color: isActive ? "var(--hr-accent)" : "var(--hr-text)",
          fontWeight: isActive ? 500 : 400,
        }}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex h-4 w-4 shrink-0 items-center justify-center rounded"
            style={{ color: "var(--hr-text-muted)" }}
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
          disabled={typeof node.section_index !== "number"}
          onClick={() => {
            if (typeof node.section_index === "number") {
              onSelectSection(node.section_index);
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
          activeSection={activeSection}
          onSelectSection={onSelectSection}
          depth={depth + 1}
        />
      )}
    </div>
  );
}
