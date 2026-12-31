import { useAction } from "convex/react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { api } from "../convex/_generated/api";
import { useFeatures } from "./features";
import { deviceId, problem, QUIET } from "./lib";
import { traced } from "./telemetry";

const LONGEST_MS = 20_000;
const PHOTO_EDGE = 1600;

type Fill = (name: string, code: string) => void;

/**
 * Ways to fill the two boxes without typing. Neither one checks anything: the
 * person reads what was heard or read, corrects it, and presses the button.
 */
export function Assist({ onFill }: { onFill: Fill }) {
  const { voice, photo } = useFeatures();
  if (!voice && !photo) return null;
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-start gap-3">
        {voice && <Say onFill={onFill} />}
        {photo && <Photo onFill={onFill} />}
      </div>
    </div>
  );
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
        {state === "idle" && heard && <>Heard: “{heard}”. Check the boxes below.</>}
      </p>
      {error && (
        <p role="alert" className="text-sm font-medium text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}

/** Makes the photo small enough to send, and drops its location data. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, PHOTO_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return await new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("No image"))), "image/jpeg", 0.88),
  );
}

function Photo({ onFill }: { onFill: Fill }) {
  const read = useAction(api.label.read);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState("");
  const [found, setFound] = useState<{ name: string; codes: string[] } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => () => URL.revokeObjectURL(shown), [shown]);

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    setFound(null);
    try {
      const small = await shrink(file);
      setShown(URL.createObjectURL(small));
      const image = await small.arrayBuffer();
      const out = await traced("photograph a label", (trace) =>
        read({ image, type: "image/jpeg", device: deviceId(), trace }),
      );
      setFound(out);
      if (out.name || out.codes.length > 0) onFill(out.name, out.codes[0] ?? "");
    } catch (err) {
      setError(problem(err, "That photo could not be read. Type the number instead."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid max-w-md justify-items-start gap-1.5">
      <label className={`${QUIET} cursor-pointer text-center focus-within:ring-2 focus-within:ring-stone-900`}>
        {busy ? "Reading the label…" : "Photograph the label"}
        <input
          type="file"
          accept="image/*"
          capture="environment"
          disabled={busy}
          onChange={(e) => void pick(e)}
          className="sr-only"
        />
      </label>
      {shown && <img src={shown} alt="The label you photographed" className="max-h-56 rounded-md border border-stone-300" />}
      <div role="status" className="text-sm text-stone-600">
        {found && found.codes.length > 0 && (
          <p>Compare the number below with the photo, character by character.</p>
        )}
        {found && found.codes.length === 0 && (
          <p>No model number could be read. Type it if you can see one.</p>
        )}
        {found && found.codes.length > 1 && (
          <p className="mt-1.5 flex flex-wrap items-center gap-2">
            More than one number was read:
            {found.codes.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onFill(found.name, c)}
                className="rounded border border-stone-400 bg-white px-2 py-0.5 font-mono text-stone-900"
              >
                {c}
              </button>
            ))}
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}
