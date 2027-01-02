import { parseArgs } from "node:util";
import { z } from "zod";

const DATASETS = { v1: "./dataset.v1.yaml", v0: "./dataset.v0.yaml", fresh: "./dataset.fresh.v0.yaml", documents: "./dataset.documents.v0.yaml" };

const Args = z.object({
  limit: z.coerce.number().int().positive().default(Infinity),
  ids: z.string().transform((s) => s.split(",").map((id) => id.trim()).filter(Boolean)).optional(),
  dataset: z.enum(["v1", "v0", "fresh", "documents"]).default("v1"),
  tools: z.boolean().default(false),
  documents: z.boolean().default(false),
  variant: z.string().regex(/^[\w-]+$/).optional(),
});

export interface EvalArgs {
  limit: number;
  ids?: string[];
  datasetPath: string;
  useTools: boolean;
  /** Lets the model search the document of each question; includes the tools. */
  useDocuments: boolean;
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
      documents: { type: "boolean" },
      variant: { type: "string" },
    },
  });
  const { limit, ids, dataset, tools, documents, variant } = Args.parse(values);
  const defaultVariant = documents ? "documents" : tools ? "tools" : "baseline";
  return {
    limit,
    ids,
    datasetPath: DATASETS[dataset],
    useTools: tools || documents,
    useDocuments: documents,
    variant: variant ?? defaultVariant,
  };
}
