import { useMutation, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../convex/_generated/api";
import { useFeatures } from "./features";
import { BUTTON, CARD, ERROR, LINK, problem, QUIET, SMALL_LINK } from "./lib";

/** Links a Telegram chat to this browser's list, so a recall reaches a phone. */
export function AlertMyPhone({ list }: { list: string }) {
  const { telegramBot } = useFeatures();
  const phone = useQuery(api.phone.state, telegramBot ? { list } : "skip");
  const ask = useMutation(api.phone.ask);
  const off = useMutation(api.phone.off);
  const [code, setCode] = useState<{ code: string; expiresAt: number } | null>(
    null,
  );
  const [error, setError] = useState("");

  // A code works for ten minutes. After that the button comes back.
  useEffect(() => {
    if (!code) return;
    const timer = setTimeout(
      () => setCode(null),
      Math.max(0, code.expiresAt - Date.now()),
    );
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
    <div className={`${CARD} p-6`}>
      <div role="status">
        {phone.linked ? (
          <>
            <p className="text-xl font-bold leading-snug tracking-tight">
              New matches also go to your Telegram chat.
            </p>
            {phone.failed && (
              <p className="mt-2 font-semibold">
                The last alert could not be sent there. It is on this page. Link
                the chat again to fix it.
              </p>
            )}
          </>
        ) : (
          <p className="text-xl font-bold leading-snug tracking-tight">
            Get told on your phone when something here is recalled.
          </p>
        )}
      </div>

      {!phone.linked && code && (
        <div className="mt-3">
          <a
            href={`https://t.me/${telegramBot}?start=${code.code}`}
            target="_blank"
            rel="noreferrer"
            className={`inline-block text-center ${BUTTON}`}
          >
            Open Telegram and press Start
          </a>
          <p className="mt-4 text-soft">
            Or send this code to @{telegramBot} from your phone:{" "}
            <span className="font-mono font-semibold text-ink">
              {code.code}
            </span>
            . It works once, for ten minutes.
          </p>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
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
            <a
              href={`https://t.me/${telegramBot}`}
              target="_blank"
              rel="noreferrer"
              className={LINK}
            >
              Open the chat
            </a>
            <button
              type="button"
              className={SMALL_LINK}
              onClick={() => void run(() => off({ list }))}
            >
              Stop alerts to my phone
            </button>
          </>
        )}
      </div>

      <p className="mt-4 text-sm text-soft">
        Uses Telegram. Photon carries the messages, and what you send in the
        chat is stored, along with who sent it. Send STOP there at any time.
      </p>
      {error && (
        <p role="alert" className={`mt-3 ${ERROR}`}>
          {error}
        </p>
      )}
    </div>
  );
}
