import { useState, type FormEvent } from "react";
import { useFeatures } from "./features";
import { FIELD, QUIET } from "./lib";
import { sayWrong } from "./telemetry";

/** "This answer is wrong", sent to the people who run the site. */
export function Wrong(props: {
  asked: { name: string; code: string };
  answer: string;
  notice?: string;
}) {
  const { sentryDsn } = useFeatures();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "sent" | "failed">("idle");
  if (!sentryDsn) return null;
  if (state === "sent") return <p className="text-sm">Thank you. It was sent with what you checked.</p>;
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="justify-self-start text-sm text-stone-600 underline underline-offset-2"
      >
        This answer looks wrong
      </button>
    );
  }

  function send(e: FormEvent) {
    e.preventDefault();
    setState(sayWrong({ ...props, message: text.trim() }) ? "sent" : "failed");
  }

  return (
    <form onSubmit={send} className="grid gap-2 rounded-xl border border-stone-300 bg-white p-4">
      <label className="grid gap-1.5 text-sm font-semibold">
        What is wrong with it?
        <textarea
          required
          rows={2}
          maxLength={1000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className={FIELD}
        />
      </label>
      <p className="text-sm text-stone-600">
        This sends your words, the item and number you checked, and the answer. No name or email.
      </p>
      <button type="submit" disabled={!text.trim()} className={`justify-self-start ${QUIET}`}>
        Send
      </button>
      {state === "failed" && (
        <p role="alert" className="text-sm font-medium text-red-800">
          That did not send. Try again in a moment.
        </p>
      )}
    </form>
  );
}
