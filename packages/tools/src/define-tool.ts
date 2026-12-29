import { z } from "zod";
import type { Tool } from "./types.js";

interface ToolDefinition<Input extends z.ZodObject> {
  name: string;
  description: string;
  input: Input;
  run: (input: z.infer<Input>, signal: AbortSignal) => Promise<unknown>;
}

/** Builds a tool whose JSON Schema and input check come from one Zod schema. */
export function defineTool<Input extends z.ZodObject>({ name, description, input, run }: ToolDefinition<Input>): Tool {
  return {
    name,
    description,
    inputSchema: { ...z.toJSONSchema(input), type: "object" },
    run: async (raw, signal) => {
      const parsed = input.safeParse(raw);
      if (!parsed.success) throw new Error(`Invalid input: ${z.prettifyError(parsed.error)}`);
      return JSON.stringify(await run(parsed.data, signal));
    },
  };
}
