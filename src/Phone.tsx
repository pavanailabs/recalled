import { useMutation, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../convex/_generated/api";
import { useFeatures } from "./features";
import { BUTTON, LINK, problem, QUIET } from "./lib";

/** Links a Telegram chat to this browser's list, so a recall reaches a phone. */
export function AlertMyPhone({ list }: { list: string }) {
  const { telegramBot } = useFeatures();
  const phone = useQuery(api.phone.state, telegramBot ? { list } : "skip");
  const ask = useMutation(api.phone.ask);
  const off = useMutation(api.phone.off);
  const [code, setCode] = useState<{ code: string; expiresAt: number } | null>(null);
  const [error, setError] = useState("");

  // A code works for ten minutes. After that the button comes back.
  useEffect(() => {
    if (!code) return;
    const timer = setTimeout(() => setCode(null), Math.max(0, code.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [code]);

  // Once a chat is linked its code is used up, so it must not come back.
  if (phone?.linked && code) setCode(null);
  if (!telegramBot || !phone) return null;

  async function run(what: () => Promise<unknown>) {
    setError("");
    try {
      await what();
    } catch (err) {
      setError(problem(err, "That did not work. Try again."));
    }
  }

  return (
    <div className="mt-4 rounded-xl border border-stone-300 bg-white p-5">
      <div role="status">
        {phone.linked ? (
          <>
            <p className="font-semibold">New matches also go to your Telegram chat.</p>
            {phone.failed && (
              <p className="mt-1 font-medium text-red-800">
                The last alert could not be sent there. It is on this page. Link the chat again to
                fix it.
              </p>
            )}
          </>
        ) : (
          <p className="font-semibold">Get told on your phone when something here is recalled.</p>
        )}
      </div>

      {!phone.linked && code && (
        <div className="mt-3">
          <a
            href={`https://t.me/${telegramBot}?start=${code.code}`}
            target="_blank"
            rel="noreferrer"
            className={`inline-block ${BUTTON}`}
          >
            Open Telegram and press Start
          </a>
          <p className="mt-3 text-sm text-stone-700">
            Or send this code to @{telegramBot} from your phone:{" "}
            <span className="font-mono text-base font-semibold">{code.code}</span>. It works once,
            for ten minutes.
          </p>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        {!phone.linked && !code && (
          <button
            type="button"
            className={QUIET}
            onClick={() => void run(async () => setCode(await ask({ list })))}
          >
            Alert my phone
          </button>
        )}
        {phone.linked && (
          <>
            <a href={`https://t.me/${telegramBot}`} target="_blank" rel="noreferrer" className={LINK}>
              Open the chat
            </a>
            <button
              type="button"
              className="text-stone-600 underline underline-offset-2"
              onClick={() => void run(() => off({ list }))}
            >
              Stop alerts to my phone
            </button>
          </>
        )}
      </div>

      <p className="mt-3 text-sm text-stone-600">
        Uses Telegram. Photon carries the messages, and what you send in the chat is stored, along
        with who sent it. Send STOP there at any time.
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}
