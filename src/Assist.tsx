import { useAction } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { api } from "../convex/_generated/api";
import { useFeatures } from "./features";
import { deviceId, problem, QUIET } from "./lib";
import { traced } from "./telemetry";

const LONGEST_MS = 20_000;

type Fill = (name: string, code: string) => void;

/**
 * Fills the two boxes by voice. It checks nothing: the person reads what was
 * heard, corrects it, and presses the button.
 */
export function Assist({ onFill }: { onFill: Fill }) {
  return useFeatures().voice ? <Say onFill={onFill} /> : null;
}

function Say({ onFill }: { onFill: Fill }) {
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
    const timer = setTimeout(() => rec.state === "recording" && rec.stop(), LONGEST_MS);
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

  return (
    <div className="grid max-w-md justify-items-start gap-1.5">
      <button
        type="button"
        disabled={state === "busy"}
        aria-pressed={state === "listening"}
        onClick={() => (state === "listening" ? recorder.current?.stop() : void begin())}
        className={state === "listening" ? `${QUIET} border-red-700 text-red-800` : QUIET}
      >
        {state === "idle" && "Say it"}
        {state === "listening" && "Listening. Press when done"}
        {state === "busy" && "Writing it down…"}
      </button>
      <p role="status" className="text-sm text-stone-600">
        {state === "listening" && "Such as “Fitbit Ionic, model F B five zero three”."}
        {state === "idle" && heard && <>Heard: “{heard}” Check the boxes below.</>}
      </p>
      {error && (
        <p role="alert" className="text-sm font-medium text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}
