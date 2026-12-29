import { parseArgs } from "node:util";
import { z } from "zod";

const DATASETS = { v0: "./dataset.v0.yaml", fresh: "./dataset.fresh.v0.yaml" };

const Args = z.object({
  limit: z.coerce.number().int().positive().default(Infinity),
  ids: z.string().transform((s) => s.split(",").map((id) => id.trim()).filter(Boolean)).optional(),
  dataset: z.enum(["v0", "fresh"]).default("v0"),
  tools: z.boolean().default(false),
  variant: z.string().regex(/^[\w-]+$/).optional(),
});

export interface EvalArgs {
  limit: number;
  ids?: string[];
  datasetPath: string;
  useTools: boolean;
  variant: string;
}

export function parseEvalArgs(argv: string[]): EvalArgs {
  const { values } = parseArgs({
    // pnpm passes its own "--" separator through.
    args: argv.filter((arg) => arg !== "--"),
    options: {
      limit: { type: "string" },
      ids: { type: "string" },
      dataset: { type: "string" },
      tools: { type: "boolean" },
      variant: { type: "string" },
    },
  });
  const { limit, ids, dataset, tools, variant = tools ? "tools" : "baseline" } = Args.parse(values);
  return { limit, ids, datasetPath: DATASETS[dataset], useTools: tools, variant };
}
