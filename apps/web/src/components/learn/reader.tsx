import { CodePad } from "@/components/learn/code-pad";
import { Inline } from "@/components/learn/parts";
import type { Block } from "@/lib/learn";
import { cn } from "@/lib/utils";

export const headingId = (index: number) => `part-${index}`;

function Table({ rows: [head, ...rows] }: { rows: string[][] }) {
  return (
    <div tabIndex={0} role="region" aria-label={`Table: ${head.join(", ").replaceAll("`", "")}`} className="overflow-x-auto rounded-xl border bg-white">
      <table className="w-full border-collapse text-left text-[15px] leading-normal">
        <thead className="border-b bg-[#f1f0ed]">
          <tr>{head.map((cell, index) => <th key={index} scope="col" className="px-3.5 py-2.5 font-semibold"><Inline text={cell} /></th>)}</tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row, line) => (
            <tr key={line}>{row.map((cell, index) => <td key={index} className="min-w-28 px-3.5 py-2.5 align-top"><Inline text={cell} /></td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Draws a lesson's text the way a book sets it. */
export function Reader({ blocks, className }: { blocks: Block[]; className?: string }) {
  return (
    <div className={cn("space-y-5 text-[17px] leading-[1.7] break-words text-slate-800", className)}>
      {blocks.map((block, index) => {
        const items = block.items.map((item, place) => <li key={place} className="pl-1"><Inline text={item} /></li>);
        switch (block.kind) {
          case "heading":
            return <h2 key={index} id={headingId(index)} className="scroll-mt-20 pt-4 text-xl leading-snug font-semibold text-slate-950 sm:text-[22px]"><Inline text={block.text} /></h2>;
          case "list":
            return <ul key={index} className="list-disc space-y-2 pl-6 marker:text-slate-500">{items}</ul>;
          case "steps":
            return <ol key={index} className="list-decimal space-y-2 pl-6 marker:font-semibold marker:text-brand">{items}</ol>;
          case "table":
            return <Table key={index} rows={block.rows} />;
          case "note":
            return <p key={index} className="border-l-4 border-brand bg-brand/5 py-3 pr-4 pl-4"><Inline text={block.text} /></p>;
          case "code":
            return <CodePad key={index} language={block.language} code={block.text} output={block.output} />;
          default:
            return <p key={index}><Inline text={block.text} /></p>;
        }
      })}
    </div>
  );
}
