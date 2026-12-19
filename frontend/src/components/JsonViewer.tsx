"use client";

import React from "react";

interface JsonViewerProps {
  content: string;
  wrap?: boolean;
  maxHeightClass?: string;
}

function renderJsonValue(val: string): React.ReactNode {
  const m = val.match(/^(.*?)([,]?)$/);
  const core = m ? m[1] : val;
  const comma = m ? m[2] : "";

  if (core.startsWith('"')) {
    return (
      <>
        <span className="text-[#f0d7a8]">{core}</span>
        <span className="text-[#7f8794]">{comma}</span>
      </>
    );
  }
  if (/^-?\d+(\.\d+)?$/.test(core)) {
    return (
      <>
        <span className="text-[#9fd3f5]">{core}</span>
        <span className="text-[#7f8794]">{comma}</span>
      </>
    );
  }
  if (core === "true" || core === "false") {
    return (
      <>
        <span className="text-[#f4a261]">{core}</span>
        <span className="text-[#7f8794]">{comma}</span>
      </>
    );
  }
  if (core === "null") {
    return (
      <>
        <span className="italic text-[#8e97a6]">{core}</span>
        <span className="text-[#7f8794]">{comma}</span>
      </>
    );
  }
  return <span className="text-[#c5cbd6]">{val}</span>;
}

function renderJsonLine(line: string): React.ReactNode {
  const keyMatch = line.match(/^(\s*)("[^"]+")(\s*:\s*)(.*)$/);
  if (keyMatch) {
    const [, indent, key, colon, rest] = keyMatch;
    return (
      <>
        {indent}
        <span className="text-[#6ee7b7]">{key}</span>
        <span className="text-[#7f8794]">{colon}</span>
        {renderJsonValue(rest)}
      </>
    );
  }
  const soloStr = line.match(/^(\s*)("[^"]*")([,]?)$/);
  if (soloStr) {
    return (
      <>
        {soloStr[1]}
        <span className="text-[#f0d7a8]">{soloStr[2]}</span>
        <span className="text-[#7f8794]">{soloStr[3]}</span>
      </>
    );
  }
  return <span className="text-[#8e97a6]">{line}</span>;
}

export function JsonViewer({
  content,
  wrap = true,
  maxHeightClass = "",
}: JsonViewerProps) {
  const lines = content.split("\n");

  return (
    <div
      className={`overflow-auto rounded-2xl border border-[#27303d] bg-[#0e1116] py-3 font-mono text-[11px] leading-[1.68] ${maxHeightClass}`}
    >
      {lines.map((line, i) => (
        <div key={i} className="flex px-3.5 hover:bg-white/[0.035]">
          <span className="w-7 shrink-0 pr-3 text-right text-[#556070] select-none tabular-nums">
            {i + 1}
          </span>
          <span
            className={
              wrap
                ? "min-w-0 flex-1 whitespace-pre-wrap [overflow-wrap:anywhere]"
                : "whitespace-pre"
            }
          >
            {renderJsonLine(line)}
          </span>
        </div>
      ))}
    </div>
  );
}