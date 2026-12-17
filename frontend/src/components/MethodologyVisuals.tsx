import { ArrowDown, ArrowRight, CornerDownRight } from 'lucide-react';
import type { FlowchartSpec, MethodologyStep } from '../types';

interface MethodologyVisualsProps {
  pipeline?: string[];
  steps?: MethodologyStep[];
  flowchart?: FlowchartSpec | null;
}

export function MethodologyVisuals({
  pipeline = [],
  steps = [],
  flowchart,
}: MethodologyVisualsProps) {
  const hasPipeline = pipeline.length > 0;
  const hasSteps = steps.length > 0;
  const hasFlowchart = Boolean(flowchart && flowchart.nodes && flowchart.nodes.length > 0);

  if (!hasPipeline && !hasSteps && !hasFlowchart) return null;

  return (
    <div className="mt-4 space-y-4">
      {/* Horizontal Methodology Pipeline */}
      {hasPipeline && (
        <div className="rounded-2xl border border-orange-200/80 bg-[#FCF9F4] p-4">
          <p className="text-[11px] font-bold tracking-wider text-orange-600 uppercase">
            Proposed Algorithm &amp; Methodology Pipeline
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {pipeline.map((stage, idx) => {
              const isFirst = idx === 0;
              const isLast = idx === pipeline.length - 1;
              return (
                <div key={`${stage}-${idx}`} className="flex items-center gap-2">
                  <div
                    className={`rounded-xl px-3.5 py-2 text-center text-xs font-semibold shadow-2xs ${
                      isFirst
                        ? 'bg-[#7A1C1C] text-white'
                        : isLast
                          ? 'bg-[#EA580C] text-white'
                          : 'border border-orange-400 bg-[#FFF3EB] text-[#7A1C1C]'
                    }`}
                  >
                    {stage}
                  </div>
                  {!isLast && <ArrowRight className="h-4 w-4 shrink-0 text-[#EA580C]" />}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Step | Tool / Technique | Description Table */}
      {hasSteps && (
        <div className="overflow-hidden rounded-2xl border border-orange-200/80 bg-white shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#7A1C1C] text-white">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Step</th>
                  <th className="px-4 py-2.5 font-semibold">Tool / Technique</th>
                  <th className="px-4 py-2.5 font-semibold">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-orange-100">
                {steps.map((row, idx) => (
                  <tr
                    key={`${row.step}-${idx}`}
                    className={idx % 2 === 1 ? 'bg-[#FCF9F4]' : 'bg-white'}
                  >
                    <td className="px-4 py-2.5 font-medium text-slate-900">{row.step}</td>
                    <td className="px-4 py-2.5 font-medium text-[#7A1C1C]">{row.tool}</td>
                    <td className="px-4 py-2.5 text-slate-600">{row.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* System Flowchart */}
      {hasFlowchart && flowchart && (
        <div className="rounded-2xl border border-orange-200/80 bg-[#FCF9F4] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-bold tracking-wider text-[#7A1C1C] uppercase">
              {flowchart.title || 'System Flowchart'}
            </p>
            <p className="text-[10px] text-slate-500">
              Pill = start / end · White outline = decision · Orange = final output
            </p>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            {flowchart.nodes.map((node, idx) => {
              const outgoing = flowchart.edges.filter((e) => e.source === node.id);
              const nextNode = flowchart.nodes[idx + 1];
              const primaryEdge =
                outgoing.find((e) => nextNode && e.target === nextNode.id) || outgoing[0];
              const branchEdges = outgoing.filter((e) => e !== primaryEdge);

              let nodeClasses =
                'rounded-xl border border-orange-400 bg-[#FFF3EB] px-3.5 py-2 text-xs font-semibold text-[#7A1C1C]';
              if (node.kind === 'start' || node.kind === 'end') {
                nodeClasses =
                  'rounded-full bg-[#7A1C1C] px-5 py-2 text-xs font-semibold text-white';
              } else if (node.kind === 'decision') {
                nodeClasses =
                  'rounded-full border-2 border-[#EA580C] bg-white px-4 py-2 text-xs font-bold text-[#EA580C]';
              } else if (node.kind === 'output') {
                nodeClasses =
                  'rounded-xl bg-[#EA580C] px-4 py-2 text-xs font-semibold text-white';
              }

              return (
                <div key={node.id} className="flex items-center gap-2">
                  <div className="flex flex-col items-center">
                    <div className={`${nodeClasses} shadow-2xs`}>{node.label}</div>
                    {branchEdges.length > 0 && (
                      <div className="mt-1 flex flex-wrap justify-center gap-1">
                        {branchEdges.map((be, bIdx) => {
                          const targetNode = flowchart.nodes.find((n) => n.id === be.target);
                          return (
                            <span
                              key={bIdx}
                              className="inline-flex items-center gap-1 rounded-md border border-orange-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#7A1C1C]"
                            >
                              <CornerDownRight className="h-2.5 w-2.5 text-[#EA580C]" />
                              {be.label || 'Branch'} → {targetNode?.label || be.target}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {idx < flowchart.nodes.length - 1 && (
                    <div className="flex flex-col items-center">
                      {primaryEdge?.label && (
                        <span className="mb-0.5 text-[10px] font-semibold text-[#7A1C1C]">
                          {primaryEdge.label}
                        </span>
                      )}
                      <ArrowRight className="hidden h-4 w-4 text-[#EA580C] sm:block" />
                      <ArrowDown className="h-4 w-4 text-[#EA580C] sm:hidden" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
