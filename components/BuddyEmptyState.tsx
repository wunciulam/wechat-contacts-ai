import React, { useId } from "react";

type BuddyScene = "follow" | "activate" | "check" | "mingya" | "fwd" | "history";

function Illustration({scene}: {scene: BuddyScene}) {
  // Original-logo-guided ImageGen art, optically cropped to a shared canvas.
  // Intrinsic dimensions keep empty-state layout stable while the image loads.
  return <img className="buddy-empty-art" data-buddy-art={scene}
    src={`/images/buddy-empty/${scene}.webp`} alt="" aria-hidden="true"
    width={320} height={273} decoding="async" draggable={false} />;
}

export default function BuddyEmptyState({scene, title, description, details, children}: {
  scene: BuddyScene;
  title: string;
  description: string;
  details?: string;
  children?: React.ReactNode;
}) {
  const help = useId();
  return <div className="buddy-empty-state" data-buddy-scene={scene}>
    <Illustration scene={scene} />
    <div className="buddy-empty-copy" title={details}>
      <p className="buddy-empty-title">{title}</p>
      <p className="buddy-empty-description" aria-describedby={details ? help : undefined}>{description}</p>
      {details && <span id={help} hidden>{details}</span>}
    </div>
    {children}
  </div>;
}
