import React, { useId, useState } from "react";
import Button from "./ui/Button";

export default function ExpandableText({
  text,
  threshold = 220,
  lines = 5,
}: {
  text: string;
  threshold?: number;
  lines?: number;
}) {
  const [expanded, setExpanded] = useState(false),
    id = useId();
  const canCollapse =
    text.length > threshold || text.split(/\r?\n/).length > lines + 1;
  if (!canCollapse) return <p>{text}</p>;
  return (
    <div className="expandable-text-block">
      <p
        id={id}
        className="expandable-text"
        data-expanded={expanded}
        style={{ "--expand-lines": lines } as React.CSSProperties}
      >
        {text}
      </p>
      <Button
        variant="text"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded((value) => !value)}
      >
        {expanded ? "收起" : "展开全文"}
      </Button>
    </div>
  );
}
