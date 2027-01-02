import { ChatPanel } from "./chat-panel";
import { INTRO_TEXT } from "./constants";

export default function Home() {
  return (
    <ChatPanel>
      <h1 className="mb-1 text-xl font-bold">StackVerdict</h1>
      <p className="mb-6 text-sm text-muted">{INTRO_TEXT}</p>
    </ChatPanel>
  );
}
