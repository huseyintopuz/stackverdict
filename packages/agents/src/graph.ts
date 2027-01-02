import { END, START, StateGraph, type LangGraphRunnableConfig } from "@langchain/langgraph";
import { compareStep } from "./compare-step.js";
import { planStep } from "./plan-step.js";
import { researchStep } from "./research-step.js";
import { AdrState, type AdrStateValue, type Step, type StepContext } from "./state.js";
import type { AdrStep } from "./types.js";
import { writeStep } from "./write-step.js";

type RunContext = Omit<StepContext, "emit">;

/** Built per run, because the provider and tools belong to one visitor's request. */
export function createAdrGraph(context: RunContext) {
  return new StateGraph(AdrState)
    .addNode("plan", toNode("plan", planStep, context))
    .addNode("research", toNode("research", researchStep, context))
    .addNode("compare", toNode("compare", compareStep, context))
    .addNode("write", toNode("write", writeStep, context))
    .addEdge(START, "plan")
    .addEdge("plan", "research")
    .addEdge("research", "compare")
    .addEdge("compare", "write")
    .addEdge("write", END)
    .compile();
}

/** Reports the step's progress around it. */
function toNode(step: AdrStep, run: Step, context: RunContext) {
  return async (state: AdrStateValue, { writer }: LangGraphRunnableConfig): Promise<Partial<AdrStateValue>> => {
    const emit: StepContext["emit"] = (event) => writer?.(event);
    emit({ type: "step", step, status: "running", detail: null });
    try {
      const { update, detail } = await run(state, { ...context, emit });
      emit({ type: "step", step, status: "done", detail });
      return update;
    } catch (err) {
      emit({ type: "step", step, status: "failed", detail: null });
      throw err;
    }
  };
}
