import React, { useId, useLayoutEffect, useRef, useState } from "react";
import Button from "./ui/Button";

export default function ExpandableText({
  text,
  lines = 5,
  className = "",
}: {
  text: string;
  lines?: number;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);
  const id = useId();

  // 是否折叠按实际溢出判定，而不是字符数：
  // 同样 150 字的记录，在窄栏里可能有 7 行，在宽栏只占 4 行。
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      // 展开后高度等于内容高度，测不出是否溢出，保留折叠态下的结论
      if (expanded) return;
      setOverflowing(element.scrollHeight - element.clientHeight > 1);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [text, expanded, lines]);

  const showToggle = overflowing || expanded;

  return (
    <div className="expandable-text-block">
      <p
        id={id}
        ref={ref}
        className={"expandable-text " + className}
        data-expanded={expanded}
        style={{ "--expand-lines": lines } as React.CSSProperties}
      >
        {text}
      </p>
      {showToggle && (
        <Button
          variant="text"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? "收起" : "展开全文"}
        </Button>
      )}
    </div>
  );
}
