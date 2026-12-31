import { useAction } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { api } from "../convex/_generated/api";
import { useFeatures } from "./features";
import { Mic, Stop } from "./icons";
import { deviceId, ERROR, problem } from "./lib";
import { traced } from "./telemetry";

const LONGEST_MS = 20_000;

type Fill = (name: string, code: string) => void;

/**
 * Fills the two boxes by voice. It checks nothing: the person reads what was
 * heard, corrects it, and presses the button. Gives back the button and the
 * line that says what is happening, so each form can place them.
 */
export function useSay(onFill: Fill) {
  const { voice } = useFeatures();
  const hear = useAction(api.listen.hear);
  const [state, setState] = useState<"idle" | "listening" | "busy">("idle");
  const [heard, setHeard] = useState("");
  const [error, setError] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);

  // Leaving the page turns the microphone off.
  useEffect(
    () => () => recorder.current?.stream.getTracks().forEach((t) => t.stop()),
    [],
  );

  async function send(sound: Blob) {
    setState("busy");
    try {
      const audio = await sound.arrayBuffer();
      const out = await traced("say an item", (trace) =>
        hear({ audio, type: sound.type, device: deviceId(), trace }),
      );
      setHeard(out.text);
      if (out.text) onFill(out.name, out.code);
      else setError("Nothing was heard. Try again, closer to the microphone.");
    } catch (err) {
      setError(problem(err, "That could not be heard. Type it instead."));
    } finally {
      setState("idle");
    }
  }

  async function begin() {
    setError("");
    setHeard("");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError("The microphone is not available here. Type it instead.");
      return;
    }
    const rec = new MediaRecorder(stream);
    const parts: Blob[] = [];
    const timer = setTimeout(
      () => rec.state === "recording" && rec.stop(),
      LONGEST_MS,
    );
    rec.ondataavailable = (e) => parts.push(e.data);
    rec.onstop = () => {
      clearTimeout(timer);
      stream.getTracks().forEach((t) => t.stop());
      void send(new Blob(parts, { type: rec.mimeType }));
    };
    recorder.current = rec;
    rec.start();
    setState("listening");
  }

  if (!voice) return { button: null, status: null };

  const label = { idle: "Say it", listening: "Done", busy: "Writing…" }[state];
  return {
    button: (
      <button
        type="button"
        disabled={state === "busy"}
        aria-pressed={state === "listening"}
        onClick={() =>
          state === "listening" ? recorder.current?.stop() : void begin()
        }
        className={`flex items-center justify-center gap-2 rounded-xl px-4 py-3 font-semibold transition disabled:opacity-60 ${
          state === "listening"
            ? "bg-ink/20 text-ink ring-2 ring-ink"
            : "text-ink hover:bg-ink/10"
        }`}
      >
        {state === "listening" ? <Stop /> : <Mic />}
        {label}
      </button>
    ),
    status: (
      <>
        <p role="status" className="text-soft empty:hidden">
          {state === "listening" &&
            "Listening. Say something like “Fitbit Ionic, model F B five zero three”."}
          {state === "busy" && "AssemblyAI is writing it down."}
          {state === "idle" && heard && (
            <>Heard “{heard}” Read both boxes before you check.</>
          )}
        </p>
        {error && (
          <p role="alert" className={ERROR}>
            {error}
          </p>
        )}
      </>
    ),
  };
}
