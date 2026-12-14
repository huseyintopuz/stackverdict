import { ChatPanel } from "./chat-panel";
import { INTRO_TEXT } from "./constants";

export default function Home() {
  return (
    <main>
      <h1>StackVerdict</h1>
      <p className="sub">{INTRO_TEXT}</p>
      <ChatPanel />
    </main>
  );
}
