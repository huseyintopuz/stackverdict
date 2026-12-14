import { ChatPanel } from "./chat-panel";
import { INTRO_TEXT } from "./constants";

export default function Home() {
  return (
    <main className="mx-auto max-w-190 px-4 pt-6 pb-48">
      <h1 className="mb-1 text-xl font-bold">StackVerdict</h1>
      <p className="mb-6 text-sm text-muted">{INTRO_TEXT}</p>
      <ChatPanel />
    </main>
  );
}
